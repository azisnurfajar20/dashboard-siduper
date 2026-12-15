import { createHash } from 'node:crypto';
import { JWT } from 'google-auth-library';
import { can, accessError, requirePermission, norm } from './access/permissions.mjs';
import { scopedIdCardProfiles } from './access/student-scope.mjs';

const text = value => String(value ?? '').normalize('NFKC').trim();
const key = value => norm(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const present = value => text(value) && !['-', '—', 'n/a'].includes(norm(value));
const months = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const indonesianMonths = ['januari','februari','maret','april','mei','juni','juli','agustus','september','oktober','november','desember'];

export function birthDate(value) {
  const input = text(value).toLowerCase();
  let year, month, day, match;
  if ((match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(input))) [, year, month, day] = match;
  else if ((match = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(input))) [, day, month, year] = match;
  else if ((match = /^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/.exec(input))) {
    [, day, , year] = match;
    month = Math.max(months.indexOf(match[2]), indonesianMonths.indexOf(match[2])) + 1;
  } else if ((match = /^([a-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(input))) {
    [, , day, year] = match;
    month = Math.max(months.indexOf(match[1]), indonesianMonths.indexOf(match[1])) + 1;
  } else return '';
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (Number(year) < 1900 || Number(year) > new Date().getUTCFullYear() || date.getUTCFullYear() !== Number(year) ||
      date.getUTCMonth() + 1 !== Number(month) || date.getUTCDate() !== Number(day)) return '';
  return [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
}

function field(row, headers, names) {
  const header = headers.find(header => names.some(name => norm(header) === norm(name)));
  return header ? text(row[header]) : '';
}

export function cardStudentNumber(year, batch, studentNumber) {
  const enteringYear = text(year);
  const batchCode = text(batch).toLocaleUpperCase('en-US').replace(/^(?:BATCH|GEL(?:OMBANG)?)\s*/u, '').trim();
  const sourceNumber = text(studentNumber);
  if (!/^(?:19|20)\d{2}$/.test(enteringYear) || !/^[\p{L}\p{N}]+$/u.test(batchCode) || !present(sourceNumber)) return '';
  return `${enteringYear.slice(-2)}-MGK-${batchCode}-${sourceNumber}`;
}

export function cardStudents(sheet, namespace = '', identityRows = sheet?.records ?? []) {
  const rows = sheet?.records ?? [], headers = sheet?.headers ?? [];
  const counts = new Map();
  for (const row of identityRows) {
    for (const field of ['No', 'No. Induk']) {
      const value = norm(row[field]);
      if (present(value)) counts.set(field + ':' + value, (counts.get(field + ':' + value) ?? 0) + 1);
    }
  }
  return rows.map((row, index) => {
    const studentNumber = field(row, headers, ['No. Induk', 'Nomor Induk', 'NIS']);
    const name = field(row, headers, ['Nama Siswa', 'Nama Lengkap']);
    const dateOfBirth = birthDate(field(row, headers, ['Tanggal Lahir', 'Date of Birth', 'D.O.B']));
    const department = field(row, headers, ['Jurusan', 'Program Pendidikan']);
    const year = field(row, headers, ['Tahun', 'Angkatan']);
    const batch = field(row, headers, ['Batch', 'Gelombang']);
    const displayStudentNumber = cardStudentNumber(year, batch, studentNumber);
    const hasPhoto = Boolean(present(field(row, headers, ['Foto'])));
    const uniqueNumber = present(studentNumber) && counts.get('No. Induk:' + norm(studentNumber)) === 1;
    const uniqueNo = present(row.No) && counts.get('No:' + norm(row.No)) === 1;
    const id = uniqueNumber ? 'induk-' + norm(studentNumber) : uniqueNo ? 'no-' + norm(row.No) : 'invalid-' + index;
    const issues = [];
    if (!present(name)) issues.push('Nama siswa belum tersedia.');
    if (!uniqueNumber) issues.push('Nomor induk belum tersedia atau tidak unik.');
    if (!displayStudentNumber) issues.push('Nomor kartu belum lengkap: periksa Tahun, Batch, dan No. Induk siswa.');
    if (!dateOfBirth) issues.push('Tanggal lahir kosong atau tidak valid.');
    if (!present(department)) issues.push('Program pendidikan belum tersedia.');
    if (!hasPhoto) issues.push('Foto siswa belum tersedia.');
    const qrValue = uniqueNumber ? 'siduper:student:' + createHash('sha256').update(namespace + '\0' + norm(studentNumber)).digest('hex').slice(0, 32) : '';
    return { id, name, studentNumber, displayStudentNumber, dateOfBirth, department, year, batch, hasPhoto,
      photoUrl: '/api/id-card/students/' + encodeURIComponent(id) + '/photo', qrValue, issues };
  });
}

function batchKey(value) {
  const valueKey = key(value).replace(/^(gelombang|gel|batch)\s*/, '');
  return ({ i: '1', ii: '2', iii: '3', iv: '4', v: '5' })[valueKey] ?? valueKey;
}

export function matchStudentFolder(student, students, entries) {
  // Do not guess by fuzzy name similarity: a wrong QR would expose another student's folder.
  const peers = students.filter(item => key(item.year) === key(student.year) && key(item.name) === key(student.name));
  const exactNumber = entries.filter(entry => key(entry.name) === key(student.studentNumber) ||
    key(entry.name) === key(student.studentNumber + ' ' + student.name));
  let candidates = exactNumber.length ? exactNumber : entries.filter(entry => key(entry.name) === key(student.name));
  // Global cohort codes (XLIII, LI, etc.) are not annual GELOMBANG I/II.
  const annualBatch = /^[1-5]$/.test(batchKey(student.batch));
  candidates = candidates.filter(entry => !entry.batch || !annualBatch || batchKey(entry.batch) === batchKey(student.batch));
  if (!exactNumber.length && peers.length !== 1) return '';
  if (candidates.length !== 1) return '';
  return 'https://drive.google.com/drive/folders/' + candidates[0].id;
}

export function createStudentFolderService({ folderId, credentials, auth, now = () => Date.now() }) {
  const validRoot = /^[\w-]{10,200}$/.test(folderId ?? '');
  const client = auth ?? (validRoot ? new JWT({ email: credentials.client_email, key: credentials.private_key,
    scopes: ['https://www.googleapis.com/auth/drive.readonly'] }) : null);
  let cached, pending;
  async function children(id) {
    const result = [];
    let pageToken;
    for (let page = 0; page < 10; page++) {
      const url = new URL('https://www.googleapis.com/drive/v3/files');
      url.search = new URLSearchParams({ q: `'${id}' in parents and trashed=false and mimeType='application/vnd.google-apps.folder'`,
        fields: 'nextPageToken,files(id,name)', pageSize: '1000', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
        ...(pageToken && { pageToken }) });
      const { data } = await client.request({ url: url.href, method: 'GET', retry: false, timeout: 12000 });
      if (!Array.isArray(data.files)) throw new Error('INVALID_DRIVE_RESPONSE');
      result.push(...data.files);
      pageToken = data.nextPageToken;
      if (!pageToken) return result;
    }
    throw new Error('FOLDER_LIST_LIMIT');
  }
  async function load() {
    if (!validRoot) return { years: new Map(), warning: 'Folder induk siswa belum dikonfigurasi di server.' };
    const years = new Map();
    const roots = (await children(folderId)).filter(folder => /^(19|20)\d{2}$/.test(folder.name.trim()));
    if (roots.length > 50) throw new Error('YEAR_FOLDER_LIMIT');
    for (const root of roots) {
      const year = root.name.trim();
      if (years.has(year)) { years.set(year, []); continue; }
      const direct = await children(root.id);
      const groups = direct.filter(folder => /^(gelombang|gel|batch)\s*(\d+|[ivx]+)$/i.test(folder.name.trim()));
      if (groups.length > 20) throw new Error('BATCH_FOLDER_LIMIT');
      const entries = direct.filter(folder => !groups.includes(folder)).map(folder => ({ ...folder, batch: '' }));
      for (const group of groups) entries.push(...(await children(group.id)).map(folder => ({ ...folder, batch: group.name })));
      years.set(year, entries);
    }
    return { years, warning: roots.length ? '' : 'Folder tahun tidak ditemukan di dalam folder induk siswa.' };
  }
  async function directory() {
    if (cached && now() - cached.at < 300_000) return cached.value;
    pending ??= load().then(value => { cached = { at: now(), value }; return value; }).finally(() => { pending = undefined; });
    return pending;
  }
  return { async resolve(students, allStudents = students) {
    let source;
    try { source = await directory(); }
    catch { return { students: students.map(student => ({ ...student, qrValue: '', issues: [...student.issues, 'Folder siswa belum dapat diverifikasi.'] })),
      folderWarning: 'Google Drive belum dapat dibaca. Periksa akses folder dan Drive API, lalu muat ulang.' }; }
    return { students: students.map(student => {
      const qrValue = matchStudentFolder(student, allStudents, source.years.get(student.year) ?? []);
      return { ...student, qrValue, issues: qrValue ? student.issues : [...student.issues, 'Folder siswa tidak ditemukan atau pencocokannya tidak unik.'] };
    }), ...(source.warning && { folderWarning: source.warning }) };
  } };
}

export function installIdCards(app, { requireAuth, sheets, photos, folders, config, publicPrincipal }) {
  async function read(user) {
    let raw;
    try { raw = await sheets.sync({ force: user.role === 'TEACHER' }); }
    catch { throw accessError(503, 'Google Sheets tidak dapat dibaca.'); }
    if (raw.status?.lastError) throw accessError(503, 'Data Google Sheets belum dapat diverifikasi. Muat ulang setelah koneksi pulih.');
    const sheet = scopedIdCardProfiles(raw, user);
    const master = raw.sheets?.['Data Siswa Duper'];
    return { sheet, fetchedAt: raw.fetchedAt, students: cardStudents(sheet, config.studentSheet, master?.records),
      allStudents: cardStudents(master, config.studentSheet) };
  }
  function mode(req) {
    const value = req.query.qr ?? 'folder';
    if (!['folder', 'identifier'].includes(value)) throw accessError(400, 'Jenis QR tidak valid.');
    return value;
  }
  async function resolve(students, qrMode, allStudents) {
    if (qrMode === 'identifier') return { students };
    if (folders) return folders.resolve(students, allStudents);
    return { students: students.map(student => ({ ...student, qrValue: '', issues: [...student.issues, 'Folder induk siswa belum dikonfigurasi.'] })),
      folderWarning: 'Folder induk siswa belum dikonfigurasi di server.' };
  }
  const allowed = [requireAuth, requirePermission('id-card')];
  app.get('/api/id-card/students', ...allowed, async (req, res) => {
    const qrMode = mode(req);
    const data = await read(req.user);
    res.json({ ...await resolve(data.students, qrMode, data.allStudents), fetchedAt: data.fetchedAt,
      accessRevision: publicPrincipal(req.user).accessRevision });
  });
  app.get('/api/id-card/students/:id', ...allowed, async (req, res) => {
    const qrMode = mode(req);
    if (req.query.action === 'export' && !can(req.user, 'id-card', 'create') && !can(req.user, 'id-card', 'export')) {
      throw accessError(403, 'Anda tidak memiliki izin mengunduh ID Card.');
    }
    if (req.query.action && req.query.action !== 'export') throw accessError(400, 'Tindakan ID Card tidak valid.');
    const data = await read(req.user);
    const candidate = data.students.find(student => student.id === req.params.id);
    if (!candidate || candidate.id.startsWith('invalid-')) throw accessError(404, 'Siswa tidak tersedia.');
    const resolved = await resolve([candidate], qrMode, data.allStudents);
    res.json({ student: resolved.students.find(student => student.id === req.params.id) });
  });
  app.get('/api/id-card/students/:id/photo', ...allowed, async (req, res) => {
    const data = await read(req.user);
    const index = data.students.findIndex(student => student.id === req.params.id && !student.id.startsWith('invalid-'));
    if (index < 0) return res.sendStatus(404);
    if (!photos || !data.students[index].hasPhoto) return res.status(204).end();
    const source = await sheets.readProfilePhoto(data.sheet.records[index], data.sheet.headers.length).catch(() => '');
    const image = source && await photos.load(source);
    if (!image) return res.status(204).end();
    res.set('Cross-Origin-Resource-Policy', 'same-origin');
    res.type(image.type).send(image.bytes);
  });
}
