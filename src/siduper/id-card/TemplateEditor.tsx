import {
  Alert, Box, Button, FormControlLabel, MenuItem, Stack, Switch, TextField, Typography,
} from '@mui/material';
import { useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent, PointerEvent } from 'react';
import IconifyIcon from 'components/base/IconifyIcon';
import { cloneLayout, defaultLayout, parseLayout } from './layout';
import type { CardLayout, ElementKey, LayoutElement } from './types';

const labels: Record<ElementKey, string> = {
  photo: 'Foto siswa', name: 'Nama lengkap', studentNumber: 'Student Number',
  dateOfBirth: 'Tanggal lahir', department: 'Department', qr: 'QR Code',
  issuedAt: 'Tanggal penerbitan', expiresAt: 'Masa berlaku',
};
const keys = Object.keys(labels) as ElementKey[];
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const percent = (value: number) => Math.round(value * 10000) / 100;

export interface TemplateEditorProps {
  layout: CardLayout;
  onChange: (layout: CardLayout) => void;
  previewUrl?: string;
  disabled?: boolean;
}

/** All coordinates are normalized against the original template, never the dashboard width. */
export default function TemplateEditor({ layout, onChange, previewUrl, disabled = false }: TemplateEditorProps) {
  const [selected, setSelected] = useState<ElementKey>('name');
  const [error, setError] = useState('');
  const [templateError, setTemplateError] = useState(false);
  const [ratio, setRatio] = useState(1004 / 638);
  const input = useRef<HTMLInputElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; key: ElementKey; x: number; y: number; initialX: number; initialY: number } | null>(null);
  const element = layout.elements[selected];
  const textElement = selected !== 'photo' && selected !== 'qr';

  function change(key: ElementKey, patch: Partial<LayoutElement>) {
    if (disabled) return;
    const previous = layout.elements[key];
    const next = { ...previous, ...patch };
    next.width = clamp(next.width, 0.005, 1);
    next.height = clamp(next.height, 0.005, 1);
    next.x = clamp(next.x, 0, 1 - next.width);
    next.y = clamp(next.y, 0, 1 - next.height);
    onChange({ ...layout, elements: { ...layout.elements, [key]: next } });
  }

  function number(field: 'x' | 'y' | 'width' | 'height' | 'fontSize' | 'lineHeight', value: string) {
    if (value.trim() === '') return;
    let next = Number(value);
    if (!Number.isFinite(next)) return;
    if (['x', 'y', 'width', 'height'].includes(field)) next /= 100;
    if (field === 'fontSize') next = clamp(next, 6, 120);
    if (field === 'lineHeight') next = clamp(next, 0.8, 2.5);
    if (selected === 'qr' && field === 'width') {
      const width = clamp(next, 0.005, Math.min(1, 1 / ratio));
      change(selected, { width, height: width * ratio });
    } else change(selected, { [field]: next });
  }

  function begin(event: PointerEvent<HTMLButtonElement>, key: ElementKey) {
    if (disabled || event.button !== 0) return;
    setSelected(key);
    const current = layout.elements[key];
    drag.current = { id: event.pointerId, key, x: event.clientX, y: event.clientY, initialX: current.x, initialY: current.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    const bounds = stage.current?.getBoundingClientRect();
    if (!active || !bounds?.width || !bounds.height || active.id !== event.pointerId) return;
    change(active.key, {
      x: active.initialX + (event.clientX - active.x) / bounds.width,
      y: active.initialY + (event.clientY - active.y) / bounds.height,
    });
  }

  function end(event: PointerEvent<HTMLButtonElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    drag.current = null;
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>, key: ElementKey) {
    const directions: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    };
    const direction = directions[event.key];
    if (!direction || disabled) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.01 : 0.001;
    const current = layout.elements[key];
    change(key, { x: current.x + direction[0] * step, y: current.y + direction[1] * step });
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || disabled) return;
    try {
      if (file.size > 64 * 1024) throw new Error('Ukuran konfigurasi maksimal 64 KB.');
      const config = parseLayout(JSON.parse(await file.text()));
      onChange(config);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Konfigurasi template tidak valid.');
    }
  }

  function exportFile() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(layout, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'SIDUPER-ID-CARD-layout.json';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <Stack spacing={2}>
    <Typography variant="body2" color="text.secondary">
      Pilih elemen lalu geser pada kartu, atau isi posisinya dalam persen. Tombol panah menggeser 0,1%; Shift + panah menggeser 1%.
    </Typography>
    <Stack direction="row" gap={1} flexWrap="wrap">
      <Button variant="outlined" disabled={disabled} onClick={() => { onChange(cloneLayout(defaultLayout)); setError(''); }}
        startIcon={<IconifyIcon icon="mdi:restore" />}>Reset Layout</Button>
      <Button variant="outlined" disabled={disabled} onClick={exportFile}
        startIcon={<IconifyIcon icon="mdi:download" />}>Export JSON</Button>
      <Button variant="outlined" disabled={disabled} onClick={() => input.current?.click()}
        startIcon={<IconifyIcon icon="mdi:upload" />}>Import JSON</Button>
      <input ref={input} hidden type="file" accept="application/json,.json" aria-label="Import konfigurasi template" onChange={importFile} />
    </Stack>
    {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
    {templateError && <Alert severity="warning">Template belum dikonfigurasi. Letakkan template asli di public/id-card/template.png.</Alert>}
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.6fr) minmax(270px, 1fr)' }, gap: 3, alignItems: 'start' }}>
      <Box ref={stage} sx={{ position: 'relative', width: '100%', aspectRatio: String(ratio), bgcolor: 'grey.100', border: 1, borderColor: 'divider', overflow: 'hidden' }}>
        <Box component="img" src={previewUrl || '/id-card/template.png'} alt="Kanvas pengaturan posisi ID Card" draggable={false}
          onLoad={event => { const img = event.currentTarget; if (img.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight); setTemplateError(false); }}
          onError={() => setTemplateError(true)} sx={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }} />
        {!templateError && keys.map(key => {
          const item = layout.elements[key];
          return <Box key={key} component="button" type="button" disabled={disabled} aria-label={`Atur posisi ${labels[key]}`}
            aria-pressed={selected === key} title={`${labels[key]}${item.visible ? '' : ' (disembunyikan)'}`}
            onClick={() => setSelected(key)} onFocus={() => setSelected(key)} onPointerDown={event => begin(event, key)}
            onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={() => { drag.current = null; }}
            onKeyDown={event => keyboard(event, key)}
            sx={{ position: 'absolute', left: `${item.x * 100}%`, top: `${item.y * 100}%`,
              width: `${item.width * 100}%`, height: `${item.height * 100}%`, p: 0,
              border: selected === key ? '2px solid' : '1px dashed', borderColor: selected === key ? 'primary.main' : 'grey.500',
              bgcolor: selected === key ? 'rgba(6, 80, 155, 0.08)' : 'transparent',
              opacity: item.visible ? 1 : 0.4, cursor: disabled ? 'default' : 'move', touchAction: 'none',
              '&:focus-visible': { outline: '2px solid #fff', outlineOffset: '-4px' },
            }} />;
        })}
      </Box>
      <Stack spacing={2}>
        <TextField select fullWidth size="small" label="Elemen" value={selected} onChange={event => setSelected(event.target.value as ElementKey)} disabled={disabled}>
          {keys.map(key => <MenuItem value={key} key={key}>{labels[key]}</MenuItem>)}
        </TextField>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
          {(['x', 'y', 'width', 'height'] as const).map(field => <TextField key={field} size="small" type="number"
            label={{ x: 'Posisi X (%)', y: 'Posisi Y (%)', width: selected === 'qr' ? 'Ukuran QR (%)' : 'Lebar (%)', height: 'Tinggi (%)' }[field]}
            value={percent(element[field])} disabled={disabled || selected === 'qr' && field === 'height'}
            inputProps={{ min: field === 'width' || field === 'height' ? 0.5 : 0, max: 100, step: 0.1 }}
            onChange={event => number(field, event.target.value)} />)}
        </Box>
        <FormControlLabel label="Tampilkan elemen" control={<Switch checked={element.visible} disabled={disabled}
          onChange={(_, visible) => change(selected, { visible })} />} />
        {textElement && <>
          <TextField select fullWidth size="small" label="Jenis font" value={element.fontFamily} disabled={disabled}
            onChange={event => change(selected, { fontFamily: event.target.value as LayoutElement['fontFamily'] })}>
            {['Arial', 'DM Sans', 'Poppins'].map(font => <MenuItem key={font} value={font}>{font}</MenuItem>)}
          </TextField>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
            <TextField label="Ukuran font" size="small" type="number" value={element.fontSize} disabled={disabled}
              inputProps={{ min: 6, max: 120, step: 1 }} onChange={event => number('fontSize', event.target.value)} />
            <TextField select label="Ketebalan" size="small" value={element.fontWeight} disabled={disabled}
              onChange={event => change(selected, { fontWeight: Number(event.target.value) as LayoutElement['fontWeight'] })}>
              <MenuItem value={400}>Regular</MenuItem><MenuItem value={600}>Semibold</MenuItem><MenuItem value={700}>Bold</MenuItem>
            </TextField>
            <TextField label="Warna teks" size="small" type="color" value={element.color} disabled={disabled}
              onChange={event => change(selected, { color: event.target.value })} InputLabelProps={{ shrink: true }} />
            <TextField select label="Perataan" size="small" value={element.align} disabled={disabled}
              onChange={event => change(selected, { align: event.target.value as LayoutElement['align'] })}>
              <MenuItem value="left">Kiri</MenuItem><MenuItem value="center">Tengah</MenuItem><MenuItem value="right">Kanan</MenuItem>
            </TextField>
            <TextField label="Jarak baris" size="small" type="number" value={element.lineHeight} disabled={disabled}
              inputProps={{ min: 0.8, max: 2.5, step: 0.05 }} onChange={event => number('lineHeight', event.target.value)} />
            <TextField select label="Gaya font" size="small" value={element.fontStyle} disabled={disabled}
              onChange={event => change(selected, { fontStyle: event.target.value as LayoutElement['fontStyle'] })}>
              <MenuItem value="normal">Normal</MenuItem><MenuItem value="italic">Italic</MenuItem>
            </TextField>
          </Box>
        </>}
        {selected === 'photo' && <TextField select fullWidth size="small" label="Penyesuaian foto" value={element.fit} disabled={disabled}
          onChange={event => change(selected, { fit: event.target.value as LayoutElement['fit'] })}>
          <MenuItem value="contain">Utuh, pertahankan proporsi</MenuItem>
          <MenuItem value="cover">Penuhi bingkai, tepi dapat terpotong</MenuItem>
        </TextField>}
      </Stack>
    </Box>
  </Stack>;
}
