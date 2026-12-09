import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
const scrypt = promisify(scryptCb);
const pattern = /^scrypt\$32768\$8\$1\$([a-f0-9]{64})\$([a-f0-9]{128})$/;
const cost = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 256 || password.includes('\0')) throw new Error('Kata sandi harus 12–256 karakter.');
  const salt = randomBytes(32).toString('hex');
  const key = await scrypt(password, salt, 64, cost);
  return 'scrypt$32768$8$1$' + salt + '$' + key.toString('hex');
}
export async function verifyPassword(password, encoded) {
  const match = typeof encoded === 'string' ? pattern.exec(encoded) : null;
  if (!match || typeof password !== 'string' || password.length > 256) return false;
  const key = await scrypt(password, match[1], 64, cost);
  return timingSafeEqual(key, Buffer.from(match[2], 'hex'));
}
export async function readUsers(file, allowEmpty = false) {
  let values;
  try { values = JSON.parse(await readFile(file, 'utf8')); } catch (error) {
    if (allowEmpty && error.code === 'ENOENT') return [];
    throw new Error('File akun internal tidak dapat dibaca.');
  }
  if (!Array.isArray(values) || values.length > 1000) throw new Error('Daftar akun tidak valid.');
  for (const user of values) {
    if (!user || typeof user.id !== 'string' || typeof user.name !== 'string' || typeof user.email !== 'string' || !pattern.test(user.passwordHash || '')) throw new Error('Daftar akun tidak valid.');
  }
  if (new Set(values.map(x => x.email.toLowerCase())).size !== values.length) throw new Error('Email akun harus unik.');
  return values;
}
export function publicUser(user) { return { id: user.id, name: user.name, email: user.email, role: user.role || 'staf' }; }
export const passwordFingerprint = hash => createHash('sha256').update(hash).digest('hex');
