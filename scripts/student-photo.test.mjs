import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import session from 'express-session';
import { createApp } from '../server/app.mjs';
import { createPhotoService } from '../server/photos.mjs';
import { createSheetsService } from '../server/sheets.mjs';
import { permissionSet } from '../server/access/permissions.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aDVEAAAAASUVORK5CYII=', 'base64');
const driveLink = 'https://drive.google.com/file/d/file_test_A123/view?resourcekey=key_test';
const raster = () => new Response(png, { headers: { 'content-type': 'image/png' } });
const auth = { getAccessToken: async () => ({ token: 'test-drive-access-token' }) };

test('Drive photo is fetched once with media scope request and the resource key', async () => {
  const calls = [];
  const photos = createPhotoService({ auth, fetcher: async (url, options) => {
    calls.push({ url: new URL(url), options });
    return raster();
  } });
  const [first, second] = await Promise.all([photos.load(driveLink), photos.load(driveLink)]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.origin, 'https://www.googleapis.com');
  assert.equal(calls[0].url.pathname, '/drive/v3/files/file_test_A123');
  assert.equal(calls[0].url.searchParams.get('alt'), 'media');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-drive-access-token');
  assert.equal(calls[0].options.headers['X-Goog-Drive-Resource-Keys'], 'file_test_A123/key_test');
  assert.deepEqual(first, { type: 'image/png', bytes: png });
  assert.deepEqual(second, first);
});

test('Drive fallback follows a Google image redirect without forwarding credentials', async () => {
  const calls = [];
  const photos = createPhotoService({ auth, fetcher: async (url, options) => {
    calls.push({ url, options });
    if (calls.length === 1) return new Response('', { status: 403 });
    if (calls.length === 2) return Response.redirect('https://lh3.googleusercontent.com/image-fixture');
    return raster();
  } });
  assert.deepEqual(await photos.load(driveLink), { type: 'image/png', bytes: png });
  assert.equal(new URL(calls[1].url).pathname, '/thumbnail');
  assert.equal(new URL(calls[1].url).searchParams.get('sz'), 'w640');
  assert.equal(calls[1].options.headers, undefined);
  assert.equal(calls[2].options.headers, undefined);
});

test('rejects unsafe sources, redirects, non-images, and oversized images', async () => {
  const calls = [];
  const photos = createPhotoService({ auth, fetcher: async url => {
    calls.push(url);
    if (url.endsWith('/redirect')) return Response.redirect('https://outside.example.test/private');
    if (url.endsWith('/large')) return new Response(png, { headers: { 'content-type': 'image/png', 'content-length': '5000000' } });
    return new Response('<svg/>', { headers: { 'content-type': 'image/png' } });
  } });
  assert.equal(await photos.load('https://outside.example.test/photo.png'), null);
  assert.equal(await photos.load('https://drive.google.com.invalid/file/d/file_test_A123/view'), null);
  assert.equal(await photos.load('https://user@lh3.googleusercontent.com/photo'), null);
  assert.equal(await photos.load('https://lh3.googleusercontent.com/redirect'), null);
  assert.equal(await photos.load('https://lh3.googleusercontent.com/large'), null);
  assert.equal(await photos.load('https://lh3.googleusercontent.com/non-image'), null);
  assert.equal(calls.length, 3);
});

test('photo lookup handles hyperlinks and checks that the current sheet row has the same identities', async () => {
  let linkName = 'Siswa Uji';
  const values = cells => [{ values: cells.map(cell => typeof cell === 'string' ? { formattedValue: cell } : cell) }];
  const sheets = createSheetsService({ spreadsheetId: 'photo_test_sheet', auth: { async request({ url }) {
    const request = new URL(url);
    assert.deepEqual(request.searchParams.getAll('ranges'), ["'Data Siswa Duper'!A1:D1", "'Data Siswa Duper'!A7:D7"]);
    return { data: { sheets: [{ data: [
      { rowData: values(['No', 'Foto', 'No. Induk', 'Nama Siswa']) },
      { startRow: 6, rowData: values(['7', { formattedValue: 'Foto siswa', hyperlink: driveLink }, 'S007', linkName]) },
    ] }] } };
  } } });
  const record = { rowNumber: 7, No: '7', 'No. Induk': 'S007', 'Nama Siswa': 'Siswa Uji' };
  assert.equal(await sheets.readProfilePhoto(record, 4), driveLink);
  linkName = 'Nama lain setelah baris berpindah';
  assert.equal(await sheets.readProfilePhoto(record, 4), '');
});

test('photo route requires tracking and student permissions and returns each selected record only', async t => {
  const users = ['ADMIN','TEACHER','STAFF'].map(role => ({
    name: role, id: role, username: role.toLowerCase(), authUserId: role, email: role + '@example.test', provider: 'supabase',
    role, schoolId: 'A', schoolName: 'Sekolah A', permissions: permissionSet(role, 'ADMINISTRASI'),
  }));
  const rows = [
    { rowNumber: 2, No: '7', 'No. Induk': 'S007', 'Nama Siswa': 'Siswa satu', 'Asal Sekolah': 'Sekolah A', Foto: 'file-a' },
    { rowNumber: 3, No: '8', 'No. Induk': 'S008', 'Nama Siswa': 'Siswa dua', 'Asal Sekolah': 'Sekolah B', Foto: 'file-b' },
    { rowNumber: 4, No: '9', 'No. Induk': 'S009', 'Nama Siswa': 'Tanpa foto', 'Asal Sekolah': 'Sekolah A', Foto: '' },
  ];
  const profileTable = { headers: Object.keys(rows[0]).filter(key => key !== 'rowNumber'), records: rows };
  const fetched = [], requested = [];
  const app = await createApp({
    config: { provider: 'supabase', origin: 'http://localhost:5173', port: 3001, sessionSecret: 'fixture-for-photo-unit-testing-only' },
    directory: { read: async () => ({ byUsername: name => users.find(user => user.username === name),
      byAuthId: id => users.find(user => user.authUserId === id), tables: { users: { headers: [] } } }) },
    sheets: {
      sync: async () => ({ sheets: { 'Data Siswa Duper': profileTable } }),
      async readProfilePhoto(profile) { requested.push(profile.No); return profile.Foto; },
    },
    photos: { async load(source) {
      fetched.push(source);
      return { type: 'image/png', bytes: source === 'file-a' ? png : Buffer.concat([png, Buffer.from([1])]) };
    } },
    supabase: {
      login: async email => ({ access_token: email, refresh_token: email, expires_in: 900 }),
      user: async email => ({ id: users.find(user => user.email === email).authUserId, email }),
    },
    audit: { write: async () => {} },
    sessionStore: new session.MemoryStore(),
    serveFrontend: false,
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const photo = (id, cookie = '') => fetch(origin + '/api/students/' + id + '/photo?id=file-b', { headers: { Cookie: cookie } });
  async function login(username) {
    const res = await fetch(origin + '/api/auth/login', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ username, password: 'fixture-password-only' }) });
    assert.equal(res.status, 200);
    await res.json();
    return res.headers.get('set-cookie').split(';')[0];
  }
  assert.equal((await photo('no-7')).status, 401);
  const teacher = await login('teacher');
  assert.equal((await photo('no-8', teacher)).status, 403);
  assert.equal((await photo('no-7', teacher)).status, 403);
  const staff = await login('staff');
  assert.equal((await photo('no-7', staff)).status, 403);
  assert.deepEqual(requested, []);
  const admin = await login('admin');
  const first = await photo('no-7', admin);
  const second = await photo('induk-S008', admin);
  assert.equal(first.headers.get('content-type'), 'image/png');
  assert.equal(first.headers.get('cache-control'), 'no-store');
  assert.equal(first.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.deepEqual(Buffer.from(await first.arrayBuffer()), png);
  assert.deepEqual(Buffer.from(await second.arrayBuffer()), Buffer.concat([png, Buffer.from([1])]));
  assert.equal((await photo('no-9', admin)).status, 204);
  assert.equal((await photo('no-unknown', admin)).status, 404);
  assert.deepEqual(requested, ['7','8','9']);
  assert.deepEqual(fetched, ['file-a','file-b']);
});
