import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import session from 'express-session';
import { accessError } from './permissions.mjs';

export const day = 24 * 60 * 60 * 1000;

export function tokenBox(secret) {
  const key = createHash('sha256').update('siduper-supabase-session\0').update(secret).digest();
  return {
    seal(value) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url');
    },
    open(encoded) {
      if (typeof encoded !== 'string') return null;
      try {
        const data = Buffer.from(encoded, 'base64url');
        const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
        cipher.setAuthTag(data.subarray(12, 28));
        return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8'));
      } catch { return null; }
    },
  };
}

export function createDatabase({ supabaseUrl, adminKey }, fetcher = fetch) {
  return async function database(table, params = {}, { method = 'GET', body, upsert = false } = {}) {
    const url = new URL(supabaseUrl + '/rest/v1/' + table);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    const headers = { apikey: adminKey };
    if (adminKey.startsWith('eyJ')) headers.Authorization = 'Bearer ' + adminKey;
    if (body) headers['Content-Type'] = 'application/json';
    if (upsert) headers.Prefer = 'resolution=merge-duplicates';
    let response;
    try {
      response = await fetcher(url, { method, headers, body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(8000), redirect: 'error', cache: 'no-store' });
    } catch { throw accessError(503, 'Penyimpanan SIDUPER tidak tersedia.'); }
    if (!response.ok) throw accessError(503, 'Penyimpanan SIDUPER tidak dapat diverifikasi.');
    return method === 'GET' || table.startsWith('rpc/') ? response.json() : undefined;
  };
}

export function directoryWriteLock(database) {
  return async work => {
    const owner = randomUUID();
    const acquired = await database('rpc/siduper_acquire_directory_lock', {}, { method: 'POST', body: { requester: owner } });
    if (acquired !== true) throw accessError(409, 'Perubahan User Management lain sedang berjalan. Coba lagi sebentar.');
    try {
      return await work();
    } finally {
      await database('rpc/siduper_release_directory_lock', {}, { method: 'POST', body: { requester: owner } }).catch(() => {});
    }
  };
}

export function serializeSessionFiles(store, rolling) {
  const pending = new Map();
  function queue(id, work, callback) {
    const current = (pending.get(id) ?? Promise.resolve()).then(() =>
      new Promise((resolve, reject) => work(error => error ? reject(error) : resolve())));
    const barrier = current.catch(() => {});
    pending.set(id, barrier);
    current.then(() => callback?.(), error => callback?.(error)).finally(() => {
      if (pending.get(id) === barrier) pending.delete(id);
    });
  }
  const set = store.set.bind(store), destroy = store.destroy.bind(store), touch = store.touch.bind(store);
  store.set = (id, value, callback) => queue(id, done => set(id, value, done), callback);
  store.destroy = (id, callback) => queue(id, done => destroy(id, done), callback);
  store.touch = rolling
    ? (id, value, callback) => queue(id, done => touch(id, value, error => done(error?.code === 'ENOENT' ? null : error)), callback)
    : (_id, _value, callback) => callback?.();
  return store;
}

export function persistentSessionStore(database) {
  const store = new session.Store();
  store.get = (id, callback) => {
    database('siduper_sessions', { id: 'eq.' + id, revoked: 'eq.false', expires_at: 'gt.' + new Date().toISOString(), select: 'payload', limit: '1' })
      .then(records => callback(null, records[0]?.payload ?? null), callback);
  };
  store.set = (id, payload, callback = () => {}) => {
    const expires = payload.auth?.deadline || Date.now() + day / 3;
    database('siduper_sessions', { on_conflict: 'id' }, {
      method: 'POST', upsert: true, body: { id, payload, revoked: false, expires_at: new Date(expires).toISOString() },
    }).then(() => callback(), callback);
  };
  store.destroy = (id, callback = () => {}) => {
    // A tombstone prevents a concurrent save from reopening a closed session.
    database('siduper_sessions', { on_conflict: 'id' }, { method: 'POST', upsert: true, body: {
      id, payload: {}, revoked: true, expires_at: new Date(Date.now() + 8 * day).toISOString(),
    } }).then(() => callback(), callback);
  };
  store.touch = (_id, _payload, callback = () => {}) => callback();
  return store;
}

export function createAudit({ sessionDir, database }) {
  const file = path.join(sessionDir, 'siduper-audit.jsonl');
  const targetId = value => typeof value === 'string' && /^[\w.-]{1,80}$/u.test(value) ? value : '';
  const write = async (actor, action, target, result = 'ok') => {
    const event = { id: randomUUID(), at: new Date().toISOString(), actor: targetId(actor?.id), role: actor?.role || '',
      action, target: targetId(target), result };
    if (database) await database('siduper_audit', {}, { method: 'POST', body: event });
    else {
      await mkdir(path.dirname(file), { recursive: true });
      await appendFile(file, JSON.stringify(event) + '\n', { mode: 0o600 });
    }
  };
  async function list() {
    if (database) return database('siduper_audit', { select: 'id,at,actor,role,action,target,result', order: 'at.desc', limit: '200' });
    try {
      const content = await readFile(file, 'utf8');
      return content.trim().split('\n').filter(Boolean).slice(-200).reverse().map(line => JSON.parse(line));
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw accessError(503, 'Audit Log tidak tersedia.');
    }
  }
  return { write, list };
}
