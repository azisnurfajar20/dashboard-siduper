import { field, normalize } from '../../siduper/tracking/model.ts';
import type { TrackedStudent } from '../../siduper/tracking/model.ts';

export const programs = [
  { id: 'service', label: 'Food & Beverage Service', color: '#1769AA', icon: 'mdi:silverware-fork-knife', aliases: ['food and beverage service', 'f and b service', 'fb service'] },
  { id: 'product', label: 'Food & Beverage Product', color: '#B42378', icon: 'mdi:chef-hat', aliases: ['food and beverage product', 'food and beverage production', 'f and b product', 'fb product'] },
  { id: 'housekeeping', label: 'Housekeeping', color: '#008B9A', icon: 'mdi:broom', aliases: ['housekeeping', 'house keeping'] },
  { id: 'barista', label: 'Barista', color: '#C75B12', icon: 'mdi:coffee', aliases: ['barista'] },
  { id: 'pastry', label: 'Pastry & Bakery', color: '#A96C00', icon: 'mdi:bakery', aliases: ['pastry and bakery', 'pastry bakery', 'pastry and bakery production'] },
] as const;

export type ProgramId = (typeof programs)[number]['id'];
export type DashboardStudent = TrackedStudent;
export type ProgramCounts = Record<ProgramId, number>;
export type YearCounts = Record<string, ProgramCounts>;

const programIdByName = new Map<string, ProgramId>();
function programText(value: string) {
  return normalize(value).replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}
for (const program of programs) {
  programIdByName.set(programText(program.label), program.id);
  for (const alias of program.aliases) programIdByName.set(programText(alias), program.id);
}

export function programId(value: string): ProgramId | undefined {
  return programIdByName.get(programText(value));
}

function areaKey(value: string) {
  let key = normalize(value).normalize('NFKD').replace(/\p{Diacritic}/gu, '')
    .replace(/[.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  key = key.replace(/^kab(?:upaten)?\s+/, 'kabupaten ')
    .replace(/^kota\s+administratif\s+/, 'kota administratif ')
    .replace(/^kota\s+/, 'kota ');
  if (['diy', 'di yogyakarta', 'daerah istimewa yogyakarta'].includes(key)) return 'daerah istimewa yogyakarta';
  return key;
}

function titleCaseArea(key: string) {
  return key.split(' ').map(word => word.toLocaleUpperCase('id') === 'DIY' ? 'DIY'
    : word.charAt(0).toLocaleUpperCase('id') + word.slice(1)).join(' ');
}

export function calculateDashboard(rows: DashboardStudent[]) {
  // buildTracking returns one row per source student profile. This guard keeps a repeated
  // profile representation from multiplying counts if the caller combines row sets.
  const seen = new Set<string>();
  const students = rows.filter(student => {
    const key = student.id ? `id:${student.id}` : `row:${student.profile.rowNumber}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const programCounts = Object.fromEntries(programs.map(program => [program.id, 0])) as ProgramCounts;
  const yearCounts: YearCounts = {};
  const areaGroups = new Map<string, { area: string; count: number }>();
  let unclassifiedPrograms = 0;
  let ojtPlaced = 0;
  let employed = 0;

  for (const student of students) {
    if (student.year) yearCounts[student.year] ??= Object.fromEntries(programs.map(program => [program.id, 0])) as ProgramCounts;
    const category = programId(student.program);
    if (category) {
      programCounts[category]++;
      if (student.year) yearCounts[student.year][category]++;
    } else {
      unclassifiedPrograms++;
    }

    // A non-empty OJT placement/location is the available evidence of an assigned placement.
    if (normalize(student.ojtLocation)) ojtPlaced++;
    // buildTracking derives this state only from the recorded Status Placement values
    // “On Working” or “Sudah bekerja”.
    if (student.journey.working.state === 'completed') employed++;

    const area = field(student.profile, 'Asal Daerah', 'Asal Kabupaten/Kota', 'Kabupaten/Kota', 'Kabupaten / Kota', 'Kota/Kabupaten');
    const key = area ? areaKey(area) : '__missing__';
    const group = areaGroups.get(key);
    if (group) group.count++;
    else areaGroups.set(key, { area: area ? titleCaseArea(key) : 'Belum diisi', count: 1 });
  }

  const years = Object.keys(yearCounts).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  const areas = [...areaGroups.values()].sort((a, b) => b.count - a.count || a.area.localeCompare(b.area, 'id'));
  const period = years.length === 0 ? 'Periode angkatan belum tercatat'
    : years.length === 1 ? `Angkatan ${years[0]}` : `Angkatan ${years[0]}–${years[years.length - 1]}`;

  return { students, total: students.length, programCounts, yearCounts, years, areas, period,
    unclassifiedPrograms, ojtPlaced, employed };
}

export function hasAnyHeader(headers: string[], names: string[]) {
  const keys = new Set(headers.map(header => normalize(header).replace(/[^\p{L}\p{N}]/gu, '')));
  return names.some(name => keys.has(normalize(name).replace(/[^\p{L}\p{N}]/gu, '')));
}

export function percentage(part: number, total: number) {
  return total ? `${(part * 100 / total).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%` : '—';
}
