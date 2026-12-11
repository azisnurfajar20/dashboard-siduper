import { fileName } from './layout.ts';
import { releaseCard, renderCard } from './renderer.ts';
import type { BatchFailure, BatchProgress, CardLayout, CardSettings, CardStudent, RenderedCard } from './types.ts';

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  // Do not revoke before the browser has started consuming the download.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Canvas PNGs normally advertise 96 DPI. Set the actual print resolution. */
export function pngWithDpi(bytes: Uint8Array, dpi: 300 | 600): Uint8Array<ArrayBuffer> {
  if (![300, 600].includes(dpi) || bytes.length < 33 || bytes[0] !== 137 || String.fromCharCode(...bytes.subarray(1, 4)) !== 'PNG') throw new Error('PNG tidak valid.');
  const physical = new Uint8Array(21);
  const view = new DataView(physical.buffer);
  view.setUint32(0, 9);
  physical.set([112, 72, 89, 115], 4); // pHYs
  const pixelsPerMetre = Math.round(dpi / 0.0254);
  view.setUint32(8, pixelsPerMetre); view.setUint32(12, pixelsPerMetre); physical[16] = 1;
  view.setUint32(17, crc32(physical.subarray(4, 17)));
  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  let offset = 8, inserted = false;
  while (offset + 12 <= bytes.length) {
    const size = new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0);
    const end = offset + size + 12;
    if (end > bytes.length) throw new Error('Struktur PNG tidak valid.');
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (type === 'IDAT' && !inserted) { parts.push(physical); inserted = true; }
    if (type !== 'pHYs') parts.push(bytes.subarray(offset, end));
    offset = end;
  }
  if (!inserted || offset !== bytes.length) throw new Error('Data PNG tidak lengkap.');
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let position = 0;
  for (const part of parts) { result.set(part, position); position += part.length; }
  return result;
}

export async function pngBlob(card: RenderedCard): Promise<Blob> {
  const raw = await new Promise<Blob>((resolve, reject) => card.canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Gambar gagal diekspor.')), 'image/png'));
  const bytes = pngWithDpi(new Uint8Array(await raw.arrayBuffer()), card.dpi);
  return new Blob([bytes], { type: 'image/png' });
}
export async function downloadPng(card: RenderedCard, student: CardStudent) { downloadBlob(await pngBlob(card), fileName(student, 'png')); }

export async function createPdf(cards: RenderedCard[]): Promise<Blob> {
  if (!cards.length) throw new Error('Belum ada kartu untuk diunduh.');
  const { jsPDF } = await import('jspdf');
  const first = cards[0];
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [first.widthMm, first.heightMm], compress: true });
  cards.forEach((card, index) => {
    if (index) pdf.addPage([card.widthMm, card.heightMm], 'landscape');
    pdf.addImage(card.canvas, 'PNG', 0, 0, card.widthMm, card.heightMm, undefined, 'FAST');
  });
  return pdf.output('blob');
}
export async function downloadPdf(cards: RenderedCard[], filename = 'ID-CARDS.pdf') { downloadBlob(await createPdf(cards), filename); }
export async function downloadZip(cards: { card: RenderedCard; student: CardStudent }[], filename = 'ID-CARDS.zip') {
  if (!cards.length) throw new Error('Belum ada kartu untuk diunduh.');
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const { card, student } of cards) {
    let name = fileName(student, 'png');
    if (zip.file(name)) name = name.replace(/\.png$/, '-' + Object.keys(zip.files).length + '.png');
    zip.file(name, await (await pngBlob(card)).arrayBuffer());
  }
  downloadBlob(await zip.generateAsync({ type: 'blob', compression: 'STORE' }), filename);
}

export async function generateBatch(options: {
  students: CardStudent[];
  resolveStudent: (id: string, signal?: AbortSignal) => Promise<CardStudent>;
  settings: CardSettings;
  layout: CardLayout;
  format: 'zip' | 'pdf';
  onProgress?: (progress: BatchProgress) => void;
  signal?: AbortSignal;
}): Promise<{ blob: Blob | null; failures: BatchFailure[]; succeeded: number }> {
  const { students, resolveStudent, settings, layout, format, onProgress, signal } = options;
  const { default: JSZip } = await import('jszip');
  const { jsPDF } = await import('jspdf');
  const zip = format === 'zip' ? new JSZip() : undefined;
  let pdf: InstanceType<typeof jsPDF> | undefined;
  const failures: BatchFailure[] = [];
  let succeeded = 0;
  for (const [index, source] of students.entries()) {
    signal?.throwIfAborted();
    let card: RenderedCard | undefined;
    const previousPageCount = pdf?.getNumberOfPages() ?? 0;
    let addedPage = false;
    try {
      // Re-resolve each selected ID through the authenticated endpoint, never trust a submitted row.
      const student = await resolveStudent(source.id, signal);
      card = await renderCard(student, settings, layout, { signal });
      signal?.throwIfAborted();
      if (zip) {
        let name = fileName(student, 'png');
        if (zip.file(name)) name = name.replace(/\.png$/, '-' + index + '.png');
        zip.file(name, await (await pngBlob(card)).arrayBuffer());
      } else {
        if (!pdf) pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [card.widthMm, card.heightMm], compress: true });
        else pdf.addPage([card.widthMm, card.heightMm], 'landscape');
        addedPage = true;
        pdf.addImage(card.canvas, 'PNG', 0, 0, card.widthMm, card.heightMm, undefined, 'FAST');
      }
      succeeded++;
    } catch (error) {
      signal?.throwIfAborted();
      if (error && typeof error === 'object' && 'status' in error && (error.status === 401 || error.status === 403)) throw error;
      if (addedPage && pdf) {
        if (previousPageCount) pdf.deletePage(pdf.getNumberOfPages());
        else pdf = undefined;
      }
      failures.push({ id: source.id, name: source.name, reason: error instanceof Error ? error.message : 'Kartu gagal dibuat.' });
    } finally { if (card) releaseCard(card); }
    onProgress?.({ completed: index + 1, total: students.length, name: source.name, succeeded, failed: failures.length });
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  signal?.throwIfAborted();
  if (!succeeded) return { blob: null, failures, succeeded };
  const blob = zip ? await zip.generateAsync({ type: 'blob', compression: 'STORE' }) : pdf!.output('blob');
  signal?.throwIfAborted();
  return { blob, failures, succeeded };
}

/** Print the generated PDF itself so its card size and contents match the download. */
export function printPdf(blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const frame = document.createElement('iframe');
    frame.title = 'Cetak ID Card';
    Object.assign(frame.style, { position: 'fixed', width: '1px', height: '1px', bottom: '0', right: '0', border: '0' });
    let settled = false;
    const cleanup = () => { frame.remove(); URL.revokeObjectURL(url); };
    const timeout = setTimeout(() => { cleanup(); if (!settled) reject(new Error('Pratinjau cetak tidak dapat dibuka. Gunakan Download PDF.')); }, 120_000);
    frame.onload = () => {
      // Embedded PDF viewers need a brief moment after their frame loads.
      setTimeout(() => {
        try {
          if (!frame.contentWindow) throw new Error('Jendela cetak tidak tersedia.');
          frame.contentWindow.addEventListener('afterprint', () => { clearTimeout(timeout); cleanup(); }, { once: true });
          frame.contentWindow.focus(); frame.contentWindow.print(); settled = true; resolve();
        } catch { settled = true; clearTimeout(timeout); cleanup(); reject(new Error('Browser tidak mendukung cetak langsung. Gunakan Download PDF.')); }
      }, 500);
    };
    frame.onerror = () => { settled = true; clearTimeout(timeout); cleanup(); reject(new Error('Pratinjau cetak gagal dimuat.')); };
    frame.src = url;
    document.body.appendChild(frame);
  });
}
export async function printCards(cards: RenderedCard[]) { await printPdf(await createPdf(cards)); }
