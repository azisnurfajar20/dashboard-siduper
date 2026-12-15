import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, FormControlLabel, LinearProgress, MenuItem,
  Paper, Skeleton, Stack, Switch, Table, TableBody, TableCell, TableContainer,
  TableHead, TablePagination, TableRow, TextField, Typography,
} from '@mui/material';
import IconifyIcon from 'components/base/IconifyIcon';
import { api, ApiError } from '../data';
import { canUse } from '../access';
import { useWorkspace } from '../Workspace';
import { EmptyState, PageHeading, Panel } from '../Ui';
import { cloneLayout, parseLayout, fileName, calendarDate, addYear } from './layout';
import { renderCard } from './renderer';
import { downloadPng, downloadBlob, generateBatch, printPdf } from './exports';
import type { CardLayout, CardSettings, CardStudent, RenderedCard, BatchFailure } from './types';
import TemplateEditor from './TemplateEditor';

type Student = CardStudent & { ready?: boolean; folderStatus?: string };
interface ListResponse { students: Student[]; fetchedAt?: string; folderWarning?: string; warning?: string }
type Output = 'png' | 'pdf' | 'zip' | 'print';
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Permintaan gagal. Coba lagi.';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const initialSettings = (): CardSettings => ({ issuedAt: today(), expiresAt: addYear(today()), dpi: 300, widthMm: 85.6 });

function Photo({ student }: { student: Student }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  return <Box sx={{ width: 39, height: 52, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'grey.100', position: 'relative', overflow: 'hidden', display: 'grid', placeItems: 'center' }}>
    {student.hasPhoto && !failed ? <>
      {!loaded && <Skeleton variant="rectangular" sx={{ position: 'absolute', inset: 0 }} />}
      <Box component="img" loading="lazy" src={student.photoUrl} alt={`Foto ${student.name}`} onLoad={() => setLoaded(true)} onError={() => setFailed(true)}
        sx={{ width: '100%', height: '100%', objectFit: 'contain', visibility: loaded ? 'visible' : 'hidden' }} />
    </> : <IconifyIcon icon="mdi:account-outline" aria-label={failed ? 'Foto gagal dimuat' : 'Belum ada foto'} />}
  </Box>;
}

export default function IdCardPage() {
  const { user, refreshAccess } = useWorkspace();
  const admin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const mayExport = canUse(user, 'id-card', 'create') || canUse(user, 'id-card', 'export');
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [warning, setWarning] = useState('');
  const [qrMode, setQrMode] = useState<'folder' | 'identifier'>('folder');
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [year, setYear] = useState('');
  const [photo, setPhoto] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState<string[]>([]);
  const [activeId, setActiveId] = useState('');
  const [settings, setSettings] = useState(initialSettings);
  const [autoExpiry, setAutoExpiry] = useState(true);
  const [layout, setLayout] = useState<CardLayout>(() => cloneLayout());
  const [editorOpen, setEditorOpen] = useState(false);
  const [templateState, setTemplateState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [previewBusy, setPreviewBusy] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, name: '' });
  const [failures, setFailures] = useState<BatchFailure[]>([]);
  const batchAbort = useRef<AbortController | null>(null);
  const loadVersion = useRef(0);
  const layoutKey = `siduper:id-card-layout:v1:${user?.id ?? ''}`;

  useEffect(() => {
    const image = new Image(); image.onload = () => setTemplateState(image.width > image.height ? 'ready' : 'missing');
    image.onerror = () => setTemplateState('missing'); image.src = '/id-card/template.png';
    return () => { image.onload = null; image.onerror = null; };
  }, []);
  useEffect(() => {
    setLayout(cloneLayout());
    if (!admin) return;
    try { const saved = localStorage.getItem(layoutKey); if (saved) setLayout(parseLayout(JSON.parse(saved))); }
    catch { setWarning('Pengaturan template tersimpan tidak valid. Layout bawaan digunakan.'); }
  }, [layoutKey, admin]);
  const changeLayout = (next: CardLayout) => {
    setLayout(next);
    try { localStorage.setItem(layoutKey, JSON.stringify(next)); }
    catch { setWarning('Layout berlaku untuk sesi ini. Gunakan Export JSON untuk menyimpan pengaturan.'); }
  };
  const load = useCallback(async () => {
    const request = ++loadVersion.current;
    setLoading(true); setError(''); setStudents([]); setSelected([]); setActiveId(''); setPreviewUrl('');
    try {
      const result = await api<ListResponse>(`/api/id-card/students?qr=${qrMode}`);
      if (request !== loadVersion.current) return;
      setStudents(result.students); setWarning(result.folderWarning || result.warning || '');
    } catch (failure) {
      if (request !== loadVersion.current) return;
      setError(messageOf(failure));
      if (failure instanceof ApiError && [401, 403].includes(failure.status)) void refreshAccess();
    } finally { if (request === loadVersion.current) setLoading(false); }
  }, [qrMode, user?.id, user?.accessRevision, refreshAccess]);
  useEffect(() => { void load(); return () => { loadVersion.current++; batchAbort.current?.abort(); }; }, [load]);
  useEffect(() => () => { batchAbort.current?.abort(); }, []);

  const resolveStudent = useCallback(async (id: string, exporting = false, signal?: AbortSignal) => {
    const response = await fetch(`/api/id-card/students/${encodeURIComponent(id)}?qr=${qrMode}${exporting ? '&action=export' : ''}`, { credentials: 'same-origin', cache: 'no-store', signal });
    const result = await response.json();
    if (!response.ok) throw new ApiError(result.error || 'Data siswa tidak dapat divalidasi.', response.status);
    return result.student as Student;
  }, [qrMode]);

  useEffect(() => {
    setPreviewUrl(''); setPreviewError('');
    if (!activeId || templateState !== 'ready') { setPreviewBusy(false); return; }
    const controller = new AbortController(); let objectUrl = '';
    setPreviewBusy(true);
    const timer = window.setTimeout(async () => {
      try {
        const student = await resolveStudent(activeId, false, controller.signal);
        const card = await renderCard(student, settings, layout, { signal: controller.signal });
        const blob = await new Promise<Blob>((resolve, reject) => card.canvas.toBlob(value => value ? resolve(value) : reject(new Error('Preview gagal dibuat.')), 'image/png'));
        card.canvas.width = 0; card.canvas.height = 0;
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob); setPreviewUrl(objectUrl);
      } catch (failure) { if (!controller.signal.aborted) setPreviewError(messageOf(failure)); }
      finally { if (!controller.signal.aborted) setPreviewBusy(false); }
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [activeId, settings, layout, resolveStudent, templateState]);

  const filtered = useMemo(() => students.filter(student => {
    const needle = query.trim().toLocaleLowerCase('id');
    return (!needle || `${student.name} ${student.studentNumber} ${student.displayStudentNumber}`.toLocaleLowerCase('id').includes(needle)) &&
      (!department || student.department === department) && (!year || student.year === year) &&
      (!photo || student.hasPhoto === (photo === 'yes'));
  }), [students, query, department, year, photo]);
  useEffect(() => setPage(0), [query, department, year, photo, qrMode]);
  const displayed = filtered.slice(page * pageSize, (page + 1) * pageSize);
  const selectedSet = new Set(selected);
  const allFiltered = filtered.length > 0 && filtered.every(student => selectedSet.has(student.id));
  const changeSelected = (id: string, checked: boolean) => {
    setSelected(current => checked ? [...new Set([...current, id])] : current.filter(value => value !== id));
    if (checked) setActiveId(id);
  };
  const readyCount = students.filter(student => student.ready ?? student.issues.length === 0).length;
  const datesValid = Boolean(calendarDate(settings.issuedAt) && calendarDate(settings.expiresAt) && settings.expiresAt > settings.issuedAt);
  const sizeValid = Number.isFinite(settings.widthMm) && settings.widthMm >= 50 && settings.widthMm <= 200;

  async function generate(ids: string[], format: Output) {
    if (!ids.length || busy || !mayExport || !datesValid || !sizeValid || templateState !== 'ready') return;
    if (ids.length > 100) { setError('Pilih maksimal 100 siswa per unduhan agar proses tetap stabil. Gunakan filter angkatan atau department untuk membagi hasil.'); return; }
    const controller = new AbortController(); batchAbort.current = controller;
    setBusy(true); setFailures([]); setNotice(''); setError('');
    setProgress({ done: 0, total: ids.length, name: '' });
    try {
      if (format === 'png') {
        let card: RenderedCard | undefined;
        try {
          const student = await resolveStudent(ids[0], true, controller.signal);
          card = await renderCard(student, settings, layout, { signal: controller.signal });
          controller.signal.throwIfAborted();
          await downloadPng(card, student);
          setNotice('ID Card berhasil diunduh.');
        } finally { if (card) { card.canvas.width = 0; card.canvas.height = 0; } }
      } else {
        const items = ids.map(id => students.find(student => student.id === id)).filter((item): item is Student => Boolean(item));
        const result = await generateBatch({
          students: items, resolveStudent: (id, signal) => resolveStudent(id, true, signal), settings, layout,
          format: format === 'zip' ? 'zip' : 'pdf', signal: controller.signal,
          onProgress: progress => setProgress({ done: progress.completed, total: progress.total, name: progress.name }),
        });
        controller.signal.throwIfAborted();
        setFailures(result.failures);
        if (result.blob) {
          if (format === 'print') await printPdf(result.blob);
          else downloadBlob(result.blob, format === 'zip' ? 'ID-CARD-SISWA.zip' : items.length === 1 ? fileName(items[0], 'pdf') : 'ID-CARD-SISWA.pdf');
        }
        setNotice(`${result.succeeded} kartu berhasil dibuat${result.failures.length ? `; ${result.failures.length} siswa perlu diperiksa` : ''}.`);
      }
    } catch (failure) {
      if (failure instanceof ApiError && [401, 403].includes(failure.status)) void refreshAccess();
      setError(controller.signal.aborted ? 'Proses dibatalkan. Hasil massal belum diunduh.' : messageOf(failure));
    } finally { setBusy(false); batchAbort.current = null; }
  }

  const blocked = busy || loading || !datesValid || !sizeValid || templateState !== 'ready' || !mayExport;
  return <Stack spacing={3}>
    <PageHeading title="ID Card" description="Pilih siswa, periksa kartu, lalu unduh PNG atau PDF."
      action={<Button variant="outlined" disabled={busy || loading} onClick={() => void load()} startIcon={<IconifyIcon icon="mdi:refresh" />}>Perbarui data</Button>} />
    {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
    {warning && <Alert severity="warning">{warning}</Alert>}
    {notice && <Alert severity={failures.length ? 'warning' : 'success'} onClose={() => setNotice('')}>{notice}</Alert>}
    {templateState === 'missing' && <Alert severity="warning">Template belum dikonfigurasi atau tidak dapat dibaca. Letakkan PNG landscape di public/id-card/template.png, lalu muat ulang halaman.</Alert>}
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0,1fr))', md: 'repeat(4, minmax(0,1fr))' }, gap: 2 }}>
      {[['Total siswa', students.length], ['Memiliki foto', students.filter(student => student.hasPhoto).length], ['Belum memiliki foto', students.filter(student => !student.hasPhoto).length], ['Data siap cetak', readyCount]].map(([label, value]) => <Paper key={label} sx={{ p: 2.5 }}>
        <Typography variant="subtitle2">{label}</Typography><Typography variant="h3" color="primary.main">{loading ? '…' : value}</Typography>
      </Paper>)}
    </Box>
    <Panel title="Pengaturan kartu" description="Tanggal berlaku untuk seluruh siswa yang dipilih. Perubahan hanya digunakan saat membuat kartu.">
      <Stack spacing={2}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0,1fr))', lg: 'repeat(4, minmax(0,1fr))' }, gap: 2 }}>
          <TextField type="date" label="Tanggal penerbitan" value={settings.issuedAt} disabled={busy} InputLabelProps={{ shrink: true }} onChange={event => setSettings(current => ({ ...current, issuedAt: event.target.value, expiresAt: autoExpiry ? addYear(event.target.value) : current.expiresAt }))} />
          <TextField type="date" label="Berlaku sampai" value={settings.expiresAt} disabled={busy} InputLabelProps={{ shrink: true }} onChange={event => { setAutoExpiry(false); setSettings(current => ({ ...current, expiresAt: event.target.value })); }} />
          <TextField select label="Resolusi unduhan" value={settings.dpi} disabled={busy} onChange={event => setSettings(current => ({ ...current, dpi: Number(event.target.value) as 300 | 600 }))}><MenuItem value={300}>300 DPI</MenuItem><MenuItem value={600}>600 DPI</MenuItem></TextField>
          <TextField select label="Isi QR Code" value={qrMode} disabled={busy} onChange={event => setQrMode(event.target.value as 'folder' | 'identifier')}><MenuItem value="folder">Folder dokumen siswa</MenuItem><MenuItem value="identifier">Identifier siswa</MenuItem></TextField>
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
          <FormControlLabel control={<Switch checked={autoExpiry} disabled={busy} onChange={(_, checked) => { setAutoExpiry(checked); if (checked) setSettings(current => ({ ...current, expiresAt: addYear(current.issuedAt) })); }} />} label="Otomatis 1 tahun sejak penerbitan" />
          <TextField type="number" label="Lebar cetak (mm)" value={settings.widthMm} disabled={busy} size="small" inputProps={{ min: 50, max: 200, step: 0.1 }} sx={{ maxWidth: 200 }} onChange={event => setSettings(current => ({ ...current, widthMm: Number(event.target.value) }))} />
        </Stack>
        <Typography variant="caption" color="text.secondary">Tinggi cetak mengikuti proporsi template. Statistik foto berdasarkan tautan pada sumber; akses foto diperiksa saat kartu dibuat. {qrMode === 'folder' ? 'Siswa tetap memerlukan izin untuk membuka folder Google Drive.' : 'QR berisi identifier unik siswa dan tidak membuka folder dokumen.'}</Typography>
        {!sizeValid && <Alert severity="warning">Lebar cetak harus antara 50 dan 200 mm.</Alert>}
        {!datesValid && <Alert severity="warning">Pilih tanggal yang valid. Masa berlaku harus setelah tanggal penerbitan.</Alert>}
      </Stack>
    </Panel>
    <Panel title="Daftar siswa" description={`${filtered.length} siswa sesuai filter • ${selected.length} dipilih`}>
      <Stack spacing={2}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))', lg: '2fr 1fr 1fr 1fr' }, gap: 2 }}>
          <TextField label="Cari nama atau nomor induk" value={query} onChange={event => setQuery(event.target.value)} />
          <TextField select label="Department" value={department} onChange={event => setDepartment(event.target.value)}><MenuItem value="">Semua department</MenuItem>{[...new Set(students.map(student => student.department).filter(Boolean))].sort().map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>
          <TextField select label="Angkatan" value={year} onChange={event => setYear(event.target.value)}><MenuItem value="">Semua angkatan</MenuItem>{[...new Set(students.map(student => student.year).filter(Boolean))].sort().map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField>
          <TextField select label="Kelengkapan foto" value={photo} onChange={event => setPhoto(event.target.value)}><MenuItem value="">Semua foto</MenuItem><MenuItem value="yes">Memiliki foto</MenuItem><MenuItem value="no">Belum memiliki foto</MenuItem></TextField>
        </Box>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Button disabled={busy || !filtered.length} onClick={() => { setSelected(filtered.map(student => student.id)); if (filtered[0]) setActiveId(filtered[0].id); }}>Pilih semua hasil filter</Button>
          <Button disabled={busy || !selected.length} onClick={() => setSelected([])}>Batalkan pilihan</Button>
          <Button variant="contained" disabled={blocked || !selected.length} onClick={() => void generate(selected, 'zip')}>Generate & unduh ZIP</Button>
          <Button variant="outlined" disabled={blocked || !selected.length} onClick={() => void generate(selected, 'pdf')}>Unduh PDF terpilih</Button>
          <Button variant="outlined" disabled={blocked || !selected.length} onClick={() => void generate(selected, 'print')}>Cetak terpilih</Button>
        </Stack>
        {loading ? <Skeleton variant="rounded" height={260} /> : !filtered.length ? <EmptyState title={error ? 'Data belum dapat dimuat' : 'Tidak ada siswa sesuai filter'} /> : <>
          <TableContainer sx={{ maxWidth: '100%' }}><Table size="small" aria-label="Daftar siswa ID Card" sx={{ minWidth: 850 }}>
            <TableHead><TableRow><TableCell padding="checkbox"><Checkbox inputProps={{ 'aria-label': 'Pilih semua siswa hasil filter' }} checked={allFiltered} indeterminate={!allFiltered && filtered.some(student => selectedSet.has(student.id))} disabled={busy} onChange={(_, checked) => setSelected(current => checked ? [...new Set([...current, ...filtered.map(student => student.id)])] : current.filter(id => !filtered.some(student => student.id === id)))} /></TableCell>{['Foto', 'Student Number', 'Nama lengkap', 'Department', 'Angkatan', 'Kelengkapan data', 'Aksi'].map(label => <TableCell key={label}>{label}</TableCell>)}</TableRow></TableHead>
            <TableBody>{displayed.map(student => <TableRow key={student.id} selected={activeId === student.id}>
              <TableCell padding="checkbox"><Checkbox checked={selectedSet.has(student.id)} disabled={busy} inputProps={{ 'aria-label': `Pilih ${student.name}` }} onChange={(_, checked) => changeSelected(student.id, checked)} /></TableCell>
              <TableCell><Photo key={student.photoUrl} student={student} /></TableCell><TableCell>{student.displayStudentNumber || '—'}</TableCell><TableCell sx={{ minWidth: 180 }}>{student.name || '—'}</TableCell><TableCell>{student.department || '—'}</TableCell><TableCell>{student.year || '—'}</TableCell>
              <TableCell><Chip size="small" color={student.issues.length ? 'warning' : 'success'} label={student.issues.length ? 'Perlu dilengkapi' : 'Data lengkap'} title={student.issues.join('; ')} /></TableCell>
              <TableCell><Button size="small" disabled={busy} onClick={() => setActiveId(student.id)}>Preview</Button></TableCell>
            </TableRow>)}</TableBody>
          </Table></TableContainer>
          <TablePagination component="div" count={filtered.length} page={page} rowsPerPage={pageSize} rowsPerPageOptions={[10, 25, 50]} onPageChange={(_, next) => setPage(next)} onRowsPerPageChange={event => { setPageSize(Number(event.target.value)); setPage(0); }} labelRowsPerPage="Per halaman" sx={{ '& .MuiTablePagination-toolbar': { flexWrap: 'wrap', pl: 0 } }} />
        </>}
      </Stack>
    </Panel>
    {busy && <Panel title="Membuat kartu"><Stack spacing={1}><LinearProgress variant={progress.total ? 'determinate' : 'indeterminate'} value={progress.total ? progress.done / progress.total * 100 : 0} /><Typography role="status">{progress.done} / {progress.total} — {progress.name}</Typography><Button onClick={() => batchAbort.current?.abort()}>Batalkan proses</Button></Stack></Panel>}
    {!!failures.length && <Alert severity="warning"><Typography fontWeight={700}>Kartu yang belum dapat dibuat</Typography>{failures.map(failure => <Typography key={failure.id} variant="body2">{failure.name}: {failure.reason}</Typography>)}</Alert>}
    <Panel title="Preview ID Card" description={students.find(student => student.id === activeId)?.name || 'Pilih siswa untuk menampilkan kartu.'}
      action={admin ? <Button disabled={busy} onClick={() => setEditorOpen(value => !value)} startIcon={<IconifyIcon icon="mdi:tune" />}>Pengaturan Template</Button> : undefined}>
      <Stack spacing={2}>
        <Stack direction="row" flexWrap="wrap" gap={1}>
          <Button aria-label="Zoom Out" onClick={() => setZoom(value => Math.max(0.5, value - 0.25))}>−</Button><Typography sx={{ alignSelf: 'center' }}>{Math.round(zoom * 100)}%</Typography><Button aria-label="Zoom In" onClick={() => setZoom(value => Math.min(3, value + 0.25))}>+</Button><Button onClick={() => setZoom(1)}>Reset Zoom</Button>
          <Button variant="contained" disabled={blocked || !previewUrl || previewBusy} onClick={() => void generate([activeId], 'png')}>Download PNG</Button>
          <Button variant="outlined" disabled={blocked || !previewUrl || previewBusy} onClick={() => void generate([activeId], 'pdf')}>Download PDF</Button>
          <Button variant="outlined" disabled={blocked || !previewUrl || previewBusy} onClick={() => void generate([activeId], 'print')}>Print ID Card</Button>
        </Stack>
        {previewError && <Alert severity="warning">{previewError}</Alert>}
        {previewBusy ? <Skeleton variant="rectangular" sx={{ width: '100%', maxWidth: 1004, aspectRatio: '1004/638', height: 'auto' }} /> : previewUrl ? <Box sx={{ overflow: 'auto', maxWidth: '100%', bgcolor: 'grey.100', p: 1 }}><Box component="img" src={previewUrl} alt={`Preview ID Card ${students.find(student => student.id === activeId)?.name || ''}`} sx={{ display: 'block', width: `${zoom * 100}%`, maxWidth: 'none', height: 'auto' }} /></Box> : !previewError && <EmptyState title={activeId ? 'Template belum tersedia' : 'Pilih siswa untuk melihat ID Card'} />}
        {admin && editorOpen && <><Typography variant="caption">Layout tersimpan di browser ini untuk akun Anda. Gunakan Export / Import JSON untuk memindahkannya ke perangkat lain.</Typography><TemplateEditor layout={layout} onChange={changeLayout} previewUrl={previewUrl} disabled={busy} /></>}
      </Stack>
    </Panel>
  </Stack>;
}
