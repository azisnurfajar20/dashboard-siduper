import { cell, checklist, rowsOf, tabs } from '../data.ts';
import type { SheetData, SheetRow, Tab } from '../data.ts';

export const noData = 'Belum ada data';
export const expiryWindow = 30;
export const stages = {
  education: 'Pendidikan',
  documents: 'Dokumen',
  ojt: 'OJT',
  placement: 'Placement',
  working: 'Bekerja',
} as const;
export type Stage = keyof typeof stages;
export const stageStates = {
  completed: 'Selesai', inProgress: 'Dalam proses', pending: 'Menunggu',
  blocked: 'Terkendala', notApplicable: 'Tidak diperlukan', unknown: 'Belum diketahui',
} as const;
export type StageState = keyof typeof stageStates;
type StageResult = { state: StageState; evidence: string };

export const issueLabels = {
  identity: 'Identitas siswa perlu verifikasi',
  inconsistent: 'Data antar tab perlu verifikasi',
  profile: 'Data siswa belum lengkap',
  education: 'Pendidikan perlu ditinjau',
  finance: 'Keuangan belum lunas',
  documents: 'Dokumen belum lengkap',
  expiry: 'Masa berlaku dokumen',
  ojtLocation: 'Tempat OJT belum tercatat',
  ojt: 'OJT belum selesai',
  placement: 'Penempatan belum tercatat',
  departure: 'Keberangkatan tertunda',
} as const;
export type IssueKind = keyof typeof issueLabels;
export const priorities = ['Kedaluwarsa', 'Verifikasi data', 'Mendekati tenggat', 'Tinjau status'] as const;
export type Priority = typeof priorities[number];

export interface Issue {
  kind: IssueKind;
  priority: Priority;
  evidence: string;
  next: string;
}

const missing = new Set(['', '-', '—', '–', 'n/a', 'na']);
export const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const normalizeName = (value: string) => normalize(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function present(value: string) {
  const trimmed = value.trim();
  return !trimmed || missing.has(normalize(trimmed)) ? '' : trimmed;
}
export function field(row: SheetRow | undefined, ...headers: string[]) {
  if (!row) return '';
  for (const header of headers) {
    const value = present(cell(row, header));
    if (value) return value;
  }
  return '';
}

const identifier = (row: SheetRow, key: string) => normalize(field(row, key));

function keyIndex(rows: SheetRow[], key: string) {
  const result = new Map<string, SheetRow[]>();
  for (const row of rows) {
    const id = identifier(row, key);
    if (!id) continue;
    const matches = result.get(id);
    if (matches) matches.push(row);
    else result.set(id, [row]);
  }
  return result;
}

export interface JoinAudit {
  tab: Tab;
  attached: number;
  withoutKey: number;
  withoutProfile: number;
  ambiguous: number;
  nameMismatch: number;
}

function joinProfiles(data: SheetData, tab: Tab, masterByKey: Map<string, Map<string, SheetRow[]>>) {
  const sheet = data.sheets[tab];
  const rows = rowsOf(data, tab);
  const audit: JoinAudit = { tab, attached: 0, withoutKey: 0, withoutProfile: 0, ambiguous: 0, nameMismatch: 0 };
  const linked = new Map<number, SheetRow>();
  const problems = new Map<number, string>();
  const shared = (fieldName: string) => sheet?.headers.includes(fieldName) && masterByKey.has(fieldName);
  // The intake tab has an independent No sequence. Only a shared enrollment ID can join it.
  const candidates = tab === tabs.students
    ? ['No. Induk']
    : [sheet?.relationField, 'No. Induk', 'No'];
  const link = candidates.find((candidate): candidate is string => Boolean(candidate && shared(candidate)));
  if (!link) {
    audit.withoutKey = rows.length;
    return { audit, linked, problems };
  }
  const masterIndex = masterByKey.get(link)!;
  const sourceIndex = keyIndex(rows, link);
  audit.withoutKey = rows.length - [...sourceIndex.values()].reduce((count, group) => count + group.length, 0);
  for (const [id, group] of sourceIndex) {
    const matches = masterIndex.get(id) ?? [];
    if (group.length > 1 || matches.length > 1) {
      audit.ambiguous += group.length;
      for (const master of matches) problems.set(master.rowNumber, `${link} ganda pada profil atau ${tab}.`);
      continue;
    }
    const master = matches[0];
    if (!master) {
      audit.withoutProfile++;
      continue;
    }
    const record = group[0];
    const name = normalizeName(field(master, 'Nama Siswa'));
    const sourceName = normalizeName(field(record, 'Nama Siswa'));
    // Names corroborate the identifier. They never select a profile.
    if ((name && sourceName && name !== sourceName) || (link === 'No' && (!name || !sourceName))) {
      audit.nameMismatch++;
      problems.set(master.rowNumber, `${link} cocok, nama tidak dapat dikonfirmasi pada ${tab}.`);
      continue;
    }
    linked.set(master.rowNumber, record);
    audit.attached++;
  }
  return { audit, linked, problems };
}

const docStates = {
  complete: 'Lengkap', incomplete: 'Belum lengkap', processing: 'Dalam proses',
  renewal: 'Perlu diperbarui', exempt: 'Tidak diperlukan', unknown: noData, other: 'Perlu verifikasi',
} as const;
type DocState = keyof typeof docStates;

function docState(value: string): DocState {
  switch (normalize(value)) {
    case 'ada': case 'lengkap': return 'complete';
    case 'belum ada': case 'belum lengkap': case 'tidak ada': return 'incomplete';
    case 'dalam proses': case 'proses': return 'processing';
    case 'perlu diperbarui': case 'kedaluwarsa': return 'renewal';
    case 'tidak diperlukan': case 'tidak wajib': return 'exempt';
    case '': return 'unknown';
    default: return 'other';
  }
}

/** A numeric date is used only when its order is unambiguous. */
export function dateDay(value: string) {
  const text = value.trim();
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|[ T])/.exec(text);
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:$|\s)/.exec(text);
  let year: number, month: number, day: number;
  if (iso) {
    [, year, month, day] = iso.map(Number);
  } else if (local) {
    const [, a, b, y] = local.map(Number);
    if (a <= 12 && b <= 12 && a !== b) return undefined;
    [year, month, day] = a <= 12 ? [y, a, b] : [y, b, a];
  } else return undefined;
  const millis = Date.UTC(year, month - 1, day);
  const date = new Date(millis);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return millis / 86400000;
}

function jakartaDay(now: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const read = (type: string) => Number(parts.find(part => part.type === type)?.value);
  return Date.UTC(read('year'), read('month') - 1, read('day')) / 86400000;
}

function requirement(value: string) {
  switch (normalize(value)) {
    case 'wajib': case 'ya': case 'true': case '1': return true;
    case 'tidak wajib': case 'tidak': case 'false': case '0': case 'tidak diperlukan': return false;
    default: return undefined;
  }
}

function documentTracking(record: SheetRow | undefined, today: number) {
  const items = checklist.map(name => {
    const value = field(record, name);
    const state = docState(value);
    const marked = requirement(field(record, `${name} Wajib`, `Wajib ${name}`));
    const conflict = state === 'exempt' && marked === true;
    const required = conflict ? undefined : state === 'exempt' ? false : marked;
    const expiry = field(record, `${name} Tanggal Kedaluwarsa`, `Tanggal Kedaluwarsa ${name}`, `${name} Kedaluwarsa`);
    const day = dateDay(expiry);
    const daysLeft = day === undefined ? undefined : day - today;
    return {
      name, value, state, label: ['ada', 'belum ada'].includes(normalize(value)) ? value : docStates[state],
      required, conflict, expiry, daysLeft,
      number: field(record, `${name} Nomor`, `Nomor ${name}`),
      issued: field(record, `${name} Tanggal Terbit`, `Tanggal Terbit ${name}`),
      note: field(record, `${name} Keterangan`, `Keterangan ${name}`),
    };
  });
  const required = items.filter(item => item.required);
  const requirementsKnown = items.every(item => item.required !== undefined);
  const completed = required.filter(item => item.state === 'complete' && (item.daysLeft === undefined || item.daysLeft >= 0)).length;
  const progress = requirementsKnown && required.length ? Math.round(completed * 100 / required.length) : undefined;
  const sourceStatus = field(record, 'Keterangan Dokument', 'Status Dokumen', 'Keterangan Dokumen');
  const state = docState(sourceStatus);
  const requiredIssue = required.some(item => ['incomplete', 'renewal'].includes(item.state) || (item.daysLeft !== undefined && item.daysLeft < 0));
  const contradiction = items.some(item => item.conflict) ||
    (state === 'complete' && requiredIssue) ||
    (state === 'incomplete' && progress === 100);
  const status = contradiction ? 'Perlu verifikasi'
    : sourceStatus ? docStates[state]
    : requirementsKnown && !required.length ? docStates.exempt
    : progress === 100 ? docStates.complete
    : requiredIssue ? docStates.incomplete : docStates.unknown;
  return {
    items, sourceStatus, status, progress, required: required.length, completed,
    requirementsKnown, contradiction, file: field(record, 'File Dokumen'),
  };
}

const graduationStates = new Set(['lulus', 'belum lulus', 'tidak lulus', 'sedang pendidikan', 'dalam proses']);
const result = (state: StageState, evidence: string): StageResult => ({ state, evidence });
const isExempt = (value: string) => ['tidak diperlukan', 'tidak berlaku'].includes(normalize(value));

function educationStage(value: string) {
  switch (normalize(value)) {
    case 'lulus': return result('completed', value);
    case 'tidak lulus': return result('blocked', value);
    case 'belum lulus': return result('pending', value);
    case 'sedang pendidikan': case 'dalam proses': return result('inProgress', value);
    default: return result(isExempt(value) ? 'notApplicable' : 'unknown', value || noData);
  }
}

function ojtStage(value: string) {
  switch (normalize(value)) {
    case 'selesai': return result('completed', value);
    case 'dalam proses': case 'berjalan': case 'sedang berjalan': return result('inProgress', value);
    case 'belum ojt': case 'belum mulai': case 'persiapan': return result('pending', value);
    case 'tertunda': return result('blocked', value);
    default: return result(isExempt(value) ? 'notApplicable' : 'unknown', value || noData);
  }
}

function placementStages(status: string, interview: string, departure: string) {
  const value = normalize(status);
  if (['on working', 'sudah bekerja'].includes(value)) {
    return { placement: result('completed', status), working: result('completed', status) };
  }
  if (isExempt(status)) return { placement: result('notApplicable', status), working: result('notApplicable', status) };
  const working = ['not yet working', 'belum bekerja', 'belum placement', 'menunggu keberangkatan'].includes(value)
    ? result('pending', status) : result('unknown', status || noData);
  if (value === 'tertunda' || normalize(departure) === 'tertunda') {
    return { placement: result('blocked', value === 'tertunda' ? status : `Keberangkatan: ${departure}`), working };
  }
  if (normalize(interview) === 'ditolak') return { placement: result('blocked', `Interview: ${interview}`), working };
  if (['dalam proses', 'proses interview', 'lolos seleksi', 'menunggu keberangkatan'].includes(value)) {
    return { placement: result('inProgress', status), working };
  }
  if (['dalam proses', 'diterima', 'dijadwalkan'].includes(normalize(interview))) {
    return { placement: result('inProgress', `Interview: ${interview}`), working };
  }
  if (['belum placement', 'persiapan'].includes(value) || normalize(interview) === 'belum dijadwalkan') {
    return { placement: result('pending', normalize(interview) === 'belum dijadwalkan' ? `Interview: ${interview}` : status), working };
  }
  return { placement: result('unknown', status || noData), working };
}

const readinessLabels = new Map([
    ['siap', 'Siap'], ['ready', 'Siap'], ['belum siap', 'Belum siap'], ['not ready', 'Belum siap'],
    ['dalam proses', 'Dalam proses'], ['in progress', 'Dalam proses'],
    ['perlu perhatian', 'Perlu perhatian'], ['need attention', 'Perlu perhatian'],
    ['tidak diperlukan', 'Tidak diperlukan'], ['not applicable', 'Tidak diperlukan'],
]);

function readiness(record: SheetRow | undefined, label: string, stage: StageResult) {
  const ready = field(record, `Kesiapan ${label}`, `Status Kesiapan ${label}`);
  const confirmed = readinessLabels.get(normalize(ready));
  if (confirmed) return { label: confirmed, reason: `Status kesiapan tercatat: ${ready}.` };
  switch (stage.state) {
    case 'completed': return { label: 'Tahap tercapai', reason: stage.evidence };
    case 'inProgress': return { label: 'Dalam proses', reason: stage.evidence };
    case 'blocked': return { label: 'Perlu perhatian', reason: stage.evidence };
    case 'notApplicable': return { label: 'Tidak diperlukan', reason: stage.evidence };
    default: return { label: 'Belum diketahui', reason: 'Kesiapan belum tercatat dan aturan syarat tahap ini belum dikonfirmasi.' };
  }
}

function studentTracking(
  profile: SheetRow, id: string, enrollmentProblem: string, linked: Partial<Record<Tab, SheetRow>>,
  relationProblems: string[], today: number,
) {
  const ojt = linked[tabs.ojt], placement = linked[tabs.placement], doc = linked[tabs.documents], intake = linked[tabs.students];
  const name = field(profile, 'Nama Siswa');
  const studentStatus = field(profile, 'Status Siswa');
  const graduation = field(profile, 'Status Kelulusan', 'Kelulusan') ||
    (graduationStates.has(normalize(studentStatus)) ? studentStatus : '');
  const finance = field(profile, 'Status Keuangan');
  const documents = documentTracking(doc, today);
  const ojtStatus = field(ojt, 'Proses On The Job Training', 'Status OJT');
  const ojtLocation = field(ojt, 'Placement On The Job Training', 'Tempat OJT', 'Lokasi');
  const placementStatus = field(placement, 'Status Placement');
  const interview = field(placement, 'Progress Interview', 'Hasil Interview');
  const departure = field(placement, 'Status Keberangkatan');
  const company = field(placement, 'Nama Company', 'Nama Perusahaan');
  const country = field(placement, 'Negara', 'Negara Penempatan');
  const position = field(placement, 'Posisi', 'Posisi Pekerjaan');
  const year = field(profile, 'Tahun', 'Angkatan');
  const batch = field(profile, 'Batch', 'Gelombang');
  const program = field(profile, 'Jurusan', 'Program Pendidikan');
  const school = field(profile, 'Asal Sekolah') || field(intake, 'Asal Sekolah');
  const handbook = { 'Lengkap': 'completed', 'Belum lengkap': 'pending', 'Dalam proses': 'inProgress',
    'Perlu diperbarui': 'blocked', 'Tidak diperlukan': 'notApplicable' } as const;
  const journey: Record<Stage, StageResult> = {
    education: educationStage(graduation),
    documents: result(handbook[documents.status as keyof typeof handbook] ?? 'unknown', documents.sourceStatus || documents.status),
    ojt: ojtStage(ojtStatus),
    ...placementStages(placementStatus, interview, departure),
  };

  const issues: Issue[] = [];
  const add = (kind: IssueKind, evidence: string, next: string, priority: Priority = 'Tinjau status') =>
    issues.push({ kind, evidence, next, priority });
  if (enrollmentProblem) add('identity', enrollmentProblem, 'Cocokkan nomor siswa dengan profil resmi.', 'Verifikasi data');
  for (const problem of relationProblems) add('inconsistent', problem, 'Verifikasi kunci dan nama pada Google Sheets.', 'Verifikasi data');
  if (documents.contradiction) add('inconsistent', 'Status dokumen dan keterangan checklist wajib berbeda.', 'Konfirmasi status dokumen pada tab Dokumen.', 'Verifikasi data');
  const missingProfile = [['Nama siswa', name], ['Asal sekolah', school], ['Jurusan', program], ['Tahun / angkatan', year]]
    .filter(([, value]) => !value).map(([label]) => label);
  if (missingProfile.length) add('profile', `Belum tercatat: ${missingProfile.join(', ')}.`, 'Lengkapi profil dari data administrasi.');
  if (['belum lulus', 'tidak lulus'].includes(normalize(graduation))) add('education', graduation, 'Konfirmasi perkembangan pendidikan dengan bagian akademik.');
  if (normalize(finance) === 'belum lunas') add('finance', finance, 'Konfirmasi saldo dan rencana pelunasan dengan bagian keuangan.');
  if (['Belum lengkap', 'Perlu diperbarui'].includes(documents.status)) add('documents', documents.status, 'Periksa checklist dan konfirmasi dokumen yang wajib dilengkapi.');
  for (const item of documents.items) {
    if (item.required === false) continue;
    if (item.expiry && item.daysLeft === undefined) {
      add('inconsistent', `Tanggal kedaluwarsa ${item.name} belum dapat dibaca: ${item.expiry}.`,
        'Konfirmasi tanggal dengan format tahun-bulan-hari.', 'Verifikasi data');
    }
    if (item.daysLeft === undefined || item.daysLeft > expiryWindow) continue;
    const overdue = item.daysLeft < 0;
    add('expiry', `${item.name} · tanggal kedaluwarsa ${item.expiry}.`, 'Konfirmasi masa berlaku dan kebutuhan pembaruan.',
      overdue ? 'Kedaluwarsa' : 'Mendekati tenggat');
  }
  if (!ojtLocation && journey.ojt.state !== 'notApplicable') add('ojtLocation', 'Tempat OJT belum dicatat.', 'Konfirmasi lokasi OJT atau kelengkapan data lokasi.');
  if (['inProgress', 'pending', 'blocked'].includes(journey.ojt.state)) add('ojt', ojtStatus, 'Tinjau progres dan jadwal OJT.');
  if (!company && ['not yet working', 'belum placement', 'belum bekerja'].includes(normalize(placementStatus))) {
    add('placement', `${placementStatus}. Perusahaan belum tercatat.`, 'Konfirmasi proses interview dan perusahaan tujuan.');
  }
  if (normalize(interview) === 'ditolak' && journey.placement.state === 'blocked') {
    add('placement', 'Interview ditolak.', 'Tinjau hasil interview dan opsi penempatan berikutnya.');
  }
  if (normalize(departure) === 'tertunda') add('departure', departure, 'Konfirmasi jadwal dan alasan penundaan keberangkatan.');

  const attention = issues.sort((a, b) => priorities.indexOf(a.priority) - priorities.indexOf(b.priority));
  const enrollment = field(profile, 'No. Induk');
  const no = field(profile, 'No');
  return {
    id, profile, linked, name, enrollment, no, school, year, batch, program, studentStatus, graduation, finance,
    documents, ojtStatus, ojtLocation, placementStatus, interview, departure, company, country, position, journey, attention,
    readiness: { ojt: readiness(ojt, 'OJT', journey.ojt), placement: readiness(placement, 'Placement', journey.placement) },
    searchText: normalize([name, no, enrollment, school, year, batch, program].filter(Boolean).join(' ')),
  };
}

export type TrackedStudent = ReturnType<typeof studentTracking>;

export function buildTracking(data: SheetData, now = new Date()) {
  const master = rowsOf(data, tabs.profiles);
  const headers = data.sheets[tabs.profiles]?.headers ?? [];
  const numbers = keyIndex(master, 'No'), enrollment = keyIndex(master, 'No. Induk');
  const indexes = new Map<string, Map<string, SheetRow[]>>();
  if (headers.includes('No')) indexes.set('No', numbers);
  if (headers.includes('No. Induk')) indexes.set('No. Induk', enrollment);
  const relations = [tabs.students, tabs.documents, tabs.ojt, tabs.placement].map(tab => joinProfiles(data, tab, indexes));
  const today = jakartaDay(now);
  const students = master.map(profile => {
    const no = identifier(profile, 'No'), reg = identifier(profile, 'No. Induk');
    const uniqueNo = no && numbers.get(no)?.length === 1;
    const uniqueEnrollment = reg && enrollment.get(reg)?.length === 1;
    const id = uniqueNo ? `no-${no}` : uniqueEnrollment ? `induk-${reg}` : '';
    const problem = !id ? 'Profil tidak memiliki kunci unik untuk membuka detail.'
      : no && !uniqueNo ? 'No ganda. Detail memakai No. Induk yang unik.'
      : reg && !uniqueEnrollment ? 'No. Induk ganda.' : !reg ? 'No. Induk belum tercatat.' : '';
    const linked: Partial<Record<Tab, SheetRow>> = {};
    const problems: string[] = [];
    for (const { audit, linked: matches, problems: byProfile } of relations) {
      const match = matches.get(profile.rowNumber);
      const issue = byProfile.get(profile.rowNumber);
      if (match) linked[audit.tab] = match;
      if (issue) problems.push(issue);
    }
    return studentTracking(profile, id, problem, linked, problems, today);
  });
  const byId = new Map(students.filter(student => student.id).map(student => [student.id, student]));
  const bySourceRow = new Map<string, TrackedStudent>();
  for (const student of students) {
    bySourceRow.set(`${tabs.profiles}:${student.profile.rowNumber}`, student);
    for (const [tab, row] of Object.entries(student.linked)) bySourceRow.set(`${tab}:${row.rowNumber}`, student);
  }
  return { students, byId, bySourceRow, audit: relations.map(relation => relation.audit) };
}
