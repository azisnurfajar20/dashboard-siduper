import 'dotenv/config';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, open, rename, rm, chmod } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { hashPassword, readUsers } from '../server/users.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const file = path.resolve(process.env.USERS_FILE || path.join(process.env.LOCALAPPDATA || root, 'siduper', 'users.json'));
function hiddenPrompt(label) {
  process.stdout.write(label);
  const muted = new Writable({ write(chunk, encoding, callback) { callback(); } });
  muted.isTTY = true;
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true });
  return rl.question('').then(value => { process.stdout.write('\n'); rl.close(); return value; });
}
const rl = createInterface({ input: process.stdin, output: process.stdout });
const name = await rl.question('Nama tampilan: ');
const email = await rl.question('Email login: ');
rl.close();
const password = await hiddenPrompt('Kata sandi (12–256 karakter, tersembunyi): ');
const confirm = await hiddenPrompt('Ulangi kata sandi: ');
if (password !== confirm) throw new Error('Kata sandi tidak sama.');
const user = { id: randomUUID(), name: name.trim(), email: email.trim().toLowerCase(), role: 'admin', passwordHash: await hashPassword(password) };
await mkdir(path.dirname(file), { recursive: true });
let lock;
try { lock = await open(file + '.lock', 'wx', 0o600); } catch { throw new Error('Daftar akun sedang dikunci.'); }
const temp = file + '.' + randomUUID() + '.tmp';
try {
  const users = await readUsers(file, true);
  if (users.some(item => item.email.toLowerCase() === user.email)) throw new Error('Email sudah terdaftar.');
  const out = await open(temp, 'wx', 0o600);
  try { await out.writeFile(JSON.stringify([...users, user], null, 2) + '\n', 'utf8'); await out.sync(); } finally { await out.close(); }
  await rename(temp, file); await chmod(file, 0o600);
} finally { await rm(temp, { force: true }); await lock.close(); await rm(file + '.lock', { force: true }); }
process.stdout.write('Akun SIDUPER dibuat. Password/hash tidak ditampilkan.\n');
