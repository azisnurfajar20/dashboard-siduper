export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  username?: string;
  provider?: 'local' | 'supabase';
  schoolId?: string;
  schoolName?: string;
  department?: string;
  permissions?: Record<string, string[]>;
  accessRevision?: string;
}

export interface SheetRow {
  rowNumber: number;
  _linked?: boolean;
  [key: string]: string | number | boolean | undefined;
}

export interface Sheet {
  headers: string[];
  records: SheetRow[];
  relationField?: string;
}

export interface SheetData {
  sheets: Partial<Record<Tab, Sheet>>;
  spreadsheetTitle?: string;
  fetchedAt?: string;
  spreadsheetUrl?: string;
  status?: { connection: string; lastSuccessAt?: string; lastError?: string };
  viewer?: User;
  scopeRevision?: string;
}

export const tabs = {
  profiles: 'Data Siswa Duper',
  students: 'Data Siswa',
  placement: 'Data Proses Placement',
  ojt: 'Data Proses OJT',
  documents: 'Data Proses Dokumen',
} as const;

export type Tab = (typeof tabs)[keyof typeof tabs];
export const processTabs: Tab[] = [tabs.placement, tabs.ojt, tabs.documents];
export const tableColumns: Record<Tab, string[]> = {
  [tabs.profiles]: ['Nama Siswa', 'No. Induk', 'No', 'Asal Daerah', 'Asal Sekolah', 'Jurusan', 'Tahun', 'Batch', 'Status Siswa', 'Status Keuangan'],
  [tabs.students]: ['Nama Siswa', 'No. Induk', 'Jenis Kelamin', 'Jurusan', 'Tahun', 'Gelombang', 'Status'],
  [tabs.placement]: ['Nama Siswa', 'No', 'No. Induk', 'Progress Interview', 'Posisi', 'Periode', 'Status Placement', 'Nama Company', 'Negara', 'Location'],
  [tabs.ojt]: ['Nama Siswa', 'No', 'No. Induk', 'Progress Interview', 'Proses On The Job Training', 'Periode OJT', 'Placement On The Job Training', 'Negara', 'Tahun', 'Lokasi'],
  [tabs.documents]: ['Nama Siswa', 'No', 'No. Induk', 'Paspor', 'BST', 'SAT', 'Buku Pelaut', 'Crowd Management', 'Crisis Management', 'Visa', 'File Dokumen', 'Keterangan Dokument'],
};
export const checklist = ['Paspor', 'BST', 'SAT', 'Buku Pelaut', 'Crowd Management', 'Crisis Management', 'Visa'];
export const emptyData: SheetData = { sheets: {} };
const emptyRows: SheetRow[] = [];
export const rowsOf = (data: SheetData, tab: Tab) => data.sheets[tab]?.records ?? emptyRows;
export const cell = (row: SheetRow, key: string) => String(row[key] ?? '').trim();
export const choices = (items: string[]) => [...new Set(items.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));

export function groupBy(rows: SheetRow[], field: string) {
  const groups = new Map<string, SheetRow[]>();
  for (const row of rows) {
    const key = cell(row, field);
    if (!key) continue;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return groups;
}

const meaningfulKey = (value: string) => Boolean(value) && !['-', '—', 'N/A'].includes(value.toUpperCase());

export function relationshipField(data: SheetData, tab: Tab) {
  const sheet = data.sheets[tab];
  if (sheet?.relationField) return sheet.relationField;
  return sheet?.headers.includes('No. Induk') ? 'No. Induk' : 'No';
}

export function studentKeyField(data: SheetData) {
  const profiles = rowsOf(data, tabs.profiles);
  const headers = data.sheets[tabs.profiles]?.headers ?? [];
  const candidates = [...new Set([
    ...processTabs.map(tab => data.sheets[tab]?.relationField),
    'No. Induk', 'No',
  ].filter((field): field is string => Boolean(field)))];
  for (const field of candidates) {
    if (!headers.includes(field) || !profiles.length) continue;
    const keys = profiles.map(row => cell(row, field));
    if (keys.every(meaningfulKey) && new Set(keys).size === keys.length) return field;
  }
  return headers.includes('No') ? 'No' : 'No. Induk';
}

export function reportRows(data: SheetData) {
  const profiles = rowsOf(data, tabs.profiles);
  const recordsByTab = new Map(processTabs.map(tab => [tab, {
    field: relationshipField(data, tab),
    groups: groupBy(rowsOf(data, tab), relationshipField(data, tab)),
  }]));
  const keyField = studentKeyField(data);
  const keys = groupBy(profiles, keyField);
  return profiles.map(student => {
    const key = cell(student, keyField);
    const linked = meaningfulKey(key) && keys.get(key)?.length === 1;
    const matches = (tab: Tab) => {
      const relation = recordsByTab.get(tab);
      if (!linked || !relation || !meaningfulKey(cell(student, relation.field))) return [];
      return (relation.groups.get(cell(student, relation.field)) ?? []).filter(row => row._linked !== false);
    };
    const placement = matches(tabs.placement);
    const ojt = matches(tabs.ojt);
    const docs = matches(tabs.documents);
    return {
      student,
      keyField,
      linked,
      placement,
      ojt,
      docs,
      documentCount: checklist.filter(field => docs.some(row => cell(row, field))).length,
      documentStatus: choices(docs.map(row => cell(row, 'Keterangan Dokument'))),
    };
  });
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function api<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new ApiError(result?.error || 'Server SIDUPER tidak dapat memproses permintaan.', response.status);
  }
  return result as T;
}

export function documentLink(value: string) {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* A plain label can also be stored in the sheet. */ }
  return undefined;
}
