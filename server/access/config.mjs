import { readFile } from 'node:fs/promises';
import path from 'node:path';

const defaultTabs = { users: 'USERS', roles: 'ROLES', schools: 'SCHOOLS', permissions: 'PERMISSIONS' };
const spreadsheetPattern = /^[\w-]{10,200}$/;
const isFile = value => typeof value === 'string' && value.trim().length > 0;

export function localApiListener(env = process.env) {
  const port = Number(env.PORT || 3001);
  const host = env.HOST || '127.0.0.1';
  if (!['127.0.0.1', 'localhost'].includes(host) || !Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('Listener lokal SIDUPER hanya dapat dijalankan pada loopback.');
  }
  return { host, port };
}

export function authConfig(env = process.env) {
  const provider = env.AUTH_PROVIDER || 'local';
  if (!['local', 'supabase'].includes(provider)) throw new Error('AUTH_PROVIDER harus local atau supabase.');
  const serverless = env.VERCEL === '1';
  const { host, port } = localApiListener(env);
  const origin = env.APP_ORIGIN || `http://127.0.0.1:${port}`;
  let appUrl;
  try {
    appUrl = new URL(origin);
    if (origin !== appUrl.origin || !['http:', 'https:'].includes(appUrl.protocol)) throw new Error();
  } catch { throw new Error('APP_ORIGIN harus berupa origin aplikasi tanpa path.'); }
  const secure = appUrl.protocol === 'https:';
  if (!secure && !['127.0.0.1', 'localhost'].includes(appUrl.hostname)) throw new Error('APP_ORIGIN nonlokal wajib menggunakan HTTPS.');
  if (serverless && (provider !== 'supabase' || !secure)) throw new Error('Vercel memerlukan AUTH_PROVIDER=supabase dan APP_ORIGIN HTTPS.');
  if ((env.SESSION_SECRET || '').length < 32 || env.SESSION_SECRET === 'replace-with-a-random-secret-of-at-least-32-characters') {
    throw new Error('SESSION_SECRET harus acak dan berisi sedikitnya 32 karakter.');
  }
  if (!spreadsheetPattern.test(env.GOOGLE_SPREADSHEET_ID || '')) throw new Error('GOOGLE_SPREADSHEET_ID tidak valid.');
  const userSheet = env.GOOGLE_SHEETS_USER_SPREADSHEET_ID || '';
  const tabs = Object.fromEntries(Object.entries(defaultTabs).map(([key, fallback]) => [
    key, (env[`GOOGLE_SHEETS_${key.toUpperCase()}_TAB`] || fallback).trim(),
  ]));
  const supabaseUrl = (env.SUPABASE_URL || '').replace(/\/$/, '');
  const publishable = env.SUPABASE_PUBLISHABLE_KEY || '';
  const adminKey = env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (provider === 'supabase') {
    if (!spreadsheetPattern.test(userSheet) || userSheet === env.GOOGLE_SPREADSHEET_ID) throw new Error('GOOGLE_SHEETS_USER_SPREADSHEET_ID harus berbeda dari workbook siswa.');
    if (new Set(Object.values(tabs)).size !== 4 || Object.values(tabs).some(value => !value || value.length > 100)) throw new Error('Nama tab User Management harus unik.');
    try {
      const url = new URL(supabaseUrl);
      if (url.protocol !== 'https:' || url.origin !== supabaseUrl || url.username || url.password) throw new Error();
    } catch { throw new Error('SUPABASE_URL harus berupa origin HTTPS project Supabase.'); }
    if (!isFile(publishable) || publishable.startsWith('sb_secret_') || publishable === adminKey) {
      throw new Error('SUPABASE_PUBLISHABLE_KEY harus berisi publishable key atau anon key.');
    }
    if (serverless && !isFile(adminKey)) throw new Error('SUPABASE_SERVICE_ROLE_KEY diperlukan untuk penyimpanan sesi serverless.');
  }
  const root = env.LOCALAPPDATA || process.cwd();
  return {
    provider, host, port, origin, secure, serverless, sessionSecret: env.SESSION_SECRET, studentSheet: env.GOOGLE_SPREADSHEET_ID,
    userSheet, tabs, supabaseUrl, publishable, adminKey,
    usersFile: path.resolve(env.USERS_FILE || path.join(root, 'siduper', 'users.json')),
    sessionDir: path.resolve(env.SESSION_DIR || path.join(root, 'siduper', 'sessions')),
  };
}

export async function googleCredentials(env, prefix = 'GOOGLE', required = true) {
  const label = prefix + '_SERVICE_ACCOUNT';
  const json = env[label + '_JSON'];
  const email = env[label + '_EMAIL'];
  const key = env[prefix + '_PRIVATE_KEY'];
  const file = env[label + '_FILE'];
  let credentials;
  try {
    if (json) credentials = JSON.parse(json);
    else if (email || key) credentials = { client_email: email, private_key: key };
    else if (file && env.VERCEL !== '1') credentials = JSON.parse(await readFile(file, 'utf8'));
    else if (!required && !file) return undefined;
  } catch { throw new Error(`Konfigurasi ${label} tidak dapat dibaca.`); }
  if (typeof credentials?.client_email !== 'string' || !credentials.client_email.includes('@') || typeof credentials.private_key !== 'string') {
    throw new Error(`Lengkapi credential ${label}. Pada Vercel gunakan secret JSON atau email dan private key.`);
  }
  return { client_email: credentials.client_email.trim(), private_key: credentials.private_key.trim().replaceAll('\\n', '\n') };
}
