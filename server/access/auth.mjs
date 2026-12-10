import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { hashPassword, passwordFingerprint, readUsers, verifyPassword } from '../users.mjs';
import { accessError, norm, permissionSet, roleId } from './permissions.mjs';
import { day, tokenBox } from './storage.mjs';

const recoveryReceipt = 'Jika akun aktif ditemukan, instruksi reset akan dikirim melalui email.';
const generic = 'Sesi tidak tersedia. Silakan masuk kembali.';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const sessionOp = (session, method) => new Promise((resolve, reject) => session[method](error => error ? reject(error) : resolve()));
export const passwordAllowed = value => typeof value === 'string' && value.length >= 12 && value.length <= 72 && !value.includes('\0');

function localPrincipal(row) {
  const role = roleId(row.role) === 'ADMIN' ? 'ADMIN' : 'STAFF';
  return { id: row.id, name: row.name, email: row.email, role, provider: 'local', permissions: permissionSet(role, '', [], true) };
}

function publicPrincipal({ id, name, username, email, role, provider, schoolId, schoolName, department, permissions }) {
  const accessRevision = createHash('sha256').update(JSON.stringify([id, role, provider, schoolId, schoolName, department, permissions])).digest('base64url');
  return { id, name, username, email, role, provider, schoolId, schoolName, department, permissions, accessRevision };
}

function unpackTokens(data, now) {
  const lifetime = Number(data?.expires_in);
  if (typeof data?.access_token !== 'string' || typeof data?.refresh_token !== 'string' ||
    !data.access_token || !data.refresh_token || !Number.isFinite(lifetime) || lifetime < 1) {
    throw accessError(503, 'Supabase tidak mengembalikan sesi yang valid.');
  }
  return { access: data.access_token, refresh: data.refresh_token, expires: now() + lifetime * 1000 };
}

const validIdentity = (profile, remote) => Boolean(profile && remote?.id && norm(profile.authUserId) === norm(remote.id) &&
  norm(profile.email) === norm(remote.email));
const equals = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function installAuth(app, { config, directory, supabase, audit, now = Date.now }) {
  const isLocal = config.provider === 'local';
  const dummyHash = isLocal ? await hashPassword(randomBytes(32).toString('hex')) : null;
  const box = tokenBox(config.sessionSecret);
  const refreshing = new Map(), closed = new Map();
  const cookieFlags = { httpOnly: true, sameSite: 'strict', secure: config.secure, path: '/' };
  const limit = (count, minutes) => rateLimit({
    windowMs: minutes * 60_000, limit: count, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Terlalu banyak percobaan. Coba lagi nanti.' },
  });
  const loginLimit = limit(10, 15), recoveryLimit = limit(5, 15);
  async function log(...args) {
    await audit.write(...args).catch(() => {});
  }

  async function close(req, res) {
    const until = req.session.auth?.deadline;
    for (const [id, expires] of closed) if (expires <= now()) closed.delete(id);
    if (until && until > now()) closed.set(req.sessionID, until);
    await sessionOp(req.session, 'destroy');
    res.clearCookie('siduper.sid', cookieFlags);
  }

  async function resolve(req) {
    const current = req.session?.auth;
    if (!current) return null;
    if (isLocal) {
      if (current.provider && current.provider !== 'local') return null;
      const users = await readUsers(config.usersFile, true);
      const row = users.find(user => user.id === current.id);
      return row && equals(passwordFingerprint(row.passwordHash), current.fingerprint) ? localPrincipal(row) : null;
    }
    if (current.provider !== 'supabase' || !current.deadline || current.deadline <= now() || closed.has(req.sessionID)) return null;
    const snapshot = await directory.read();
    const profile = snapshot.byAuthId(current.authUserId);
    let tokens = box.open(current.tokens);
    if (!profile || !tokens) return null;
    try {
      if (tokens.expires <= now() + 1000) {
        const sid = req.sessionID;
        if (!refreshing.has(sid)) refreshing.set(sid, supabase.refresh(tokens.refresh).then(data => unpackTokens(data, now)).finally(() => refreshing.delete(sid)));
        tokens = await refreshing.get(sid);
        if (closed.has(sid)) return null;
        current.tokens = box.seal(tokens);
        await sessionOp(req.session, 'save');
      }
      const remote = await supabase.user(tokens.access);
      if (!validIdentity(profile, remote) || (current.changedAt && remote.updated_at !== current.changedAt) || closed.has(req.sessionID)) return null;
      return profile;
    } catch (error) {
      if (error.status === 401) return null;
      throw error;
    }
  }

  const requireAuth = async (req, res, next) => {
    try {
      req.user = await resolve(req);
      if (!req.user) {
        if (req.session?.auth) await close(req, res);
        return res.status(401).json({ error: generic });
      }
      next();
    } catch (error) { next(error); }
  };

  app.get('/api/auth/session', async (req, res) => {
    const profile = await resolve(req);
    if (!profile && req.session?.auth) await close(req, res);
    res.json({ user: profile ? publicPrincipal(profile) : null, provider: config.provider });
  });

  app.post('/api/auth/login', loginLimit, async (req, res) => {
    const began = now();
    const login = req.body?.username ?? req.body?.email;
    const identifier = typeof login === 'string' ? norm(login) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    async function rejected() {
      if (!isLocal) await wait(Math.max(0, 650 - (now() - began)));
      res.status(401).json({ error: isLocal ? 'Email atau kata sandi tidak valid.' : 'Username, email, atau kata sandi tidak valid.' });
    }
    if (!identifier || identifier.length > 254 || !password || password.length > 256) return rejected();
    if (isLocal) {
      const users = await readUsers(config.usersFile, true);
      const row = users.find(user => norm(user.email) === identifier);
      const valid = await verifyPassword(password, row?.passwordHash || dummyHash);
      if (!row || !valid) return rejected();
      await sessionOp(req.session, 'regenerate');
      req.session.auth = { provider: 'local', id: row.id, fingerprint: passwordFingerprint(row.passwordHash) };
      await sessionOp(req.session, 'save');
      return res.json({ user: publicPrincipal(localPrincipal(row)) });
    }
    const snapshot = await directory.read();
    const profile = identifier.includes('@') ? snapshot.byEmail(identifier) : snapshot.byUsername(identifier);
    if (!profile) return rejected();
    let tokens, remote;
    try {
      tokens = unpackTokens(await supabase.login(profile.email, password), now);
      remote = await supabase.user(tokens.access);
    } catch (error) {
      if (error.status === 401) return rejected();
      throw error;
    }
    const confirmed = (await directory.read()).byAuthId(remote?.id);
    if (!validIdentity(confirmed, remote) || confirmed?.id !== profile.id || !validIdentity(profile, remote)) {
      await supabase.logout(tokens.access).catch(() => {});
      return rejected();
    }
    const maxAge = req.body.remember === true ? 7 * day : day / 3;
    await sessionOp(req.session, 'regenerate');
    req.session.cookie.maxAge = maxAge;
    req.session.auth = { provider: 'supabase', authUserId: remote.id, changedAt: remote.updated_at,
      deadline: now() + maxAge, tokens: box.seal(tokens) };
    await sessionOp(req.session, 'save');
    await log(confirmed, 'login');
    if (snapshot.tables.users.headers.includes('LAST_LOGIN')) {
      await directory.locked(async () => {
        const current = await directory.read();
        const row = current.users.find(item => item.USER_ID === confirmed.id && item.AUTH_USER_ID === remote.id);
        if (row) await directory.save(current, 'users', row.rowNumber, { LAST_LOGIN: new Date(now()).toISOString() });
      }).catch(() => log(confirmed, 'last-login', confirmed.id, 'pending'));
    }
    res.json({ user: publicPrincipal(confirmed) });
  });

  app.post('/api/auth/logout', async (req, res) => {
    const current = req.session?.auth;
    const tokens = !isLocal && current?.provider === 'supabase' ? box.open(current.tokens) : null;
    await close(req, res);
    if (tokens) await supabase.logout(tokens.access).catch(() => {});
    res.json({ ok: true });
  });

  app.post('/api/auth/forgot-password', recoveryLimit, async (req, res) => {
    if (isLocal) return res.status(409).json({ error: 'Reset otomatis tersedia setelah Supabase Auth diaktifkan.' });
    const start = now();
    const username = typeof req.body?.username === 'string' ? norm(req.body.username) : '';
    const profile = username && username.length <= 64 ? (await directory.read()).byUsername(username) : null;
    if (profile) await supabase.recover(profile.email).catch(() => log(profile, 'password-recovery', profile.id, 'pending'));
    await wait(Math.max(0, 650 - (now() - start)));
    res.json({ message: recoveryReceipt });
  });

  app.post('/api/auth/reset-password', recoveryLimit, async (req, res) => {
    if (isLocal) return res.status(409).json({ error: 'Reset otomatis tersedia setelah Supabase Auth diaktifkan.' });
    const { tokenHash, password } = req.body;
    if (typeof tokenHash !== 'string' || !/^[\w-]{16,512}$/u.test(tokenHash) || !passwordAllowed(password)) {
      return res.status(400).json({ error: 'Periksa tautan reset dan panjang kata sandi.' });
    }
    let tokens;
    try {
      tokens = unpackTokens(await supabase.verifyRecovery(tokenHash), now);
      const user = await supabase.user(tokens.access);
      const profile = (await directory.read()).byAuthId(user?.id);
      if (!validIdentity(profile, user)) return res.status(401).json({ error: 'Tautan reset tidak berlaku.' });
      await supabase.setPassword(tokens.access, password);
      await log(profile, 'password-reset');
      if (req.session.auth) await close(req, res);
      return res.json({ ok: true });
    } catch (error) {
      if (error.status === 401) return res.status(401).json({ error: 'Tautan tidak berlaku atau kata sandi ditolak.' });
      throw error;
    } finally {
      if (tokens) await supabase.logout(tokens.access).catch(() => {});
    }
  });
  return { requireAuth, publicPrincipal };
}
