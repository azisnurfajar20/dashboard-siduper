import type { TrackedStudent } from './model.ts';
import { issueLabels, noData } from './model.ts';

const reports = {
  individual: 'Laporan individu',
  documents: 'Kelengkapan dokumen',
  finance: 'Status keuangan',
  ojt: 'Perkembangan OJT',
  placement: 'Perkembangan placement',
  readiness: 'Kesiapan siswa',
  attention: 'Tindak lanjut siswa',
} as const;
export { reports };
export type Report = keyof typeof reports;
export const reportKeys = Object.keys(reports) as Report[];

type ReportColumn = [label: string, value: (student: TrackedStudent) => string];
const baseColumns: ReportColumn[] = [
  ['No', s => s.no], ['No. Induk', s => s.enrollment], ['Nama Siswa', s => s.name],
  ['Tahun', s => s.year], ['Batch', s => s.batch], ['Program', s => s.program],
];
const reportColumns: Record<Exclude<Report, 'individual'>, ReportColumn[]> = {
  documents: [
    ['Status dokumen', s => s.documents.status], ['Persentase dokumen wajib', s => s.documents.progress === undefined ? noData : `${s.documents.progress}%`],
    ['Checklist', s => s.documents.items.map(item => `${item.name}: ${item.label}`).join('; ')],
  ],
  finance: [['Status keuangan', s => s.finance]],
  ojt: [['Status OJT', s => s.ojtStatus], ['Tempat OJT', s => s.ojtLocation]],
  placement: [
    ['Status placement', s => s.placementStatus], ['Progress interview', s => s.interview],
    ['Perusahaan', s => s.company], ['Negara', s => s.country], ['Posisi', s => s.position],
  ],
  readiness: [
    ['Kesiapan OJT', s => s.readiness.ojt.label], ['Alasan OJT', s => s.readiness.ojt.reason],
    ['Kesiapan placement', s => s.readiness.placement.label], ['Alasan placement', s => s.readiness.placement.reason],
  ],
  attention: [
    ['Prioritas', s => s.attention[0]?.priority ?? ''], ['Temuan', s => s.attention.map(issue => issueLabels[issue.kind]).join('; ')],
    ['Bukti', s => s.attention.map(issue => issue.evidence).join('; ')], ['Tindak lanjut', s => s.attention.map(issue => issue.next).join('; ')],
  ],
};

function csvCell(value: string) {
  const plain = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  // Excel interprets leading formula characters even in quoted CSV cells.
  const safe = /^[=+@\-＝＋＠－]/u.test(plain) ? "'" + plain : plain;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function reportCsv(type: Exclude<Report, 'individual'>, rows: TrackedStudent[]) {
  const columns = [...baseColumns, ...reportColumns[type]];
  const records = rows.map(row => columns.map(([, read]) => csvCell(read(row))).join(','));
  return '\ufeff' + [columns.map(([label]) => csvCell(label)).join(','), ...records].join('\r\n') + '\r\n';
}

export function downloadReport(type: Exclude<Report, 'individual'>, rows: TrackedStudent[]) {
  const blob = new Blob([reportCsv(type, rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `siduper-${type}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
