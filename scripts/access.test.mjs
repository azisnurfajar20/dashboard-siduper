import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createApp } from '../server/app.mjs';
import { authConfig, googleCredentials } from '../server/access/config.mjs';
import { directorySnapshot, parseTable } from '../server/access/directory.mjs';
import { can, permissionSet, accessError } from '../server/access/permissions.mjs';
import { createSupabase } from '../server/access/supabase.mjs';
import { serializeSessionFiles, tokenBox } from '../server/access/storage.mjs';
import session from 'express-session';

const config = { provider: 'supabase', origin: 'http://localhost:5173', port: 3001, sessionSecret: randomUUID() };
const master = 'Data Siswa Duper', docs = 'Data Proses Dokumen', placement = 'Data Proses Placement';
const groups = ['SUPER_ADMIN','ADMIN','STAFF','TEACHER'];
const prefix = ['root','admin','staff','teacher','other','inactive'];
const ids = Object.fromEntries(prefix.map(name => [name, randomUUID()]));
const email = username => username + '@example.test';
const password = 'test-password';
const schoolA = 'SMK Uji 1', schoolB = 'SMK Uji 1 Cabang';
const headers = ['USERNAME','USER_ID','FULL_NAME','SCHOOL_ID','EMAIL','ROLE','AUTH_USER_ID','DEPARTMENT','STATUS'];
const profiles = prefix.map((username, index) => [username, username + '-id', username, index === 3 ? 'SCH1' : index === 4 || index === 5 ? 'SCH2' : '',
  email(username), groups[Math.min(index, 3)], ids[username], index === 2 ? 'DOKUMEN' : '', index === 5 ? 'INACTIVE' : 'ACTIVE']);
const roles = [['ROLE_ID','DESCRIPTION','ROLE_NAME'], ...groups.map((role, index) => ['R' + index, '', role])];
const schools = [['CITY','STATUS','SCHOOL_NAME','SCHOOL_ID'], ['', 'ACTIVE', schoolA, 'SCH1'], ['', 'ACTIVE', schoolB, 'SCH2']];
const permissionHeader = ['ROLE','MODULE','CAN_VIEW','CAN_CREATE','CAN_UPDATE','CAN_DELETE','CAN_EXPORT'];
const student = (no, name, school, schoolId) => ({ rowNumber: 1232 + Number(no), No: no, 'Nama Siswa': name, 'Asal Sekolah': school, 'SCHOOL_ID': schoolId ?? '',
  'Status Siswa': 'Lulus', 'No. Induk': no + '000', 'Status Keuangan': 'PRIVATE_FINANCE', 'No. Handphone': 'PRIVATE_PHONE' });
const rows = [student('1','Siswa Satu',schoolA), student('2','Siswa Dua',schoolB), student('3','Siswa Tanpa Sekolah',''),
  student('4','Siswa Konflik',schoolA,'SCH2'), student('5','Siswa Ganda',schoolA), student('5','Siswa Ganda Lain',schoolB)];
const docRows = rows.slice(0,5).map(item => ({
  rowNumber: item.rowNumber + 30, No: item.No, 'Nama Siswa': item['Nama Siswa'],
  'Paspor': 'PRIVATE_NUMBER', 'File Dokumen': 'PRIVATE_FILE', 'Keterangan Dokument': 'Lengkap', _linked: true,
}));
const sheets = {
  [master]: { headers: Object.keys(rows[0]).filter(key => key !== 'rowNumber'), records: rows },
  [docs]: { headers: ['No','Nama Siswa','Paspor','Keterangan Dokument','File Dokumen'], relationField: 'No', records: docRows },
  [placement]: { headers: ['No','Nama Siswa','Status Placement'], relationField: 'No', records: [
    { rowNumber: 26, No: '1', 'Nama Siswa': 'Nama Tidak Cocok', 'Status Placement': 'diterima' },
    { rowNumber: 27, No: '2', 'Nama Siswa': 'Siswa Dua', 'Status Placement': 'diterima' },
  ] },
};

function fakeDirectory(userRows = profiles, permissionRows, schoolRows = schools) {
  const tables = { users: parseTable('users', [headers, ...userRows]), schools: parseTable('schools', schoolRows), roles: parseTable('roles', roles) };
  if (permissionRows) tables.permissions = parseTable('permissions', [permissionHeader, ...permissionRows]);
  return directorySnapshot(tables);
}

test('header mapping, duplicate username/email, and ambiguous schools fail closed', () => {
  assert.equal(fakeDirectory().byUsername('  TEACHER ')?.schoolName, schoolA);
  assert.equal(fakeDirectory().byEmail('  TEACHER@EXAMPLE.TEST ')?.schoolName, schoolA);
  assert.equal(fakeDirectory().byUsername('inactive'), undefined);
  assert.equal(fakeDirectory().byEmail(email('inactive')), undefined);
  for (const index of [0,4]) {
    const another = [...profiles[4]];
    another[index] = profiles[3][index];
    const directory = fakeDirectory([...profiles.slice(0,4), another]);
    assert.equal(directory.byUsername('teacher'), undefined);
    assert.equal(directory.byEmail(email('teacher')), undefined);
  }
  assert.equal(fakeDirectory(profiles, undefined, [...schools, ['', 'ACTIVE', '  smk uji 1  ', 'SCH3']]).byUsername('teacher'), undefined);
  assert.equal(fakeDirectory(profiles, undefined, schools.slice(0,1)).byUsername('teacher'), undefined);
  assert.throws(() => parseTable('users', [['USERNAME','EMAIL','EMAIL']]), { status: 503 });
  assert.equal(fakeDirectory().byAuthId(randomUUID()), undefined);
});

test('permission records cannot elevate role or department', () => {
  const rights = allowed => [{ role: 'TEACHER', module: 'users', allowed }, { role: 'TEACHER', module: 'documents', allowed }];
  const teacher = { permissions: permissionSet('TEACHER', '', rights(['view','create','export'])) };
  assert.equal(can(teacher, 'documents'), true);
  assert.equal(can(teacher, 'documents', 'create'), false);
  assert.equal(can(teacher, 'users'), false);
  assert.equal(can(teacher, 'tracking'), false);
  const staff = { permissions: permissionSet('STAFF', 'DOKUMEN') };
  assert.equal(can(staff, 'documents','update'), true);
  assert.equal(can(staff, 'ojt'), false);
  assert.equal(can({ permissions: permissionSet('ADMIN') }, 'users'), false);
});

test('environment validation and encrypted token storage', async () => {
  const env = { AUTH_PROVIDER: 'supabase', GOOGLE_SPREADSHEET_ID: 'student-test', GOOGLE_SHEETS_USER_SPREADSHEET_ID: 'directory-test',
    SESSION_SECRET: randomUUID(), APP_ORIGIN: 'https://siduper.example.test', SUPABASE_URL: 'https://auth.example.test',
    SUPABASE_PUBLISHABLE_KEY: 'key-for-tests' };
  assert.throws(() => authConfig({ ...env, SUPABASE_URL: 'http://auth.example.test' }), /SUPABASE_URL/);
  assert.throws(() => authConfig({ ...env, VERCEL: '1' }), /SUPABASE_SERVICE_ROLE_KEY/);
  assert.throws(() => authConfig({ ...env, AUTH_PROVIDER: 'wrong' }), /AUTH_PROVIDER/);
  assert.throws(() => authConfig({ ...env, HOST: '0.0.0.0' }), /Listener lokal SIDUPER/);
  assert.equal(authConfig(env).provider, 'supabase');
  const serverless = authConfig({
    ...env, VERCEL: '1', HOST: '0.0.0.0', PORT: '80',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key-for-tests', APP_ORIGIN: env.APP_ORIGIN + '/',
  });
  assert.equal(serverless.origin, env.APP_ORIGIN);
  assert.equal(serverless.serverless, true);
  await assert.rejects(googleCredentials({ GOOGLE_SERVICE_ACCOUNT_JSON: 'invalid-json-fixture' }), {
    message: 'GOOGLE_SERVICE_ACCOUNT_JSON harus berisi JSON service account yang valid.',
  });
  assert.equal((await googleCredentials({ GOOGLE_SERVICE_ACCOUNT_EMAIL: 'qa@example.test', GOOGLE_PRIVATE_KEY: 'first\\nnext' })).private_key, 'first\nnext');
  const encryption = tokenBox(env.SESSION_SECRET), secret = { access: 'TOKEN_TEST', refresh: 'REFRESH_TEST' };
  const sealed = encryption.seal(secret);
  assert.ok(!sealed.includes(secret.access));
  assert.deepEqual(encryption.open(sealed), secret);
  assert.equal(tokenBox(randomUUID()).open(sealed), null);
});

test('rolling file sessions cannot be restored by a read that overlaps logout', async () => {
  let entry = { auth: 'old-session' }, finishRead;
  const started = new Promise(resolve => { finishRead = resolve; });
  let completeTouch;
  const store = serializeSessionFiles({
    set(_id, value, callback) { entry = value; callback(); },
    destroy(_id, callback) { entry = undefined; callback(); },
    touch(_id, _value, callback) {
      const old = entry;
      completeTouch = () => { entry = old; callback(); };
      finishRead();
    },
  }, true);
  const renewed = new Promise(resolve => store.touch('session', entry, resolve));
  await started;
  const loggedOut = new Promise(resolve => store.destroy('session', resolve));
  completeTouch();
  await Promise.all([renewed, loggedOut]);
  assert.equal(entry, undefined);
});

test('Supabase exchange uses separate API keys and safe recovery URL', async () => {
  const calls = [];
  const client = createSupabase({ supabaseUrl: 'https://auth.example.test', origin: config.origin, publishable: 'publishable-only', adminKey: 'admin-only' },
    async (url, opts) => { calls.push({ url, ...opts }); return Response.json({ id: ids.root }); });
  await client.login(email('root'), password);
  await client.createUser(email('new'), password);
  await client.recover(email('root'));
  await client.verifyRecovery('hash-test-value');
  assert.equal(calls[0].headers.apikey, 'publishable-only');
  assert.equal(calls[1].headers.apikey, 'admin-only');
  assert.equal(new URL(calls[2].url).searchParams.get('redirect_to'), config.origin + '/authentication/reset-password');
  assert.deepEqual(JSON.parse(calls[3].body), { token_hash: 'hash-test-value', type: 'recovery' });
  assert.ok(calls.every(call => call.redirect === 'error'));
});

test('Express rejects unauthorized access and scopes each account against current data', async t => {
  let source = fakeDirectory(), records = sheets, authMismatch = false, sourceError = false, directoryError = false, writes = 0, n = 0;
  let now = Date.now();
  const sent = [], auditEvents = [], usersByToken = new Map();
  const tokens = username => {
    const suffix = username + '-' + ++n;
    usersByToken.set(suffix, { id: authMismatch ? ids.other : ids[username], email: email(username), updated_at: 'now' });
    return { access_token: suffix, refresh_token: username, expires_in: 900 };
  };
  const supabase = {
    adminAvailable: true,
    async login(address, secret) {
      if (secret !== password) throw accessError(401, 'test rejected');
      return tokens(address.split('@')[0]);
    },
    async user(token) { return usersByToken.get(token); },
    async logout(token) { usersByToken.delete(token); },
    async refresh(token) { return tokens(token); },
    async recover(address) { sent.push(address); },
    async verifyRecovery(hash) {
      if (hash !== 'valid-recovery-hash') throw accessError(401, 'test rejected');
      return tokens('teacher');
    },
    async setPassword() { writes++; },
  };
  const directory = { read: async () => {
    if (directoryError) throw accessError(503, 'Directory unavailable');
    return source;
  } };
  const audit = { write: async (_actor, action) => auditEvents.push(action), list: async () => [] };
  const create = await createApp({ config, sheets: {
    sync: async () => ({ sheets: records, fetchedAt: 'test', status: { connection: 'connected', lastError: sourceError ? 'stale' : '' } }),
    createRecord: async () => { writes++; return { rowNumber: 2 }; },
    updateRecord: async () => { writes++; return { rowNumber: 2 }; },
  }, directory, supabase, audit, now: () => now, sessionStore: new session.MemoryStore(), serveFrontend: false });
  const server = create.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  function agent() {
    let cookie = '';
    return {
      async request(path, method = 'GET', body, queryOptions = {}) {
        const headers = { Origin: config.origin, Cookie: cookie, ...queryOptions };
        if (method !== 'GET') headers['Content-Type'] = 'application/json';
        const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
        const setCookie = res.headers.get('set-cookie');
        if (setCookie) cookie = setCookie.split(';')[0];
        return { status: res.status, data: await res.json(), headers: res.headers };
      },
      cookie: () => cookie,
      login(username, passwordValue = password) { return this.request('/api/auth/login', 'POST', { username, password: passwordValue }); },
    };
  }
  const guest = agent();
  assert.equal((await guest.request('/api/data')).status, 401);
  assert.equal((await guest.request('/api/auth/login', 'POST', { username: 'root', password }, { Origin: 'https://invalid.example.test' })).status, 403);
  assert.equal((await guest.login('inactive')).status, 401);
  const unknown = await guest.login('unknown');
  const wrong = await guest.login('root', 'wrong');
  assert.equal(unknown.status, 401);
  assert.deepEqual(wrong.data, unknown.data);
  authMismatch = true;
  assert.equal((await guest.login('teacher')).status, 401);
  authMismatch = false;

  const sessions = {};
  for (const [index, name] of prefix.slice(0,5).entries()) {
    const app = agent();
    const result = await app.login(name);
    assert.equal(result.status, 200);
    assert.equal(result.data.user.role, groups[Math.min(index, 3)]);
    assert.match(result.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/i);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.equal(result.data.user.authUserId, undefined);
    sessions[name] = app;
  }
  const teacher = sessions.teacher, staff = sessions.staff, admin = sessions.admin;
  const emailLogin = await agent().login('  TEACHER@EXAMPLE.TEST  ');
  assert.equal(emailLogin.status, 200);
  assert.deepEqual(emailLogin.data.user, (await teacher.request('/api/auth/session')).data.user);
  assert.equal((await sessions.root.request('/api/admin/users')).status, 200);
  assert.equal((await admin.request('/api/admin/users')).status, 403);
  assert.equal((await teacher.request('/api/admin/users')).status, 403);
  const docUrl = '/api/data/' + encodeURIComponent(docs);
  const placeUrl = '/api/data/' + encodeURIComponent(placement);
  assert.equal((await teacher.request(docUrl + '/2', 'PUT', { Paspor: 'test' })).status, 403);
  assert.equal((await teacher.request(docUrl + '/2', 'DELETE', {})).status, 403);
  assert.equal((await staff.request(placeUrl, 'POST', {})).status, 403);
  assert.equal((await staff.request(docUrl, 'POST', {})).status, 201);
  assert.equal(writes, 1);
  const schoolOne = (await teacher.request('/api/data?schoolId=SCH2')).data;
  assert.deepEqual(schoolOne.sheets[master].records.map(row => row.No), ['1']);
  assert.deepEqual((await sessions.other.request('/api/data')).data.sheets[master].records.map(row => row.No), ['2']);
  assert.equal(schoolOne.sheets[docs].records[0].Paspor, '');
  assert.equal(schoolOne.sheets[placement].records.length, 0);
  assert.ok(!JSON.stringify(schoolOne).includes('PRIVATE_'));
  assert.ok(!(placement in (await staff.request('/api/data')).data.sheets));
  assert.equal((await teacher.request('/api/students/no-2')).status, 404);
  assert.deepEqual((await teacher.request('/api/students/no-1')).data.sheets[master].records.map(row => row.No), ['1']);
  assert.equal((await teacher.request('/api/export/authorize','POST', { accessRevision: schoolOne.viewer.accessRevision })).status, 403);
  source = fakeDirectory(profiles, [
    ['TEACHER','dashboard','TRUE'], ['TEACHER','tracking','TRUE'], ['TEACHER','documents','TRUE'], ['TEACHER','reports','TRUE','','','','TRUE'],
  ]);
  const withExport = (await teacher.request('/api/data')).data;
  const auth = { accessRevision: withExport.viewer.accessRevision, scopeRevision: withExport.scopeRevision };
  assert.equal((await teacher.request('/api/export/authorize','POST', auth)).status, 200);
  records = { ...sheets, [master]: { ...sheets[master], records: rows.slice(1) } };
  assert.equal((await teacher.request('/api/export/authorize','POST', auth)).status, 409);
  assert.equal((await teacher.request('/api/students/no-1')).status, 404);
  records = sheets;
  sourceError = true;
  assert.equal((await teacher.request('/api/data')).status, 503);
  sourceError = false;
  directoryError = true;
  assert.equal((await teacher.request('/api/data')).status, 503);
  directoryError = false;

  assert.equal((await guest.request('/api/auth/forgot-password','POST', { username: 'teacher' })).status, 200);
  assert.deepEqual(sent, [email('teacher')]);
  assert.equal((await guest.request('/api/auth/reset-password','POST', { tokenHash: 'valid-recovery-hash', password: 'new-test-password' })).status, 200);
  assert.ok(auditEvents.includes('password-reset'));
  assert.equal(writes, 2);
  const original = teacher.cookie();
  assert.equal((await teacher.request('/api/auth/logout', 'POST', {})).status, 200);
  assert.equal((await teacher.request('/api/data', 'GET', undefined, { Cookie: original })).status, 401);

  now += 8 * 60 * 60 * 1000 + 1;
  assert.equal((await admin.request('/api/data')).status, 401);
});

test('authorization re-reads disabled profiles before using active session', async t => {
  let directoryData = fakeDirectory();
  const app = await createApp({
    config, sessionStore: new session.MemoryStore(), serveFrontend: false,
    directory: { read: async () => directoryData },
    supabase: {
      login: async () => ({ access_token: 'qa-access', refresh_token: 'qa-refresh', expires_in: 900 }),
      user: async () => ({ id: ids.teacher, email: email('teacher') }),
    },
    sheets: { sync: async () => ({ sheets }) }, audit: { write: async () => {} },
  });
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: config.origin },
    body: JSON.stringify({ username: 'teacher', password }) });
  await login.json();
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  directoryData = fakeDirectory(profiles.map(row => row[0] === 'teacher' ? [...row.slice(0,-1), 'INACTIVE'] : row));
  const denied = await fetch(base + '/api/data', { headers: { Cookie: cookie } });
  assert.equal(denied.status, 401);
  await denied.json();
});

test('Super Admin links accounts and compensates for profile write failure', async t => {
  const root = fakeDirectory().byUsername('root');
  let snapshot = fakeDirectory(), failSave = false;
  const pending = new Map(), removed = [], events = [], saved = [];
  const directory = {
    read: async () => snapshot,
    locked: async work => work(),
    async save(_current, tab, row, values) {
      assert.equal(tab, 'users');
      assert.equal(row, null);
      if (failSave) throw accessError(503, 'test failure before profile write');
      saved.push(values);
      snapshot = fakeDirectory([...profiles, ...saved.map(account => headers.map(header => account[header] || ''))]);
    },
  };
  const app = await createApp({
    config, directory, sessionStore: new session.MemoryStore(), serveFrontend: false,
    audit: { write: async (_actor, action, _target, result) => events.push({ action, result }) },
    sheets: { sync: async () => ({ sheets }) },
    supabase: {
      adminAvailable: true,
      login: async () => ({ access_token: 'qa-root', refresh_token: 'qa-root-refresh', expires_in: 900 }),
      user: async () => ({ id: root.authUserId, email: root.email }),
      async createUser(email) {
        const id = randomUUID();
        pending.set(email, id);
        return { id };
      },
      async deleteUser(id) { removed.push(id); },
    },
  });
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const send = (route, body, cookie = '') => fetch(base + route, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: config.origin, Cookie: cookie }, body: JSON.stringify(body) });
  const login = await send('/api/auth/login', { username: 'root', password });
  await login.json();
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const profile = { name: 'Pengguna Uji', username: 'first-qa', email: 'first-qa@example.test',
    role: 'TEACHER', schoolId: 'SCH1', department: '', status: 'ACTIVE', password };
  const created = await send('/api/admin/users', profile, cookie);
  assert.equal(created.status, 201);
  await created.json();
  assert.equal(snapshot.byUsername(profile.username)?.authUserId, pending.get(profile.email));
  assert.equal(saved[0].password, undefined);
  assert.equal(removed.length, 0);
  const duplicate = await send('/api/admin/users', profile, cookie);
  assert.equal(duplicate.status, 409);
  await duplicate.json();
  failSave = true;
  const second = { ...profile, username: 'second-qa', email: 'second-qa@example.test' };
  const rolledBack = await send('/api/admin/users', second, cookie);
  assert.equal(rolledBack.status, 503);
  assert.match((await rolledBack.json()).error, /dibatalkan/);
  assert.deepEqual(removed, [pending.get(second.email)]);
  assert.ok(events.some(event => event.action === 'user.create' && event.result === 'pending'));
});

