import test from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import { addYear, calendarDate, cloneLayout, defaultLayout, englishDate, fileName, fitText, issueDate, parseLayout } from '../src/siduper/id-card/layout.ts';
import { createPdf, generateBatch, pngWithDpi } from '../src/siduper/id-card/exports.ts';
import { drawDirectorTitle, renderCard } from '../src/siduper/id-card/renderer.ts';

test('English calendar dates and ordinals are stable across time zones and leap years', () => {
  assert.equal(englishDate('2007-04-08'), 'April 8, 2007');
  assert.equal(issueDate('2026-05-18'), 'Yogyakarta May 18th, 2026');
  assert.equal(issueDate('2026-05-21'), 'Yogyakarta May 21st, 2026');
  assert.equal(issueDate('2026-05-12'), 'Yogyakarta May 12th, 2026');
  assert.equal(addYear('2024-02-29'), '2025-02-28');
  assert.equal(calendarDate('2025-02-29'), null);
  assert.equal(calendarDate('2026-13-01'), null);
});

test('layout round-trip has normalized positions and rejects executable/unbounded settings', () => {
  assert.deepEqual(parseLayout(JSON.stringify(defaultLayout)), defaultLayout);
  const copy = cloneLayout();
  copy.elements.name.x = 0.9;
  assert.throws(() => parseLayout(copy), /tidak valid/);
  const color = cloneLayout(); color.elements.name.color = 'url(https://example.com)';
  assert.throws(() => parseLayout(color), /tidak valid/);
  const imported = JSON.parse(JSON.stringify(defaultLayout));
  imported.elements.name.externalUrl = 'https://example.com';
  assert.equal(Object.hasOwn(parseLayout(imported).elements.name, 'externalUrl'), false);
  assert.notEqual(cloneLayout().elements.name, defaultLayout.elements.name);
});

test('long names/programs scale or wrap with every word preserved', () => {
  const original = 'A Very Long Full Student Name That Must Remain Complete';
  const fitted = fitText(original, 300, 60, 42, 1.1, (text, size) => text.length * size * 0.55);
  assert.equal(fitted.lines.join(' '), original);
  assert.ok(fitted.size < 42);
  assert.ok(fitted.lines.length * fitted.size * 1.1 <= 60);
  for (const line of fitted.lines) assert.ok(line.length * fitted.size * 0.55 <= 300);
  assert.throws(() => fitText('X'.repeat(1000), 50, 10, 20, 1.1, (text, size) => text.length * size), /terlalu panjang/);
});

const onePixel = await QRCode.toBuffer('renderer-test', { width: 40 });
test('PNG resolution metadata matches 300/600 DPI and does not accumulate chunks', () => {
  const first = pngWithDpi(onePixel, 300);
  const second = pngWithDpi(first, 600);
  for (const [bytes, expected] of [[first, 11811], [second, 23622]]) {
    let offset = 8, count = 0;
    while (offset + 12 <= bytes.length) {
      const view = new DataView(bytes.buffer, bytes.byteOffset + offset);
      const size = view.getUint32(0);
      const type = Buffer.from(bytes.subarray(offset + 4, offset + 8)).toString();
      if (type === 'pHYs') { count++; assert.equal(view.getUint32(8), expected); assert.equal(view.getUint32(12), expected); assert.equal(bytes[offset + 16], 1); }
      offset += size + 12;
    }
    assert.equal(count, 1);
  }
  assert.equal(first.length, onePixel.length + 21);
  assert.equal(second.length, first.length);
});

test('filenames preserve student identity and remove path characters', () => {
  assert.equal(fileName({ name: 'Ayu / Natalia', studentNumber: '0012' }, 'png'), 'ID-CARD-Ayu-Natalia-0012.png');
  assert.equal(fileName({ name: 'Ayu Natalia', studentNumber: '3181', displayStudentNumber: '26-MGK-L-3181' }, 'png'), 'ID-CARD-Ayu-Natalia-26-MGK-L-3181.png');
  assert.ok(!fileName({ name: '../<Ayu>', studentNumber: '12:34' }, 'pdf').includes('/'));
});

test('Director title is placed above the signature using the reference card coordinates', () => {
  const calls = [];
  const context = { fillText: (...args) => calls.push(args) };
  drawDirectorTitle(context, 2008, 1276);
  assert.equal(context.fillStyle, '#15105B');
  assert.equal(context.font, 'italic 20px Arial');
  assert.deepEqual(calls, [['Director', 1170, 842]]);
});

test('render rejects missing required data and unsafe photos before browser/network access', async () => {
  const student = { id: '12', name: 'Ayu', studentNumber: '0012', displayStudentNumber: '26-MGK-L-0012', dateOfBirth: '2007-04-08', department: 'Hospitality', year: '2026', hasPhoto: true, photoUrl: '/api/students/12/photo', qrValue: 'student-12', issues: [] };
  const settings = { issuedAt: '2026-12-11', expiresAt: '2027-12-11', dpi: 300, widthMm: 85.6 };
  await assert.rejects(renderCard({ ...student, hasPhoto: false }, settings, defaultLayout), /Foto belum tersedia/);
  await assert.rejects(renderCard({ ...student, photoUrl: 'https://example.com/photo.png' }, settings, defaultLayout), /Sumber foto/);
  await assert.rejects(renderCard(student, { ...settings, expiresAt: '2025-01-01' }, defaultLayout), /Masa berlaku/);
  await assert.rejects(renderCard(student, settings, defaultLayout, { signal: AbortSignal.abort() }), { name: 'AbortError' });
});

test('PDF contains exactly one physical card page per student with original template ratio', async () => {
  // Small valid canvas stand-in tests the PDF export contract without a browser.
  const canvas = { nodeName: 'CANVAS', nodeType: 1, width: 1, height: 1, toDataURL: () => 'data:image/png;base64,' + onePixel.toString('base64') };
  const card = { canvas, widthMm: 85.6, heightMm: 85.6 * 638 / 1004, dpi: 300 };
  const blob = await createPdf([card, card]);
  const text = await blob.text();
  assert.equal((text.match(/\/Type \/Page\b/g) ?? []).length, 2);
  const mediaBox = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(text);
  assert.ok(mediaBox);
  assert.ok(Math.abs(Number(mediaBox[1]) / (72 / 25.4) - card.widthMm) < 0.01);
  assert.ok(Math.abs(Number(mediaBox[2]) / (72 / 25.4) - card.heightMm) < 0.01);
});

test('batch stops immediately on expired/revoked access and returns no partial export', async () => {
  let attempts = 0;
  await assert.rejects(generateBatch({
    students: [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }],
    resolveStudent: async () => { attempts++; throw Object.assign(new Error('Access revoked'), { status: 403 }); },
    settings: { issuedAt: '2026-12-11', expiresAt: '2027-12-11', dpi: 300, widthMm: 85.6 },
    layout: defaultLayout, format: 'pdf',
  }), /Access revoked/);
  assert.equal(attempts, 1);
});
