import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDashboard, hasAnyHeader, percentage, programId } from '../src/pages/dashboard/dashboard-model.ts';
import { buildTracking } from '../src/siduper/tracking/model.ts';

const student = (rowNumber, overrides = {}) => ({
  id: `no-${rowNumber}`,
  profile: { rowNumber, 'Asal Daerah': 'Kab. Sleman' },
  program: 'Food & Beverage Service',
  year: '2024',
  batch: 'Gelombang 1',
  ojtLocation: 'Hotel Contoh',
  journey: { working: { state: 'completed' } },
  ...overrides,
});

test('maps program names and common spelling variants to the five dashboard categories', () => {
  assert.equal(programId('Food and Beverage Service'), 'service');
  assert.equal(programId('F&B Product'), 'product');
  assert.equal(programId('House Keeping'), 'housekeeping');
  assert.equal(programId('Barista'), 'barista');
  assert.equal(programId('Pastry and Bakery'), 'pastry');
  assert.equal(programId('Program yang tidak dikenal'), undefined);
});

test('counts profiles once and calculates category, year, OJT, employment, and area totals', () => {
  const rows = [
    student(2),
    student(2), // duplicated source profile representation
    student(3, { id: 'no-3', program: 'Housekeeping', year: '2025', ojtLocation: '', journey: { working: { state: 'pending' } }, profile: { rowNumber: 3, 'Asal Daerah': 'Kabupaten Sleman' } }),
    student(4, { id: 'no-4', program: 'Jurusan baru', year: '2024', ojtLocation: '', journey: { working: { state: 'pending' } }, profile: { rowNumber: 4, 'Asal Daerah': 'Kota Yogyakarta' } }),
  ];
  const summary = calculateDashboard(rows);
  assert.equal(summary.total, 3);
  assert.equal(summary.programCounts.service, 1);
  assert.equal(summary.programCounts.housekeeping, 1);
  assert.deepEqual(summary.years, ['2024', '2025']);
  assert.equal(summary.yearCounts['2024'].service, 1);
  assert.equal(summary.ojtPlaced, 1);
  assert.equal(summary.employed, 1);
  assert.equal(summary.unclassifiedPrograms, 1);
  assert.deepEqual(summary.areas, [
    { area: 'Kabupaten Sleman', count: 2 },
    { area: 'Kota Yogyakarta', count: 1 },
  ]);
  assert.equal(summary.period, 'Angkatan 2024–2025');
});

test('includes missing region in the distribution and handles empty percentage denominator', () => {
  const summary = calculateDashboard([student(2, { profile: { rowNumber: 2 } })]);
  assert.deepEqual(summary.areas, [{ area: 'Belum diisi', count: 1 }]);
  assert.equal(percentage(0, 0), '—');
  assert.equal(percentage(1, 4), '25%');
});

test('detects columns by normalized header names', () => {
  assert.equal(hasAnyHeader(['  Program Pendidikan ', 'Asal Daerah'], ['program-pendidikan']), true);
  assert.equal(hasAnyHeader(['Jurusan', 'Tahun'], ['Status Placement']), false);
});

test('uses the existing tracked-student status rules for OJT placement and work absorption', () => {
  const profileHeaders = ['No', 'No. Induk', 'Nama Siswa', 'Jurusan', 'Tahun', 'Asal Daerah'];
  const relationHeaders = ['No', 'No. Induk', 'Nama Siswa'];
  const data = { sheets: {
    'Data Siswa Duper': { headers: profileHeaders, records: [
      { rowNumber: 2, No: '1', 'No. Induk': 'A-1', 'Nama Siswa': 'Ayu', Jurusan: 'Barista', Tahun: '2025', 'Asal Daerah': 'Sleman' },
      { rowNumber: 3, No: '2', 'No. Induk': 'A-2', 'Nama Siswa': 'Bela', Jurusan: 'Housekeeping', Tahun: '2025', 'Asal Daerah': 'Bantul' },
    ] },
    'Data Siswa': { headers: relationHeaders, records: [] },
    'Data Proses Dokumen': { headers: relationHeaders, records: [] },
    'Data Proses OJT': { headers: [...relationHeaders, 'Proses On The Job Training', 'Placement On The Job Training'], records: [
      { rowNumber: 2, No: '1', 'No. Induk': 'A-1', 'Nama Siswa': 'Ayu', 'Proses On The Job Training': 'Selesai', 'Placement On The Job Training': 'Hotel A' },
      { rowNumber: 3, No: '2', 'No. Induk': 'A-2', 'Nama Siswa': 'Bela', 'Proses On The Job Training': 'Belum OJT', 'Placement On The Job Training': '' },
    ], relationField: 'No. Induk' },
    'Data Proses Placement': { headers: [...relationHeaders, 'Status Placement'], records: [
      { rowNumber: 2, No: '1', 'No. Induk': 'A-1', 'Nama Siswa': 'Ayu', 'Status Placement': 'On Working' },
      { rowNumber: 3, No: '2', 'No. Induk': 'A-2', 'Nama Siswa': 'Bela', 'Status Placement': 'Belum placement' },
    ], relationField: 'No. Induk' },
  } };
  const tracked = buildTracking(data).students;
  const summary = calculateDashboard(tracked);
  assert.equal(summary.total, 2);
  assert.equal(summary.ojtPlaced, 1);
  assert.equal(summary.employed, 1);
});
