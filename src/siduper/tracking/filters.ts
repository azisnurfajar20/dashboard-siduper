import { choices } from '../data.ts';
import { issueLabels, noData, normalize, stageStates } from './model.ts';
import type { Stage, TrackedStudent } from './model.ts';

const value = (text: string) => text || noData;
export const filters = {
  student: { label: 'Status siswa', read: (row: TrackedStudent) => [value(row.studentStatus)] },
  graduation: { label: 'Kelulusan', read: (row: TrackedStudent) => [value(row.graduation)] },
  finance: { label: 'Keuangan', read: (row: TrackedStudent) => [value(row.finance)] },
  document: { label: 'Status dokumen', read: (row: TrackedStudent) => [row.documents.status] },
  ojt: { label: 'Status OJT', read: (row: TrackedStudent) => [value(row.ojtStatus)] },
  placement: { label: 'Status placement', read: (row: TrackedStudent) => [value(row.placementStatus)] },
  year: { label: 'Tahun / angkatan', read: (row: TrackedStudent) => [value(row.year)] },
  batch: { label: 'Batch', read: (row: TrackedStudent) => [value(row.batch)] },
  program: { label: 'Program pendidikan', read: (row: TrackedStudent) => [value(row.program)] },
  country: { label: 'Negara penempatan', read: (row: TrackedStudent) => [value(row.country)] },
  company: { label: 'Perusahaan', read: (row: TrackedStudent) => [value(row.company)] },
  position: { label: 'Posisi pekerjaan', read: (row: TrackedStudent) => [value(row.position)] },
  readinessOjt: { label: 'Kesiapan OJT', read: (row: TrackedStudent) => [row.readiness.ojt.label] },
  readinessPlacement: { label: 'Kesiapan placement', read: (row: TrackedStudent) => [row.readiness.placement.label] },
  issue: { label: 'Jenis tindak lanjut', read: (row: TrackedStudent) => row.attention.map(item => issueLabels[item.kind]) },
  priority: { label: 'Prioritas', read: (row: TrackedStudent) => row.attention.map(item => item.priority) },
} as const;
export type Filter = keyof typeof filters;
export const filterKeys = Object.keys(filters) as Filter[];

export function filterOptions(rows: TrackedStudent[], key: Filter) {
  return choices(rows.flatMap(filters[key].read));
}

export function isStage(value: string | null): value is Stage {
  return value === 'education' || value === 'documents' || value === 'ojt' || value === 'placement' || value === 'working';
}

export function selectedIssues(row: TrackedStudent, params: URLSearchParams) {
  const issue = normalize(params.get('issue') ?? '');
  const priority = normalize(params.get('priority') ?? '');
  return row.attention.filter(item =>
    (!issue || normalize(issueLabels[item.kind]) === issue) &&
    (!priority || normalize(item.priority) === priority)
  );
}

export function selectStudents(rows: TrackedStudent[], params: URLSearchParams, query = '') {
  const checks = filterKeys.filter(key => key !== 'issue' && key !== 'priority').flatMap(key => {
    const selected = params.get(key);
    return selected ? [{ read: filters[key].read, value: normalize(selected) }] : [];
  });
  const stage = params.get('stage');
  const phase = params.get('phase');
  const words = normalize(query).split(' ').filter(Boolean);
  const attention = params.get('attention') === '1';
  const limitIssues = params.has('issue') || params.has('priority');
  return rows.filter(row =>
    (!attention || row.attention.length > 0) &&
    (!limitIssues || selectedIssues(row, params).length > 0) &&
    words.every(word => row.searchText.includes(word)) &&
    checks.every(check => check.read(row).some(value => normalize(value) === check.value)) &&
    (!isStage(stage) || !phase || !Object.hasOwn(stageStates, phase) || row.journey[stage].state === phase)
  );
}

export function statusDistribution(rows: TrackedStudent[], key: Filter) {
  const groups = new Map<string, { label: string; count: number }>();
  for (const row of rows) {
    for (const value of new Set(filters[key].read(row))) {
      const id = normalize(value);
      const item = groups.get(id);
      if (item) item.count++;
      else groups.set(id, { label: value, count: 1 });
    }
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'id'));
}

export function journeyDistribution(rows: TrackedStudent[], stage: Stage) {
  const groups = new Map<string, { label: string; count: number; phase: string }>();
  for (const row of rows) {
    const phase = row.journey[stage].state;
    const item = groups.get(phase);
    if (item) item.count++;
    else groups.set(phase, { phase, label: stageStates[phase], count: 1 });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}
