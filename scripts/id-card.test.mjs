import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import session from 'express-session';
import { createApp } from '../server/app.mjs';
import { birthDate, cardStudentNumber, cardStudents, createStudentFolderService, matchStudentFolder } from '../server/id-card.mjs';
import { permissionSet } from '../server/access/permissions.mjs';

const rows = [
  { rowNumber: 2, No: '1', 'No. Induk': '001', 'Nama Siswa': 'Siswa Satu', 'Tanggal Lahir': '8 April 2007', Jurusan: 'Service', Tahun: '2026', Batch: '1', Foto: 'photo-a', 'Asal Sekolah': 'Sekolah A' },
  { rowNumber: 7, No: '2', 'No. Induk': '002', 'Nama Siswa': 'Siswa Dua', 'Tanggal Lahir': '2006-02-28', Jurusan: 'Product', Tahun: '2026', Batch: '2', Foto: 'photo-b', 'Asal Sekolah': 'Sekolah B' },
];
const sheet = { headers: Object.keys(rows[0]).filter(key => key !== 'rowNumber'), records: rows };

test('maps actual headers independently of column position and validates calendar dates', () => {
  const mapped = cardStudents({ ...sheet, headers: [...sheet.headers].reverse() }, 'sheet-one');
  assert.equal(mapped[0].studentNumber, '001');
  assert.equal(mapped[0].displayStudentNumber, '26-MGK-1-001');
  assert.equal(mapped[0].dateOfBirth, '2007-04-08');
  assert.equal(mapped[0].department, 'Service');
  assert.deepEqual(mapped[0].issues, []);
  assert.ok(mapped[0].qrValue.startsWith('siduper:student:'));
  assert.notEqual(mapped[0].qrValue, mapped[1].qrValue);
  assert.equal(birthDate('February 29, 2008'), '2008-02-29');
  assert.equal(birthDate('29 Februari 2008'), '2008-02-29');
  for (const invalid of ['31 April 2007', '29 February 2007', '2007-13-01', '', 'not-a-date']) assert.equal(birthDate(invalid), '');
  const duplicate = cardStudents({ ...sheet, records: [rows[0], { ...rows[1], 'No. Induk': '001' }] });
  assert.ok(duplicate.every(student => student.issues.some(issue => issue.includes('tidak unik'))));
  assert.ok(duplicate.every(student => student.qrValue === ''));
});

test('card number uses entering year and each student’s batch while preserving the source student number', () => {
  const letterBatch = { ...rows[0], Batch: 'L', 'No. Induk': '3181' };
  const [student] = cardStudents({ ...sheet, records: [letterBatch] });
  assert.equal(student.displayStudentNumber, '26-MGK-L-3181');
  assert.equal(student.studentNumber, '3181');
  assert.equal(cardStudentNumber('2026', 'Batch L', '3181'), '26-MGK-L-3181');
  assert.equal(cardStudentNumber('2022', 'XLIV', '0042'), '22-MGK-XLIV-0042');
  assert.equal(cardStudentNumber('2026', '', '3181'), '');
  assert.equal(cardStudentNumber('', 'L', '3181'), '');
});

test('folder matching fails closed for wrong name, duplicate names, year and batch conflicts', () => {
  const students = cardStudents(sheet);
  const student = students[0];
  const entries = [{ id: 'folder_A', name: 'SISWA SATU', batch: 'GELOMBANG I' }];
  assert.equal(matchStudentFolder(student, students, entries), 'https://drive.google.com/drive/folders/folder_A');
  assert.equal(matchStudentFolder(student, students, [...entries, ...entries]), '');
  assert.equal(matchStudentFolder(student, students, [{ ...entries[0], name: 'Siswa Sat' }]), '');
  assert.equal(matchStudentFolder(student, students, [{ ...entries[0], batch: 'II' }]), '');
  assert.equal(matchStudentFolder(student, [...students, { ...student, studentNumber: '003' }], entries), '');
});

test('folder lookup uses read-only GET, correct year/batch, bounded cache and no failed lookup fallback', async () => {
  let calls = 0, now = 1, unavailable = false;
  const service = createStudentFolderService({ folderId: 'root_folder_123', now: () => now, auth: { async request(request) {
    calls++;
    assert.equal(request.method, 'GET');
    const query = new URL(request.url).searchParams.get('q');
    assert.ok(query.includes('trashed=false'));
    if (unavailable) throw new Error('Unavailable');
    if (query.includes('root_folder_123')) return { data: { files: [{ id: 'year_2026', name: '2026' }] } };
    if (query.includes('year_2026')) return { data: { files: [{ id: 'batch_one', name: 'GELOMBANG I' }] } };
    return { data: { files: [{ id: 'folder_a_123', name: 'Siswa Satu' }] } };
  } } });
  const students = cardStudents(sheet);
  const first = await service.resolve(students);
  assert.equal(first.students[0].qrValue, 'https://drive.google.com/drive/folders/folder_a_123');
  assert.equal(first.students[1].qrValue, '');
  assert.equal(calls, 3);
  await service.resolve(students);
  assert.equal(calls, 3);
  unavailable = true;
  now += 300_001;
  const failed = await service.resolve(students);
  assert.ok(failed.folderWarning);
  assert.ok(failed.students.every(student => !student.qrValue && student.issues.length));
});

test('ID Card API enforces sessions, live permissions, school scope, export permissions and photo identity', async t => {
  const users = ['ADMIN', 'TEACHER', 'STAFF'].map(role => ({ id: role, name: role, username: role.toLowerCase(),
    authUserId: role, email: role + '@example.test', provider: 'supabase', role, schoolId: 'A', schoolName: 'Sekolah A',
    permissions: permissionSet(role, 'ADMINISTRASI') }));
  // Explicit test grant checks school scoping even if a future role policy permits teachers to use cards.
  users[1].permissions['id-card'] = ['view'];
  let stale = false;
  const requestedPhotos = [], writes = [];
  const denyWrite = () => { writes.push(true); throw new Error('No writes allowed'); };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aDVEAAAAASUVORK5CYII=', 'base64');
  const app = await createApp({
    config: { provider: 'supabase', origin: 'http://localhost:5173', port: 3001, studentSheet: 'test-sheet', sessionSecret: 'fixture-id-card-session-secret-only' },
    directory: { read: async () => ({ byUsername: name => users.find(user => user.username === name),
      byAuthId: id => users.find(user => user.authUserId === id), tables: { users: { headers: [] } } }) },
    sheets: { sync: async () => ({ sheets: { 'Data Siswa Duper': sheet }, status: { lastError: stale ? 'unavailable' : '' } }),
      readProfilePhoto: async record => { requestedPhotos.push(record.rowNumber); return record.Foto; },
      createRecord: denyWrite, updateRecord: denyWrite, deleteRecord: denyWrite },
    photos: { load: async source => ({ type: 'image/png', bytes: Buffer.concat([png, Buffer.from(source)]) }) },
    folders: { resolve: async students => ({ students: students.map(student => ({ ...student, qrValue: 'https://drive.google.com/drive/folders/' + student.studentNumber })) }) },
    supabase: { login: async email => ({ access_token: email, refresh_token: email, expires_in: 900 }),
      user: async email => ({ id: users.find(user => user.email === email).authUserId, email }) },
    audit: { write: async () => {} }, sessionStore: new session.MemoryStore(), serveFrontend: false,
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const get = (path = '', cookie = '') => fetch(origin + '/api/id-card/students' + path, { headers: { Cookie: cookie } });
  async function login(username) {
    const response = await fetch(origin + '/api/auth/login', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' }, body: JSON.stringify({ username, password: 'fixture-password-only' }) });
    assert.equal(response.status, 200);
    await response.json();
    return response.headers.get('set-cookie').split(';')[0];
  }
  assert.equal((await get()).status, 401);
  const staff = await login('staff');
  assert.equal((await get('', staff)).status, 403);
  const teacher = await login('teacher');
  const scoped = await get('?qr=identifier', teacher);
  assert.equal(scoped.headers.get('cache-control'), 'no-store');
  const data = await scoped.json();
  assert.equal(data.students.length, 1);
  assert.equal(data.students[0].studentNumber, '001');
  assert.equal(data.students[0].displayStudentNumber, '26-MGK-1-001');
  assert.equal(Object.hasOwn(data.students[0], 'rowNumber'), false);
  assert.equal((await get('/induk-002', teacher)).status, 404);
  assert.equal((await get('/induk-002/photo', teacher)).status, 404);
  assert.equal((await get('/induk-001?action=export', teacher)).status, 403);
  const image = await get('/induk-001/photo?source=photo-b', teacher);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), Buffer.concat([png, Buffer.from('photo-a')]));
  assert.deepEqual(requestedPhotos, [2]);
  const admin = await login('admin');
  assert.equal((await get('/induk-002?action=export', admin)).status, 200);
  assert.equal((await get('?qr=bad', admin)).status, 400);
  assert.equal((await get('/induk-002?action=delete', admin)).status, 400);
  stale = true;
  assert.equal((await get('', admin)).status, 503);
  stale = false;
  delete users[0].permissions['id-card'];
  assert.equal((await get('/induk-002/photo', admin)).status, 403);
  assert.deepEqual(writes, []);
});
