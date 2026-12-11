import express from 'express';
import session from 'express-session';
import fileStoreFactory from 'session-file-store';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installAuth } from './access/auth.mjs';
import { installAdmin } from './access/admin.mjs';
import { serializeSessionFiles } from './access/storage.mjs';
import { can, tabModules, accessError, requirePermission } from './access/permissions.mjs';
import { scopedStudentData, studentSnapshot } from './access/student-scope.mjs';
import { readUsers } from './users.mjs';
import { TAB_DEFINITIONS } from './sheets.mjs';
import { installIdCards } from './id-card.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dataModules = ['dashboard','tracking','attention','students','documents','ojt','placement','id-card','reports'];
const writeMessage = {
  STUDENT_ID_AND_NAME_REQUIRED: 'Nama dan nomor atau ID siswa wajib diisi.',
  DUPLICATE_STUDENT_ID: 'No. Induk sudah digunakan pada tab siswa tersebut.',
  STUDENT_ID_NOT_FOUND: 'Profil siswa belum ada pada Data Siswa Duper.',
  STUDENT_LINK_NOT_AVAILABLE: 'Kunci penghubung siswa tidak tersedia atau tidak unik pada tab sumber.',
  DUPLICATE_PROCESS_RECORD: 'Catatan proses untuk siswa ini sudah ada.',
  STUDENT_ID_IMMUTABLE: 'No. Induk tidak dapat diubah setelah catatan dibuat.',
  ROW_NOT_FOUND: 'Catatan tidak ditemukan atau sudah berubah.',
  INVALID_SHEET_SCHEMA: 'Struktur tab tidak sesuai dengan skema SIDUPER.',
  FIELD_TOO_LONG: 'Salah satu nilai terlalu panjang.',
  INVALID_FIELD: 'Format salah satu nilai tidak valid.',
  UNKNOWN_FIELD: 'Ada kolom yang tidak tersedia pada tab ini.',
  INVALID_BODY: 'Isi permintaan tidak valid.',
  INVALID_ROW: 'Baris yang diminta tidak valid.',
  TAB_NOT_FOUND: 'Tab tidak tersedia untuk pengelolaan.',
  STUDENT_HAS_LINKED_RECORDS: 'Profil masih dipakai oleh catatan Placement, OJT, atau Dokumen. Hapus catatan terkait terlebih dahulu.',
};

export async function createApp({ config, sheets, photos, folders, directory, supabase, audit, sessionStore, now, html, serveFrontend = process.env.NODE_ENV === 'production' }) {
  if (config.provider === 'local') await readUsers(config.usersFile, true);
  if (!sessionStore) {
    await mkdir(config.sessionDir, { recursive: true });
    const FileStore = fileStoreFactory(session);
    const local = config.provider === 'local';
    sessionStore = serializeSessionFiles(new FileStore({ path: config.sessionDir, ttl: local ? 8 * 60 * 60 : 7 * 24 * 60 * 60,
      retries: 0, reapInterval: -1, logFn: () => {} }), local);
  }
  const app = express();
  const origins = new Set([config.origin]);
  if (!config.secure) {
    for (const host of ['127.0.0.1', 'localhost']) for (const port of [5173, config.port]) origins.add(`http://${host}:${port}`);
  }
  if (config.serverless || config.secure) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use('/api', express.json({ limit: '64kb', strict: true }));
  app.use('/api', (req, res, next) => {
    if (['GET','HEAD','OPTIONS'].includes(req.method)) return next();
    if (!origins.has(req.get('Origin')) || req.get('Sec-Fetch-Site') === 'cross-site') {
      return res.status(403).json({ error: 'Permintaan harus berasal dari dashboard yang sama.' });
    }
    if (!req.is('application/json')) return res.status(415).json({ error: 'Gunakan application/json.' });
    next();
  });
  app.use('/api', session({
    name: 'siduper.sid', secret: config.sessionSecret, store: sessionStore,
    resave: false, saveUninitialized: false, rolling: config.provider === 'local',
    cookie: { httpOnly: true, sameSite: 'strict', secure: config.secure, maxAge: 8 * 60 * 60 * 1000, path: '/' },
  }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  const { requireAuth, publicPrincipal } = await installAuth(app, { config, directory, supabase, audit, now });
  installIdCards(app, { config, sheets, photos, folders, requireAuth, publicPrincipal });
  const allowedData = (req, res, next) => dataModules.some(module => can(req.user, module)) ? next()
    : res.status(403).json({ error: 'Anda tidak memiliki izin membaca data siswa.' });

  let refreshingData;
  async function snapshot(user, force = false) {
    let raw;
    try {
      if (force || user.role === 'TEACHER') {
        refreshingData ??= sheets.sync({ force: true }).finally(() => { refreshingData = undefined; });
        raw = await refreshingData;
      } else raw = await sheets.sync();
    } catch { throw accessError(503, 'Google Sheets tidak dapat dibaca. Periksa akses dan struktur sumber.'); }
    if (user.role === 'TEACHER' && raw.status?.lastError) throw accessError(503, 'Data sekolah belum dapat diverifikasi.');
    const viewer = publicPrincipal(user);
    const data = scopedStudentData(raw, user);
    const scopeRevision = user.role === 'TEACHER'
      ? createHash('sha256').update(JSON.stringify(data.sheets)).digest('base64url') : undefined;
    return { ...data, viewer, scopeRevision };
  }
  app.get('/api/data', requireAuth, allowedData, async (req, res) => res.json(await snapshot(req.user)));
  const writeLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Terlalu banyak permintaan. Coba lagi nanti.' } });
  app.post('/api/sync', requireAuth, allowedData, writeLimiter, async (req, res) => res.json(await snapshot(req.user, true)));
  app.get('/api/students/:id', requireAuth, requirePermission('tracking'), async (req, res) => {
    const data = await snapshot(req.user);
    const detail = studentSnapshot(data, req.params.id);
    if (!detail) return res.status(404).json({ error: 'Profil tidak tersedia.' });
    res.json(detail);
  });
  const photoLimiter = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false });
  app.get('/api/students/:id/photo', requireAuth, requirePermission('tracking'), requirePermission('students'), photoLimiter, async (req, res) => {
    const profile = studentSnapshot(await snapshot(req.user), req.params.id)?.sheets['Data Siswa Duper'];
    if (!profile) return res.sendStatus(404);
    if (!photos || !profile.headers.includes('Foto')) return res.status(204).end();
    const link = await sheets.readProfilePhoto(profile.records[0], profile.headers.length).catch(() => '');
    const image = link && await photos.load(link);
    if (!image) return res.status(204).end();
    res.set('Cross-Origin-Resource-Policy', 'same-origin');
    res.type(image.type).send(image.bytes);
  });
  app.post('/api/export/authorize', requireAuth, requirePermission('reports', 'export'), async (req, res) => {
    if (req.body.accessRevision !== publicPrincipal(req.user).accessRevision) {
      return res.status(409).json({ error: 'Cakupan akses berubah. Muat ulang data sebelum mengekspor.' });
    }
    if (req.user.role === 'TEACHER' && req.body.scopeRevision !== (await snapshot(req.user)).scopeRevision) {
      return res.status(409).json({ error: 'Data sekolah berubah. Muat ulang sebelum mengekspor.' });
    }
    res.json({ ok: true });
  });
  function tabPermission(action) {
    return (req, res, next) => {
      if (!Object.hasOwn(TAB_DEFINITIONS, req.params.tab)) return res.status(404).json({ error: 'Tab tidak tersedia.' });
      if (req.user.role === 'TEACHER' || !can(req.user, tabModules[req.params.tab], action)) {
        return res.status(403).json({ error: 'Anda tidak memiliki izin untuk tindakan ini.' });
      }
      next();
    };
  }
  async function write(req, res, action, method, httpStatus) {
    try {
      const result = await method(req.params.tab);
      await audit.write(req.user, 'student.' + action, String(result.rowNumber ?? '')).catch(() => {});
      try { result.data = await snapshot(req.user, true); } catch { result.refreshNotice = 'Perubahan tersimpan. Muat ulang untuk memperbarui data.'; }
      res.status(httpStatus).json(result);
    } catch (error) {
      const code = error.code;
      const message = Object.hasOwn(writeMessage, code) ? writeMessage[code] : 'Perubahan tidak dapat disimpan.';
      res.status(Number.isInteger(error.status) ? error.status : 503).json({ error: message });
    }
  }
  app.post('/api/data/:tab', requireAuth, tabPermission('create'), writeLimiter, (req, res) =>
    write(req, res, 'create', tab => sheets.createRecord(tab, req.body), 201));
  app.put('/api/data/:tab/:rowNumber', requireAuth, tabPermission('update'), writeLimiter, (req, res) =>
    write(req, res, 'update', tab => sheets.updateRecord(tab, Number(req.params.rowNumber), req.body), 200));
  app.delete('/api/data/:tab/:rowNumber', requireAuth, tabPermission('delete'), writeLimiter, (req, res) =>
    write(req, res, 'delete', tab => sheets.deleteRecord(tab, Number(req.params.rowNumber)), 200));

  installAdmin(app, { directory, supabase, requireAuth, audit, config, sheets });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan.' }));
  if (html) {
    app.get('/{*path}', (_req, res) => res.set('Cache-Control', 'no-cache').type('html').send(html));
  } else if (serveFrontend) {
    const dist = path.join(root, config.serverless ? 'public' : 'dist');
    if (!config.serverless) app.use(express.static(dist, { index: false, dotfiles: 'deny' }));
    app.get('/{*path}', (_req, res, next) => res.sendFile(path.join(dist, 'index.html'), error => error && next(error)));
  } else app.get('/', (_req, res) => res.send('SIDUPER API berjalan. Jalankan frontend dengan npm run dev.'));

  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const typed = error.type === 'entity.too.large' ? 413 : error.type === 'entity.parse.failed' ? 400 : 0;
    const status = typed || ([400,401,403,404,409,503].includes(error.status) ? error.status : 503);
    const safe = typed === 413 ? 'Ukuran permintaan terlalu besar.' : typed === 400 ? 'JSON permintaan tidak valid.'
      : error.publicMessage || 'Permintaan tidak dapat diproses.';
    res.status(status).json({ error: safe });
  });
  return app;
}
