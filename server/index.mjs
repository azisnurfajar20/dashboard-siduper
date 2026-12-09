import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import fileStoreFactory from 'session-file-store';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { mkdir, readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSheetsService } from './sheets.mjs';
import { hashPassword, verifyPassword, readUsers, publicUser, passwordFingerprint } from './users.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3001);
const spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID || '';
const credentialFile = process.env.GOOGLE_SERVICE_ACCOUNT_FILE || '';
const credentialJSON = process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '';
const sessionSecret = process.env.SESSION_SECRET || '';
const usersFile = path.resolve(process.env.USERS_FILE || path.join(process.env.LOCALAPPDATA || root, 'siduper', 'users.json'));
const sessionDir = path.resolve(process.env.SESSION_DIR || path.join(process.env.LOCALAPPDATA || root, 'siduper', 'sessions'));
const originList = new Set(['127.0.0.1', 'localhost'].flatMap(address =>
  [5173, port].map(allowedPort => 'http://' + address + ':' + allowedPort)
));
if (!['127.0.0.1', 'localhost'].includes(host) || !Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Server SIDUPER hanya dapat dijalankan pada loopback.');
if (sessionSecret.length < 32) throw new Error('SESSION_SECRET belum dikonfigurasi dengan benar.');
if (!/^[A-Za-z0-9_-]{10,200}$/.test(spreadsheetId)) throw new Error('Konfigurasi Google Sheets belum lengkap.');
let googleCredentials;
if (credentialJSON) {
  try { googleCredentials = JSON.parse(credentialJSON); }
  catch { throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON harus berisi JSON service account yang valid.'); }
} else if (credentialFile) {
  try { googleCredentials = JSON.parse(await readFile(credentialFile, 'utf8')); }
  catch { throw new Error('GOOGLE_SERVICE_ACCOUNT_FILE tidak dapat dibaca sebagai JSON service account.'); }
}
if (!googleCredentials?.client_email || !googleCredentials?.private_key) throw new Error('Konfigurasi credential Google Sheets belum lengkap.');
await readUsers(usersFile, true);
await mkdir(sessionDir, { recursive: true });
const FileStore = fileStoreFactory(session);
const store = new FileStore({ path: sessionDir, ttl: 8 * 60 * 60, retries: 0, reapInterval: -1, logFn: () => {} });
const app = express();
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/api', express.json({ limit: '64kb', strict: true }));
app.use((req, res, next) => {
  if (!req.path.startsWith('/api/') || ['GET','HEAD','OPTIONS'].includes(req.method)) return next();
  const origin = req.get('Origin');
  if (!originList.has(origin) || req.get('Sec-Fetch-Site') === 'cross-site') return res.status(403).json({ error: 'Permintaan harus berasal dari dashboard yang sama.' });
  if (!req.is('application/json')) return res.status(415).json({ error: 'Gunakan application/json.' });
  next();
});
// Static assets do not need session access or a rolling cookie refresh.
app.use('/api', session({
  name: 'siduper.sid', secret: sessionSecret, store, resave: false, saveUninitialized: false, rolling: true,
  cookie: { httpOnly: true, sameSite: 'strict', secure: false, maxAge: 8 * 60 * 60 * 1000, path: '/' }
}));
app.get('/api/health', (req, res) => res.json({ ok: true }));
const dummyHash = await hashPassword(randomBytes(40).toString('hex'));
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Terlalu banyak percobaan masuk. Coba lagi nanti.' } });
app.get('/api/auth/session', async (req, res) => {
  if (!req.session.auth) return res.json({ user: null });
  const current = await readUsers(usersFile);
  const user = current.find(x => x.id === req.session.auth.id);
  if (!user || passwordFingerprint(user.passwordHash) !== req.session.auth.fingerprint) { delete req.session.auth; return res.json({ user: null }); }
  res.json({ user: publicUser(user) });
});
app.post('/api/auth/login', loginLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const current = await readUsers(usersFile);
  const user = current.find(x => x.email.toLowerCase() === email);
  const valid = await verifyPassword(password, user?.passwordHash || dummyHash);
  if (!user || !valid) return res.status(401).json({ error: 'Email atau kata sandi tidak valid.' });
  await new Promise((resolve, reject) => req.session.regenerate(err => err ? reject(err) : resolve()));
  req.session.auth = { id: user.id, fingerprint: passwordFingerprint(user.passwordHash) };
  await new Promise((resolve, reject) => req.session.save(err => err ? reject(err) : resolve()));
  res.json({ user: publicUser(user) });
});
app.post('/api/auth/logout', (req, res, next) => req.session.destroy(error => {
  if (error) return next(error);
  res.clearCookie('siduper.sid', { httpOnly: true, sameSite: 'strict', secure: false, path: '/' });
  res.json({ ok: true });
}));
const requireAuth = async (req, res, next) => {
  if (!req.session.auth) return res.status(401).json({ error: 'Silakan masuk untuk mengakses data.' });
  try {
    const current = await readUsers(usersFile);
    const user = current.find(x => x.id === req.session.auth.id);
    if (!user || passwordFingerprint(user.passwordHash) !== req.session.auth.fingerprint) {
      delete req.session.auth;
      return res.status(401).json({ error: 'Silakan masuk kembali.' });
    }
    req.user = publicUser(user);
    next();
  } catch { res.status(503).json({ error: 'Akun internal tidak tersedia.' }); }
};
const sheets = createSheetsService({ spreadsheetId, credentials: googleCredentials });
app.get('/api/data', requireAuth, async (req, res) => {
  try { res.json(await sheets.sync()); } catch { res.status(503).json({ error: 'Google Sheets tidak dapat dibaca. Periksa akses dan struktur sumber.' }); }
});
app.post('/api/sync', requireAuth, async (req, res) => {
  try { res.json(await sheets.sync({ force: true })); } catch { res.status(503).json({ error: 'Google Sheets tidak dapat dibaca. Periksa akses dan struktur sumber.' }); }
});
const writeLimiter = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Terlalu banyak perubahan. Coba lagi sebentar.' } });
const writeMessage = code => ({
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
  409: 'No. Induk tidak tunggal pada Data Siswa Duper.'
}[code] || 'Perubahan tidak dapat disimpan.');
app.post('/api/data/:tab', requireAuth, writeLimiter, async (req, res) => {
  try {
    const result = await sheets.createRecord(req.params.tab, req.body);
    try { result.data = await sheets.sync({ force: true }); } catch { result.refreshNotice = 'Data tersimpan; muat ulang untuk memperbarui tampilan.'; }
    res.status(201).json(result);
  } catch (error) {
    const status = Number.isInteger(error.status) ? error.status : 503;
    res.status(status).json({ error: writeMessage(error.code || error.message) });
  }
});
app.put('/api/data/:tab/:rowNumber', requireAuth, writeLimiter, async (req, res) => {
  try {
    const result = await sheets.updateRecord(req.params.tab, Number(req.params.rowNumber), req.body);
    try { result.data = await sheets.sync({ force: true }); } catch { result.refreshNotice = 'Perubahan tersimpan; muat ulang untuk memperbarui tampilan.'; }
    res.json(result);
  } catch (error) {
    const status = Number.isInteger(error.status) ? error.status : 503;
    res.status(status).json({ error: writeMessage(error.code || error.message) });
  }
});
app.delete('/api/data/:tab/:rowNumber', requireAuth, writeLimiter, async (req, res) => {
  try {
    const result = await sheets.deleteRecord(req.params.tab, Number(req.params.rowNumber));
    try { result.data = await sheets.sync({ force: true }); } catch { result.refreshNotice = 'Catatan terhapus; muat ulang untuk memperbarui tampilan.'; }
    res.json(result);
  } catch (error) {
    const status = Number.isInteger(error.status) ? error.status : 503;
    res.status(status).json({ error: writeMessage(error.code || error.message) });
  }
});
app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan.' }));
if (process.env.NODE_ENV === 'production') {
  const dist = path.join(root, 'dist');
  app.use(express.static(dist, { index: false, dotfiles: 'deny' }));
  app.get('*path', (req,res,next) => res.sendFile(path.join(dist,'index.html'), error => error && next(error)));
} else {
  app.get('/', (req,res) => res.status(200).send('SIDUPER API berjalan. Jalankan frontend dengan npm run dev.'));
}
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error?.type === 'entity.too.large' ? 413 : error?.type === 'entity.parse.failed' ? 400 : 500;
  res.status(status).json({ error: status === 413 ? 'Ukuran permintaan terlalu besar.' : status === 400 ? 'JSON permintaan tidak valid.' : 'Permintaan tidak dapat diproses.' });
});
const server = app.listen(port, host, error => {
  if (error) throw error;
  process.stdout.write('SIDUPER API ready on http://' + host + ':' + port + '\n');
});
process.on('SIGINT', () => server.close(() => process.exit(0)));



