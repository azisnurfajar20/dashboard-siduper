import QRCode from 'qrcode';
import { calendarDate, englishDate, fitText, issueDate, parseLayout, referenceHeight, referenceWidth } from './layout.ts';
import type { CardLayout, CardSettings, CardStudent, ElementKey, LayoutElement, RenderedCard } from './types.ts';

const templateUrl = '/id-card/template.png';
let templatePromise: Promise<HTMLImageElement> | undefined;
function abort(signal?: AbortSignal) { signal?.throwIfAborted(); }

async function loadImage(url: string, signal?: AbortSignal): Promise<HTMLImageElement> {
  const deadline = AbortSignal.timeout(15_000);
  const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', signal: signal ? AbortSignal.any([signal, deadline]) : deadline });
  if (response.status === 401 || response.status === 403) {
    throw Object.assign(new Error('Sesi atau izin akses siswa telah berubah. Muat ulang halaman.'), { status: response.status });
  }
  if (!response.ok || !/^image\/(png|jpeg|webp|gif|avif)(;|$)/i.test(response.headers.get('content-type') ?? '')) {
    throw new Error(url === templateUrl ? 'Template belum dikonfigurasi. Letakkan template.png di public/id-card.' : 'Foto tidak dapat dimuat. Periksa izin akses foto siswa.');
  }
  const blob = await response.blob();
  if (blob.size > 20 * 1024 * 1024) throw new Error('Ukuran gambar melebihi batas 20 MB.');
  const blobUrl = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = blobUrl;
    await image.decode();
    abort(signal);
    return image;
  } catch (error) {
    abort(signal);
    throw new Error(url === templateUrl ? 'Template tidak dapat dibaca sebagai gambar.' : 'Foto siswa rusak atau formatnya tidak didukung.', { cause: error });
  } finally { URL.revokeObjectURL(blobUrl); }
}

export async function loadTemplate(signal?: AbortSignal): Promise<HTMLImageElement> {
  abort(signal);
  if (!templatePromise) templatePromise = loadImage(templateUrl).then(image => {
    if (image.naturalWidth <= image.naturalHeight) throw new Error('Template harus berorientasi landscape.');
    return image;
  }).catch(error => { templatePromise = undefined; throw error; });
  const image = await templatePromise;
  abort(signal);
  return image;
}

function validate(student: CardStudent, settings: CardSettings) {
  const missing = [...(student.issues ?? [])];
  if (!student.name.trim()) missing.push('Nama belum tersedia');
  if (!student.studentNumber.trim()) missing.push('Nomor induk belum tersedia');
  if (!student.displayStudentNumber?.trim()) missing.push('Nomor kartu belum lengkap: Tahun, Batch, dan No. Induk siswa wajib tersedia.');
  if (!calendarDate(student.dateOfBirth)) missing.push('Tanggal lahir belum valid');
  if (!student.department.trim()) missing.push('Program pendidikan belum tersedia');
  if (!student.hasPhoto || !student.photoUrl) missing.push('Foto belum tersedia');
  if (!student.qrValue.trim() || student.qrValue.length > 2048) missing.push('Identifier QR belum valid');
  if (missing.length) throw new Error([...new Set(missing)].join('; '));
  if (!/^\/api\/(?:students\/[^/?#]+\/photo|id-card\/students\/[^/?#]+\/photo)$/.test(student.photoUrl)) throw new Error('Sumber foto siswa tidak valid.');
  if (!calendarDate(settings.issuedAt) || !calendarDate(settings.expiresAt) || settings.expiresAt <= settings.issuedAt) throw new Error('Masa berlaku harus setelah tanggal penerbitan.');
  if (![300, 600].includes(settings.dpi) || !Number.isFinite(settings.widthMm) || settings.widthMm < 50 || settings.widthMm > 200) throw new Error('Ukuran cetak atau resolusi tidak valid.');
}

function textFont(element: LayoutElement, size: number) {
  return `${element.fontStyle} ${element.fontWeight} ${size}px "${element.fontFamily}"`;
}
function drawText(context: CanvasRenderingContext2D, text: string, element: LayoutElement, width: number, height: number) {
  const scale = width / referenceWidth;
  const areaWidth = element.width * width;
  const areaHeight = element.height * height;
  // Fit using reference-sized coordinates to keep preview and 300/600 DPI identical.
  const fitted = fitText(text, areaWidth / scale, areaHeight / scale, element.fontSize, element.lineHeight, (value, size) => {
    context.font = textFont(element, size * scale);
    return context.measureText(value).width / scale;
  });
  context.font = textFont(element, fitted.size * scale);
  context.fillStyle = element.color;
  context.textAlign = element.align;
  context.textBaseline = 'top';
  const x = element.x * width + (element.align === 'center' ? areaWidth / 2 : element.align === 'right' ? areaWidth : 0);
  fitted.lines.forEach((line, index) => context.fillText(line, x, element.y * height + index * fitted.size * scale * element.lineHeight));
}

function drawPhoto(context: CanvasRenderingContext2D, image: HTMLImageElement, element: LayoutElement, width: number, height: number) {
  const x = element.x * width, y = element.y * height, w = element.width * width, h = element.height * height;
  context.save();
  context.beginPath(); context.rect(x, y, w, h); context.clip();
  context.fillStyle = '#ffffff'; context.fillRect(x, y, w, h);
  const ratio = (element.fit === 'cover' ? Math.max : Math.min)(w / image.naturalWidth, h / image.naturalHeight);
  const iw = image.naturalWidth * ratio, ih = image.naturalHeight * ratio;
  context.drawImage(image, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  context.restore();
}

export function drawDirectorTitle(context: CanvasRenderingContext2D, width: number, height: number) {
  context.fillStyle = '#15105B';
  context.font = 'italic 20px Arial';
  context.textAlign = 'left';
  context.textBaseline = 'top';
  context.fillText('Director', Math.round(585 / referenceWidth * width), Math.round(421 / referenceHeight * height));
}

export async function renderCard(student: CardStudent, settings: CardSettings, inputLayout: CardLayout,
  options: { signal?: AbortSignal } = {}): Promise<RenderedCard> {
  const { signal } = options;
  abort(signal);
  validate(student, settings);
  const layout = parseLayout(inputLayout);
  const template = await loadTemplate(signal);
  const photo = await loadImage(student.photoUrl, signal);
  const fonts = new Set(Object.values(layout.elements).filter(element => element.visible).map(element => textFont(element, element.fontSize)));
  await Promise.all([...fonts].map(font => document.fonts.load(font)));
  await document.fonts.ready;
  abort(signal);
  const canvas = document.createElement('canvas');
  try {
  canvas.width = Math.round(settings.widthMm / 25.4 * settings.dpi);
  canvas.height = Math.round(canvas.width * template.naturalHeight / template.naturalWidth);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Browser tidak mendukung generator kartu.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(template, 0, 0, canvas.width, canvas.height);
  drawDirectorTitle(context, canvas.width, canvas.height);
  const data: Partial<Record<ElementKey, string>> = {
    name: student.name, studentNumber: student.displayStudentNumber, dateOfBirth: englishDate(student.dateOfBirth), department: student.department,
    issuedAt: issueDate(settings.issuedAt), expiresAt: 'Valid until ' + englishDate(settings.expiresAt),
  };
  for (const [key, element] of Object.entries(layout.elements) as [ElementKey, LayoutElement][]) {
    if (!element.visible) continue;
    if (key === 'photo') drawPhoto(context, photo, element, canvas.width, canvas.height);
    else if (key === 'qr') {
      const x = Math.round(element.x * canvas.width), y = Math.round(element.y * canvas.height);
      const w = Math.round(element.width * canvas.width), h = Math.round(element.height * canvas.height);
      const side = Math.min(w, h);
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, student.qrValue, { errorCorrectionLevel: 'M', margin: 4, width: side, color: { dark: '#000000ff', light: '#ffffffff' } });
      abort(signal);
      context.fillStyle = '#fff'; context.fillRect(x, y, w, h);
      context.imageSmoothingEnabled = false;
      context.drawImage(qrCanvas, x + Math.floor((w - side) / 2), y + Math.floor((h - side) / 2), side, side);
      context.imageSmoothingEnabled = true;
      qrCanvas.width = 0; qrCanvas.height = 0;
    } else if (data[key]) drawText(context, data[key]!, element, canvas.width, canvas.height);
  }
  abort(signal);
  return { canvas, widthMm: settings.widthMm, heightMm: settings.widthMm * template.naturalHeight / template.naturalWidth, dpi: settings.dpi };
  } catch (error) {
    canvas.width = 0; canvas.height = 0;
    throw error;
  }
}

export function releaseCard(card: RenderedCard) { card.canvas.width = 0; card.canvas.height = 0; }
