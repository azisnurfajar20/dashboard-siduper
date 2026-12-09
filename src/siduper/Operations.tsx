import { Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Link, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import type { GridColDef } from '@mui/x-data-grid';
import { useId, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import IconifyIcon from 'components/base/IconifyIcon';
import Search from 'components/common/Search';
import { studentProfilePath } from 'routes/paths';
import { cell, checklist, choices, documentLink, groupBy, processTabs, relationshipField, rowsOf, tableColumns, tabs } from './data';
import type { SheetData, SheetRow, Tab } from './data';
import { useWorkspace } from './Workspace';
import { canUse, tabPermission } from './access';
import { EmptyState, PageHeading, Panel, RecordGrid, RefreshButton, StatusBadge } from './Ui';
import { useTracking } from './tracking/useTracking';

type DialogTarget = { kind: 'add' } | { kind: 'detail' | 'edit' | 'delete'; record: SheetRow };
type GridRow = SheetRow & { id: number };
type StudentOption = [key: string, name: string];
const noHeaders: string[] = [];
const filterFields: Record<Tab, string[]> = {
  [tabs.profiles]: ['Tahun', 'Batch', 'Status Siswa'],
  [tabs.students]: ['Tahun', 'Gelombang', 'Status'],
  [tabs.placement]: ['Status Placement', 'Negara'],
  [tabs.ojt]: ['Tahun', 'Proses On The Job Training'],
  [tabs.documents]: ['Keterangan Dokument'],
};

function RecordValue({ field, value }: { field: string; value: string }) {
  const url = field === 'File Dokumen' ? documentLink(value) : undefined;
  if (url) return <Link href={url} target="_blank" rel="noopener noreferrer">Buka dokumen</Link>;
  if (/^status|^progress|^proses on the job training$|^keterangan dokument$/i.test(field) || checklist.includes(field)) return <StatusBadge value={value} />;
  return <>{value || '—'}</>;
}

function availableStudents(data: SheetData, tab: Tab, linkField: string): StudentOption[] {
  if (!linkField) return [];
  const used = new Set(rowsOf(data, tab).map(row => cell(row, linkField)));
  return [...groupBy(rowsOf(data, tabs.profiles), linkField)].flatMap(([key, profiles]) => {
    const name = cell(profiles[0], 'Nama Siswa');
    return profiles.length === 1 && name && !used.has(key) && !['-', '—', 'N/A'].includes(key.toUpperCase())
      ? [[key, name] as StudentOption] : [];
  });
}

export function SheetTable({ tab, canManage = false, records, title = tab, description }: {
  tab: Tab; canManage?: boolean; records?: SheetRow[]; title?: string; description?: string;
}) {
  const { user, data, loading, sourceError, query, setQuery } = useWorkspace();
  const canCreate = canManage && canUse(user, tabPermission[tab], 'create');
  const canUpdate = canManage && canUse(user, tabPermission[tab], 'update');
  const canDelete = canManage && canUse(user, tabPermission[tab], 'delete');
  const [target, setTarget] = useState<DialogTarget | null>(null);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const source = records ?? rowsOf(data, tab);
  const headers = data.sheets[tab]?.headers ?? noHeaders;
  const linkField = processTabs.includes(tab) ? relationshipField(data, tab) : '';
  const students = useMemo(() => availableStudents(data, tab, linkField), [data, tab, linkField]);
  const visibleFields = useMemo(() => tableColumns[tab].filter(field => headers.includes(field)), [tab, headers]);
  const needle = canManage ? query.trim().toLocaleLowerCase('id') : '';
  const filtered = Boolean(needle || Object.values(filters).some(Boolean));
  const rows = useMemo(() => source.filter(row =>
    (!needle || visibleFields.some(field => cell(row, field).toLocaleLowerCase('id').includes(needle))) &&
    Object.entries(filters).every(([field, value]) => !value || cell(row, field) === value)
  ).map(row => ({ ...row, id: row.rowNumber })), [source, needle, filters, visibleFields]);

  const columns = useMemo<GridColDef<GridRow>[]>(() => {
    const fields: GridColDef<GridRow>[] = visibleFields.map(field => ({
      field, headerName: field, minWidth: field === 'Nama Siswa' ? 180 : field === 'No' ? 72 : Math.max(115, field.length * 8 + 25),
      flex: field === 'Nama Siswa' ? 1.2 : 1,
      renderCell: ({ row, hasFocus }) => {
        const value = cell(row, field);
        if (field === 'Nama Siswa') return <Button size="small" tabIndex={hasFocus ? 0 : -1} onClick={() => setTarget({ kind: 'detail', record: row })}
          sx={{ px: 0, minWidth: 0, maxWidth: '100%', justifyContent: 'flex-start' }}>
          <Typography variant="inherit" noWrap title={value}>{value || 'Lihat detail'}</Typography>
        </Button>;
        if (field === linkField && row._linked === false) {
          return <Stack justifyContent="center" height="100%" spacing={0.25}>
            <Typography variant="body2">{value || '—'}</Typography>
            <Typography variant="caption" color="warning.darker">Belum terhubung</Typography>
          </Stack>;
        }
        return <RecordValue field={field} value={value} />;
      },
    }));
    if (canUpdate || canDelete) fields.splice(1, 0, {
      field: 'actions', headerName: 'Aksi', width: 108, sortable: false, filterable: false, align: 'center', headerAlign: 'center',
      renderCell: ({ row, hasFocus }) => (
        <Stack direction="row" alignItems="center" height="100%">
          {canUpdate && <Tooltip title="Ubah"><IconButton size="medium" aria-label={'Ubah ' + (cell(row, 'Nama Siswa') || 'catatan')}
            tabIndex={hasFocus ? 0 : -1} onClick={() => setTarget({ kind: 'edit', record: row })}>
            <IconifyIcon icon="mdi:pencil-outline" fontSize={20} />
          </IconButton></Tooltip>}
          {canDelete && <Tooltip title="Hapus"><IconButton size="medium" aria-label={'Hapus ' + (cell(row, 'Nama Siswa') || 'catatan')}
            tabIndex={hasFocus ? 0 : -1} color="error" onClick={() => setTarget({ kind: 'delete', record: row })}>
            <IconifyIcon icon="mdi:trash-can-outline" fontSize={20} />
          </IconButton></Tooltip>}
        </Stack>
      ),
    });
    return fields;
  }, [canUpdate, canDelete, linkField, visibleFields]);

  const noAvailableStudent = Boolean(linkField && headers.length && !students.length);
  const canAdd = Boolean(headers.length) && !noAvailableStudent;
  const addHint = useId();
  return (
    <Panel title={title} description={description ?? `${source.length} catatan`}
      action={canCreate && <Button variant="contained" disabled={!canAdd || loading} aria-describedby={noAvailableStudent ? addHint : undefined} startIcon={<IconifyIcon icon="mdi:plus" />}
        onClick={() => setTarget({ kind: 'add' })}>Tambah catatan</Button>}>
      {canCreate && noAvailableStudent && <Typography id={addHint} variant="subtitle2" sx={{ mb: 2 }}>
        Belum ada profil siswa yang bisa ditambahkan ke proses ini.
      </Typography>}
      {canManage && (
        <Box sx={{ display: 'grid', gap: 1.5, mb: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' } }}>
          <Search aria-label={`Cari di ${tab}`} value={query} onChange={event => setQuery(event.target.value)} placeholder="Cari pada tabel" />
          {filterFields[tab].filter(field => headers.includes(field)).map(field => (
            <FilterSelect key={field} label={field} value={filters[field] ?? ''} onChange={value => setFilters(current => ({ ...current, [field]: value }))}
              options={choices(source.map(row => cell(row, field)))} />
          ))}
          {filtered && <Button variant="text" onClick={() => { setFilters({}); setQuery(''); }} sx={{ justifySelf: 'start' }}>Reset filter</Button>}
        </Box>
      )}
      <RecordGrid label={title} rows={rows} columns={columns} loading={loading && !data.fetchedAt}
        unavailable={Boolean(sourceError && !data.fetchedAt)} filtered={filtered} />
      {target && <RecordDialog key={target.kind + ('record' in target ? target.record.rowNumber : '')}
        tab={tab} target={target} students={students} onClose={() => setTarget(null)} />}
    </Panel>
  );
}

export function FilterSelect({ label, value, options, onChange, allLabel = 'Semua' }: {
  label: string; value: string; options: string[]; onChange: (value: string) => void; allLabel?: string | null;
}) {
  const values = value && !options.includes(value) ? [...options, value] : options;
  return <TextField select size="small" label={label} value={value} onChange={event => onChange(event.target.value)} fullWidth>
    {allLabel !== null && <MenuItem value="">{allLabel}</MenuItem>}
    {values.map(option => <MenuItem key={option} value={option}>{option}</MenuItem>)}
  </TextField>;
}

function RecordDialog({ tab, target, students, onClose }: { tab: Tab; target: DialogTarget; students: StudentOption[]; onClose: () => void }) {
  const { user, data, mutate } = useWorkspace();
  const { bySourceRow } = useTracking();
  const record = 'record' in target ? target.record : undefined;
  const profileId = record ? bySourceRow.get(`${tab}:${record.rowNumber}`)?.id : '';
  const headers = data.sheets[tab]?.headers.filter(field => field && field !== 'No') ?? [];
  const [values, setValues] = useState(() => Object.fromEntries(headers.map(field => [field, String(record?.[field] ?? '')])));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const formId = useId();
  const titleId = useId();
  const isProcess = processTabs.includes(tab);
  const linkField = isProcess ? relationshipField(data, tab) : '';
  const [selectedKey, setSelectedKey] = useState(() => record ? cell(record, linkField) : '');
  const deleting = target.kind === 'delete';
  const details = target.kind === 'detail';
  const editing = target.kind === 'edit';
  const title = { add: 'Tambah catatan', edit: 'Ubah catatan', delete: 'Hapus catatan?', detail: 'Detail catatan' }[target.kind];
  const canChooseStudent = !isProcess || target.kind !== 'add' || students.length > 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current || !canChooseStudent) return;
    pending.current = true;
    setError('');
    setBusy(true);
    try {
      await mutate(tab, record, deleting ? undefined : values);
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Perubahan tidak dapat disimpan.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog open onClose={() => { if (!pending.current) onClose(); }} fullWidth maxWidth={deleting ? 'xs' : 'sm'} aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      {error && <Alert severity="error" sx={{ mx: 3, mb: 2, overflowWrap: 'anywhere' }}>{error}</Alert>}
      <DialogContent dividers>
        <Box component="form" id={formId} onSubmit={submit} aria-busy={busy}>
          <Typography variant="subtitle2" sx={{ mb: 2 }}>{tab}</Typography>
          {deleting && <Typography>Hapus catatan untuk <strong>{record && (cell(record, 'Nama Siswa') || cell(record, linkField) || 'siswa ini')}</strong>?</Typography>}
          {details && record && (
            <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 2fr) minmax(0, 3fr)' }, gap: 1, overflowWrap: 'anywhere' }}>
              {(data.sheets[tab]?.headers ?? headers).filter(Boolean).map(field => (
                <Box key={field} sx={{ display: 'contents' }}>
                  <Typography component="dt" variant="subtitle2">{field}</Typography>
                  <Typography component="dd" variant="subtitle2" sx={{ m: 0, mb: 0.5 }}><RecordValue field={field} value={cell(record, field)} /></Typography>
                </Box>
              ))}
            </Box>
          )}
          {!details && !deleting && (
            <>
              {!canChooseStudent && <Alert severity="info" sx={{ mb: 2 }}>Tambahkan profil siswa di Data Siswa Duper terlebih dahulu.</Alert>}
              <Box sx={{ display: 'grid', gap: 2, pt: 1, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
                {isProcess && target.kind === 'add' && <TextField select label={linkField} value={selectedKey} required disabled={!students.length || busy}
                  onChange={event => {
                    const key = event.target.value;
                    const name = students.find(([id]) => id === key)?.[1] ?? '';
                    setSelectedKey(key);
                    setValues(current => ({ ...current, [linkField]: key, 'Nama Siswa': name }));
                  }}>
                  {students.map(([key, name]) => <MenuItem key={key} value={key}>{key} — {name}</MenuItem>)}
                </TextField>}
                {headers.map(field => {
                  if (isProcess && target.kind === 'add' && field === linkField) return null;
                  const required = ['No. Induk', 'Nama Siswa'].includes(field);
                  const readOnly = (field === 'Nama Siswa' && isProcess) || (field === linkField && isProcess) || (field === 'No. Induk' && editing);
                  return <TextField key={field} label={field} value={values[field] ?? ''} required={required && !readOnly} disabled={busy}
                    InputProps={{ readOnly }} multiline={/keterangan|^lokasi$|^location$/i.test(field)}
                    onChange={event => setValues(current => ({ ...current, [field]: event.target.value }))} />;
                })}
              </Box>
            </>
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        {details && profileId && canUse(user, 'tracking') && <Button component={RouterLink} to={studentProfilePath(profileId)}>Profil 360°</Button>}
        <Button type="button" onClick={onClose} disabled={busy}>{details ? 'Tutup' : 'Batal'}</Button>
        {!details && <Button type="submit" form={formId} disabled={busy || !canChooseStudent || (isProcess && target.kind === 'add' && !selectedKey)}
          variant="contained" color={deleting ? 'error' : 'primary'} startIcon={busy ? <CircularProgress color="inherit" size={16} /> : undefined}>
          {busy ? 'Memproses…' : deleting ? 'Hapus catatan' : 'Simpan'}
        </Button>}
      </DialogActions>
    </Dialog>
  );
}

export function StudentPage() {
  return <>
    <PageHeading title="Data Siswa" description="Cari profil siswa dan kelola catatan pendataan." />
    <Stack spacing={3}>
      <SheetTable tab={tabs.profiles} title="Profil siswa Duper" canManage />
      <SheetTable tab={tabs.students} title="Pendataan siswa" canManage />
    </Stack>
  </>;
}

export function ProcessPage({ tab, title, description }: { tab: Tab; title: string; description: string }) {
  return <><PageHeading title={title} description={description} /><SheetTable tab={tab} canManage /></>;
}

export function IdCardPage() {
  return <>
    <PageHeading title="ID Card" />
    <Panel title="Design ID Card Karsis">
      <EmptyState title="Template kartu belum terpetakan" description="Tab desain belum menyediakan header untuk menentukan format kartu siswa." />
    </Panel>
  </>;
}

export function SourcePage() {
  const { data, loading, load, sourceError } = useWorkspace();
  const connected = data.status?.connection === 'connected' && !sourceError;
  const lastSync = data.status?.lastSuccessAt;
  return <>
    <PageHeading title="Status data" description="Koneksi dan sinkronisasi sumber data SIDUPER."
      action={<RefreshButton busy={loading} onRefresh={() => void load(true)} />} />
    <Panel title="Google Sheets" description={data.spreadsheetTitle || 'Sumber SIDUPER'} action={<Chip size="small" color={loading ? 'info' : connected ? 'success' : 'warning'}
      label={loading ? 'Menyinkronkan' : connected ? 'Terhubung' : 'Perlu diperiksa'} />}>
      <Stack spacing={1.5} alignItems="flex-start">
        <Typography variant="subtitle2">Sinkronisasi terakhir: {lastSync ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(lastSync)) + ' WIB' : 'Belum ada'}</Typography>
        <Typography variant="subtitle2">Tab data terbaca: {Object.keys(data.sheets).length}</Typography>
        {data.spreadsheetUrl && <Button component="a" href={data.spreadsheetUrl} target="_blank" rel="noopener noreferrer" variant="outlined">Buka Google Sheets</Button>}
      </Stack>
    </Panel>
  </>;
}
