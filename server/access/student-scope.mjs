import { can, norm, tabModules } from './permissions.mjs';

const masterTab = 'Data Siswa Duper';
const intakeTab = 'Data Siswa';
const minimal = ['No', 'Nama Siswa', 'Asal Sekolah', 'Jurusan', 'Tahun', 'Batch', 'Status Siswa'];
const schoolFields = ['SCHOOL_ID', 'School ID', 'ID Sekolah'];
const checklist = ['Paspor', 'BST', 'SAT', 'Buku Pelaut', 'Crowd Management', 'Crisis Management', 'Visa'];
const teacherFields = {
  'Data Proses Dokumen': ['No', 'Nama Siswa', ...checklist, 'Keterangan Dokument'],
  'Data Proses OJT': ['No', 'Nama Siswa', 'Progress Interview', 'Proses On The Job Training', 'Periode OJT', 'Placement On The Job Training', 'Negara', 'Tahun', 'Lokasi'],
  'Data Proses Placement': ['No', 'Nama Siswa', 'Progress Interview', 'Posisi', 'Periode', 'Status Placement', 'Nama Company', 'Negara', 'Location'],
};
const allowedStates = new Set([
  'lulus', 'belum lulus', 'tidak lulus', 'aktif', 'tidak aktif',
  'ada', 'belum ada', 'lengkap', 'belum lengkap', 'dalam proses', 'selesai',
  'tidak diperlukan', 'tidak wajib', 'perlu diperbarui', 'belum dijadwalkan', 'dijadwalkan',
  'diterima', 'ditolak', 'tertunda', 'on working', 'not yet working', 'persiapan', 'berjalan', 'sedang berjalan',
]);
const missing = new Set(['', '-', '—', 'n/a']);
const key = value => missing.has(norm(value)) ? '' : norm(value);
const name = value => norm(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const stateField = header => checklist.includes(header) || /^(status |progress |proses on the job training$|keterangan dokument$)/i.test(header);

function byKey(rows, field) {
  const map = new Map();
  for (const row of rows) {
    const value = key(row[field]);
    if (!value) continue;
    const matches = map.get(value) ?? [];
    matches.push(row);
    map.set(value, matches);
  }
  return map;
}

function validForSchool(row, user) {
  const id = schoolFields.map(field => key(row[field])).filter(Boolean);
  const explicit = new Set(id);
  const school = key(row['Asal Sekolah']);
  if (!user.schoolId || !user.schoolName || explicit.size > 1) return false;
  if (id.length) return id[0] === key(user.schoolId) && (!school || school === key(user.schoolName));
  return school === key(user.schoolName);
}

function project(sheet, rows, fields, teacher, relationField) {
  const headers = fields ? sheet.headers.filter(header => fields.includes(header)) : [...sheet.headers];
  const records = rows.map((row, i) => ({
    rowNumber: teacher ? i + 2 : row.rowNumber,
    ...Object.fromEntries(headers.map(header => [
      header, teacher && stateField(header) && !allowedStates.has(norm(row[header])) ? '' : row[header] ?? '',
    ])),
    ...(relationField && { _linked: row._linked !== false }),
  }));
  return { headers, records, ...(relationField && { relationField }) };
}

export function scopedStudentData(raw, user) {
  const teacher = user.role === 'TEACHER';
  const sheets = Object.create(null);
  const source = raw.sheets ?? {};
  const master = source[masterTab];
  const all = master?.records ?? [];
  const hasViews = ['tracking', 'students', 'documents', 'ojt', 'placement'].some(module => can(user, module));
  const showFull = !teacher && can(user, 'students');
  const globalNo = byKey(all, 'No');
  const allowed = teacher ? all.filter(row => validForSchool(row, user) && globalNo.get(key(row.No))?.length === 1) : all;
  if (master && hasViews) sheets[masterTab] = project(master, allowed, showFull ? undefined : minimal, teacher);
  if (!teacher && source[intakeTab] && can(user, 'students')) sheets[intakeTab] = project(source[intakeTab], source[intakeTab].records, undefined, false);
  for (const [tab, fields] of Object.entries(teacherFields)) {
    const sheet = source[tab];
    if (!sheet || !can(user, tabModules[tab])) continue;
    if (!teacher) {
      // A department with an Induk-linked process needs the same opaque join key on its master rows.
      if (sheet.relationField === 'No. Induk' && master && !showFull && sheets[masterTab]) {
        sheets[masterTab] = project(master, allowed, [...minimal, 'No. Induk'], false);
      }
      sheets[tab] = project(sheet, sheet.records, undefined, false, sheet.relationField);
      continue;
    }
    const link = sheet.relationField;
    if (!['No', 'No. Induk'].includes(link) || !sheet.headers.includes(link)) continue;
    const masterIndex = byKey(all, link), sourceIndex = byKey(sheet.records, link);
    const schoolProfiles = new Set(allowed);
    const rows = sheet.records.flatMap(row => {
      const id = key(row[link]), candidates = masterIndex.get(id);
      const student = candidates?.[0];
      const masterName = name(student?.['Nama Siswa']);
      if (!id || candidates?.length !== 1 || sourceIndex.get(id)?.length !== 1 || !schoolProfiles.has(student) ||
          row._linked === false || !masterName || masterName !== name(row['Nama Siswa'])) return [];
      return [{ ...row, No: student.No }];
    });
    sheets[tab] = project(sheet, rows, fields, true, 'No');
  }
  return {
    sheets, fetchedAt: raw.fetchedAt,
    status: raw.status ? { connection: raw.status.connection, lastSuccessAt: raw.status.lastSuccessAt, lastError: raw.status.lastError } : undefined,
    ...(!teacher && can(user, 'settings') && { spreadsheetTitle: raw.spreadsheetTitle, spreadsheetUrl: raw.spreadsheetUrl }),
  };
}

export function studentSnapshot(data, id) {
  const rows = data.sheets?.[masterTab]?.records ?? [];
  const match = /^(no|induk)-(.{1,160})$/u.exec(id);
  if (!match || !key(match[2])) return null;
  const index = byKey(rows, match[1] === 'no' ? 'No' : 'No. Induk');
  const candidates = index.get(key(match[2]));
  if (candidates?.length !== 1) return null;
  const student = candidates[0];
  const sheets = Object.create(null);
  for (const [tab, sheet] of Object.entries(data.sheets)) {
    if (tab === masterTab) {
      sheets[tab] = { ...sheet, records: [student] };
      continue;
    }
    const field = tab === intakeTab ? 'No. Induk' : sheet.relationField;
    const studentKey = field && key(student[field]);
    const corroborated = studentKey && byKey(rows, field).get(studentKey)?.length === 1;
    const related = corroborated ? sheet.records.filter(row => key(row[field]) === studentKey &&
      name(student['Nama Siswa']) && name(student['Nama Siswa']) === name(row['Nama Siswa']) && row._linked !== false) : [];
    sheets[tab] = { ...sheet, records: related };
  }
  return { ...data, sheets };
}

export function schoolCounts(raw, schools) {
  const rows = raw.sheets?.[masterTab]?.records ?? [];
  return schools.map(school => ({
    ...school,
    studentCount: school.mapping === 'valid' ? rows.filter(row => validForSchool(row, { schoolId: school.id, schoolName: school.name })).length : null,
  }));
}

// Private server projection for the ID Card endpoint. Keep actual row numbers solely for the
// existing photo identity check; only cardStudents' explicit fields reach the browser.
export function scopedIdCardProfiles(raw, user) {
  const sheet = raw.sheets?.[masterTab] ?? { headers: [], records: [] };
  if (!can(user, 'id-card')) return { headers: sheet.headers, records: [] };
  if (user.role !== 'TEACHER') return sheet;
  const index = byKey(sheet.records, 'No');
  return { ...sheet, records: sheet.records.filter(row => validForSchool(row, user) && index.get(key(row.No))?.length === 1) };
}
