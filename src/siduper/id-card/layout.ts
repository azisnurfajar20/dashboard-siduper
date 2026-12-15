import type { CardLayout, ElementKey, LayoutElement } from './types.ts';

export const referenceWidth = 1004;
export const referenceHeight = 638;
export const elementLabels: Record<ElementKey, string> = {
  photo: 'Foto', name: 'Nama lengkap', studentNumber: 'Student Number', dateOfBirth: 'Tanggal lahir',
  department: 'Program pendidikan', qr: 'QR Code', issuedAt: 'Tanggal penerbitan', expiresAt: 'Masa berlaku',
};
export const elementKeys = Object.keys(elementLabels) as ElementKey[];
const element = (x: number, y: number, width: number, height: number, extra: Partial<LayoutElement> = {}): LayoutElement => ({
  x: x / referenceWidth, y: y / referenceHeight, width: width / referenceWidth, height: height / referenceHeight,
  fontSize: 25, fontFamily: 'Arial', fontWeight: 400, color: '#15105B', align: 'left', lineHeight: 1.1,
  fit: 'contain', visible: true, fontStyle: 'normal', ...extra,
});
export const defaultLayout: CardLayout = {
  version: 1,
  elements: {
    photo: element(78, 189, 192, 280),
    name: element(360, 168, 600, 65, { fontSize: 42, fontWeight: 700, color: '#2D1DB9' }),
    studentNumber: element(637, 242, 320, 32),
    dateOfBirth: element(637, 280, 320, 32),
    department: element(637, 318, 320, 45),
    qr: element(377, 389, 133, 133),
    issuedAt: element(565, 391, 390, 43, { fontSize: 20, fontStyle: 'italic' }),
    expiresAt: element(64, 492, 267, 27, { fontSize: 16, fontWeight: 700 }),
  },
};
export const cloneLayout = (layout: CardLayout = defaultLayout): CardLayout => structuredClone(layout);

export function parseLayout(input: unknown): CardLayout {
  const value = typeof input === 'string' ? JSON.parse(input) : input;
  if (!value || typeof value !== 'object' || value.version !== 1 || !value.elements || typeof value.elements !== 'object') {
    throw new Error('Konfigurasi template tidak valid atau versinya tidak didukung.');
  }
  const parsed = cloneLayout();
  for (const key of elementKeys) {
    const candidate = value.elements[key];
    if (!candidate || typeof candidate !== 'object') throw new Error('Elemen template tidak lengkap: ' + elementLabels[key]);
    const finite = (name: string, min: number, max: number) => typeof candidate[name] === 'number' && Number.isFinite(candidate[name]) && candidate[name] >= min && candidate[name] <= max;
    if (!finite('x', 0, 1) || !finite('y', 0, 1) || !finite('width', 0.005, 1) || !finite('height', 0.005, 1) ||
        candidate.x + candidate.width > 1.000001 || candidate.y + candidate.height > 1.000001 ||
        !finite('fontSize', 6, 120) || !finite('lineHeight', 0.8, 2.5) ||
        !['Arial', 'DM Sans', 'Poppins'].includes(candidate.fontFamily) || ![400, 600, 700].includes(candidate.fontWeight) ||
        !/^#[0-9a-f]{6}$/i.test(candidate.color) || !['left', 'center', 'right'].includes(candidate.align) ||
        !['contain', 'cover'].includes(candidate.fit) || typeof candidate.visible !== 'boolean' ||
        (candidate.fontStyle !== undefined && !['normal', 'italic'].includes(candidate.fontStyle))) {
      throw new Error('Pengaturan elemen tidak valid: ' + elementLabels[key]);
    }
    // Copy known fields only; imported JSON cannot add URLs, code, or prototype fields.
    const target = parsed.elements[key];
    for (const field of Object.keys(target) as (keyof LayoutElement)[]) {
      if (candidate[field] !== undefined) Object.assign(target, { [field]: candidate[field] });
    }
  }
  return parsed;
}

export function calendarDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}
export function englishDate(value: string): string {
  const date = calendarDate(value);
  if (!date) throw new Error('Tanggal tidak valid.');
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(date);
}
export function issueDate(value: string): string {
  const date = calendarDate(value);
  if (!date) throw new Error('Tanggal penerbitan tidak valid.');
  const day = date.getUTCDate();
  const ordinal = day % 100 >= 11 && day % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th';
  return 'Yogyakarta ' + englishDate(value).replace(String(day) + ',', day + ordinal + ',');
}
export function addYear(value: string): string {
  const date = calendarDate(value);
  if (!date) return '';
  const targetYear = date.getUTCFullYear() + 1;
  const month = date.getUTCMonth();
  const day = Math.min(date.getUTCDate(), new Date(Date.UTC(targetYear, month + 1, 0)).getUTCDate());
  return new Date(Date.UTC(targetYear, month, day)).toISOString().slice(0, 10);
}
export function fileName(student: { name: string; studentNumber: string; displayStudentNumber?: string }, extension: 'png' | 'pdf'): string {
  const safe = (value: string) => value.normalize('NFKC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').trim().replace(/[\s.]+/g, '-').slice(0, 100);
  return 'ID-CARD-' + safe(student.name) + '-' + safe(student.displayStudentNumber || student.studentNumber) + '.' + extension;
}

/** Find a font size that fits every word, without ellipses or hidden text. */
export function fitText(text: string, width: number, height: number, fontSize: number, lineHeight: number,
  measure: (text: string, fontSize: number) => number): { size: number; lines: string[] } {
  const words = text.trim().split(/\s+/);
  for (let size = fontSize; size >= 6; size -= 0.5) {
    const lines: string[] = [];
    let line = '';
    let overflow = false;
    for (const word of words) {
      if (measure(word, size) > width) { overflow = true; break; }
      const next = line ? line + ' ' + word : word;
      if (measure(next, size) <= width) line = next;
      else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
    if (!overflow && lines.length * size * lineHeight <= height) return { size, lines };
  }
  throw new Error('Teks terlalu panjang untuk area template. Perbesar area atau sesuaikan ukuran font.');
}
