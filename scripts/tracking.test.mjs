import assert from 'node:assert/strict';
import test from 'node:test';
import { tabs, checklist } from '../src/siduper/data.ts';
import { buildTracking, dateDay, issueLabels, noData } from '../src/siduper/tracking/model.ts';
import { selectStudents, statusDistribution, journeyDistribution } from '../src/siduper/tracking/filters.ts';
import { reportCsv } from '../src/siduper/tracking/reporting.ts';

const today = new Date('2026-12-09T04:00:00Z');
const profile = (No, name, other = {}) => ({ No, 'Nama Siswa': name, 'No. Induk': '-', Jurusan: 'Perhotelan', Tahun: '2026', 'Asal Sekolah': 'SMK Pesisir', ...other });
const source = (No, name, other = {}) => ({ No, 'Nama Siswa': name, ...other });
function fixture(profiles, input = {}) {
  const sheets = {};
  for (const [tab, records] of Object.entries({ [tabs.profiles]: profiles, ...input })) {
    sheets[tab] = { headers: [...new Set(records.flatMap(Object.keys))], records: records.map((row, i) => ({ rowNumber: i + 2, ...row })) };
  }
  return buildTracking({ sheets }, today);
}

test('duplicate names stay separate and do not link a record with a different name', () => {
  const people = [profile('1', 'Ayu Nusa'), profile('2', 'Ayu Nusa'), profile('3', 'Bela Laut')];
  const data = fixture(people, { [tabs.placement]: [
    source('1', 'Ayu Nusa', { 'Nama Company': 'Company One' }),
    source('2', '  AYU  NUSA  ', { 'Nama Company': 'Company Two' }),
    source('3', 'Different Student', { 'Nama Company': 'Hidden Company' }),
  ] });
  assert.equal(data.byId.get('no-1').company, 'Company One');
  assert.equal(data.byId.get('no-2').company, 'Company Two');
  assert.equal(data.byId.get('no-3').company, '');
  assert.equal(data.audit.find(a => a.tab === tabs.placement).nameMismatch, 1);
  assert.ok(data.byId.get('no-3').attention.some(issue => issue.kind === 'inconsistent'));
});

test('duplicate and orphan process keys are isolated without losing unrelated joins', () => {
  const people = [profile('1', 'Ayu'), profile('2', 'Bela')];
  const data = fixture(people, { [tabs.ojt]: [
    source('1', 'Ayu', { 'Proses On The Job Training': 'Selesai' }),
    source('1', 'Ayu', { 'Proses On The Job Training': 'Tertunda' }),
    source('2', 'Bela', { 'Proses On The Job Training': 'Dalam Proses' }),
    source('99', 'Citra'), source('-', 'Daya'),
  ] });
  assert.equal(data.byId.get('no-1').ojtStatus, '');
  assert.equal(data.byId.get('no-2').ojtStatus, 'Dalam Proses');
  assert.deepEqual(data.audit.find(a => a.tab === tabs.ojt), {
    tab: tabs.ojt, attached: 1, withoutKey: 1, withoutProfile: 1, ambiguous: 2, nameMismatch: 0,
  });
});

test('ambiguous profile identifiers cannot open a combined profile', () => {
  const data = fixture([profile('7', 'Ayu'), profile('7', 'Bela'), profile('-', 'Citra')], {
    [tabs.documents]: [source('7', 'Ayu', { Paspor: 'Ada' })],
  });
  assert.equal(data.byId.size, 0);
  assert.ok(data.students.every(student => !student.id && student.attention.some(issue => issue.kind === 'identity')));
  assert.ok(data.students.every(student => student.documents.status === noData));
});

test('registration No is independent and a shared official enrollment ID can join a timestamp', () => {
  const people = [profile('2', 'Ayu', { 'No. Induk': 'ID-002' })];
  const intake = source('2', 'Ayu', { Timestamp: '2026-11-30 08:00' });
  assert.equal(fixture(people, { [tabs.students]: [intake] }).students[0].linked[tabs.students], undefined);
  const linked = fixture(people, { [tabs.students]: [{ ...intake, No: '5', 'No. Induk': 'ID-002' }] });
  assert.equal(linked.students[0].linked[tabs.students].Timestamp, intake.Timestamp);
});

test('document progress excludes exemptions and stays unknown without mandatory flags', () => {
  const people = [profile('1', 'Ayu')];
  const sourceOnly = fixture(people, { [tabs.documents]: [source('1', 'Ayu', { Paspor: 'Ada', BST: 'Belum Ada' })] }).students[0];
  assert.equal(sourceOnly.documents.progress, undefined);
  assert.equal(sourceOnly.documents.status, noData);
  assert.equal(sourceOnly.documents.items[0].label, 'Ada');
  const requirements = Object.fromEntries(checklist.slice(2).map(item => [item, 'Tidak diperlukan']));
  const documented = fixture(people, { [tabs.documents]: [source('1', 'Ayu', {
    ...requirements, Paspor: 'Ada', BST: 'Belum Ada', 'Paspor Wajib': 'Ya', 'BST Wajib': 'Wajib',
    'Visa Tanggal Kedaluwarsa': '2026-11-30',
  })] }).students[0];
  assert.equal(documented.documents.required, 2);
  assert.equal(documented.documents.progress, 50);
  assert.equal(documented.documents.status, 'Belum lengkap');
  assert.ok(!documented.attention.some(issue => issue.kind === 'expiry'));
});

test('readiness follows explicit evidence rather than assumed finance prerequisites', () => {
  const people = [profile('1', 'Ayu', { 'Status Keuangan': 'Belum Lunas', 'Status Siswa': 'Belum Lulus' })];
  const data = fixture(people, { [tabs.placement]: [source('1', 'Ayu', {
    'Status Placement': 'Not Yet Working', 'Progress Interview': 'Diterima',
  })] });
  const student = data.students[0];
  assert.equal(student.journey.placement.state, 'inProgress');
  assert.equal(student.journey.working.state, 'pending');
  assert.equal(student.readiness.placement.label, 'Dalam proses');
  assert.equal(student.readiness.ojt.label, 'Belum diketahui');
  assert.ok(student.attention.some(issue => issue.kind === 'finance'));
});

test('expiry monitoring rejects ambiguous and invalid dates and prioritizes an overdue document', () => {
  assert.equal(dateDay('12/11/2026'), undefined);
  assert.equal(dateDay('2026-02-31'), undefined);
  assert.equal(dateDay('31/12/2026'), dateDay('12/31/2026'));
  const data = fixture([profile('1', 'Ayu')], { [tabs.documents]: [source('1', 'Ayu', {
    Paspor: 'Ada', 'Paspor Tanggal Kedaluwarsa': '2026-12-08',
    BST: 'Ada', 'BST Tanggal Kedaluwarsa': '2026-12-30',
  })] });
  assert.equal(data.students[0].attention[0].priority, 'Kedaluwarsa');
  assert.ok(data.students[0].attention.some(issue => issue.priority === 'Mendekati tenggat'));
});

test('drilldowns and search use identical categories and combine issues with their priority', () => {
  const data = fixture([
    profile('1', 'Ayu', { 'No. Induk': 'ID-001', 'Status Keuangan': 'Belum Lunas' }),
    profile('2', 'Bela', { 'Status Keuangan': 'Lunas' }),
  ], { [tabs.ojt]: [source('1', 'Ayu', { 'Proses On The Job Training': 'Selesai' })] });
  assert.equal(selectStudents(data.students, new URLSearchParams(), 'SMK Pesisir id-001')[0].name, 'Ayu');
  for (const item of statusDistribution(data.students, 'finance')) {
    assert.equal(selectStudents(data.students, new URLSearchParams({ finance: item.label })).length, item.count);
  }
  for (const item of journeyDistribution(data.students, 'ojt')) {
    assert.equal(selectStudents(data.students, new URLSearchParams({ stage: 'ojt', phase: item.phase })).length, item.count);
  }
  assert.deepEqual(selectStudents(data.students, new URLSearchParams({ issue: issueLabels.finance, priority: 'Verifikasi data' })), []);
});

test('CSV quotes values, prevents formula evaluation, and excludes private file links', () => {
  const data = fixture([profile('1', '=2+2', { 'Status Keuangan': 'Lunas' })]);
  const csv = reportCsv('finance', data.students);
  assert.ok(csv.startsWith('\ufeff'));
  assert.ok(csv.includes('"\'=2+2"'));
  assert.ok(csv.includes('"Lunas"'));
  assert.ok(!csv.includes('File Dokumen'));
  assert.ok(!csv.includes('Tanggal Lahir'));
});
