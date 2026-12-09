import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, Stack, Typography,
} from '@mui/material';
import type { GridColDef } from '@mui/x-data-grid';
import { useMemo } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import IconifyIcon from 'components/base/IconifyIcon';
import Search from 'components/common/Search';
import paths, { studentProfilePath } from 'routes/paths';
import { FilterSelect } from '../Operations';
import { EmptyState, PageHeading, Panel, RecordGrid, StatusBadge } from '../Ui';
import { useWorkspace } from '../Workspace';
import { canUse } from '../access';
import { filterKeys, filterOptions, filters, isStage, selectedIssues, selectStudents } from './filters';
import { issueLabels, noData, priorities, stages, stageStates } from './model';
import type { StageState, TrackedStudent } from './model';
import { downloadReport, reportKeys, reports } from './reporting';
import type { Report } from './reporting';
import { useTracking } from './useTracking';

type View = 'tracking' | 'attention' | 'reports';
type TrackingRow = Omit<TrackedStudent, 'id'> & { id: number; profileId: string; issue: string; priority: string };

const tableColumns: Record<Report | 'tracking', string[]> = {
  tracking: ['no', 'program', 'year', 'batch', 'graduation', 'finance', 'documents', 'ojtStatus', 'placementStatus', 'issue', 'school', 'enrollment'],
  individual: ['no', 'enrollment', 'program', 'year', 'graduation', 'finance', 'documents', 'ojtStatus', 'placementStatus'],
  documents: ['documents', 'progress', 'issue', 'no', 'program', 'year'],
  finance: ['finance', 'graduation', 'no', 'enrollment', 'year', 'program'],
  ojt: ['ojtStatus', 'ojtLocation', 'no', 'year', 'program', 'issue'],
  placement: ['placementStatus', 'company', 'country', 'position', 'interview', 'no', 'program'],
  readiness: ['readinessOjt', 'readinessPlacement', 'issue', 'no', 'program', 'year'],
  attention: ['priority', 'issue', 'issueCount', 'no', 'program', 'year', 'finance', 'documents', 'ojtStatus', 'placementStatus'],
};

const viewText = {
  tracking: ['Student Tracking', 'Cari siswa dan pantau pendidikan, keuangan, dokumen, OJT, serta placement.'],
  attention: ['Tindak Lanjut', 'Tinjau temuan yang perlu diperiksa pada profil siswa.'],
  reports: ['Laporan', 'Pilih laporan operasional atau buka profil untuk mencetak laporan individu.'],
} as const;

const priorityColor = (priority: string) => priority === 'Kedaluwarsa' ? 'error'
  : priority === 'Verifikasi data' || priority === 'Mendekati tenggat' ? 'warning' : 'info';

const status = (key: keyof TrackedStudent, label: string): GridColDef<TrackingRow> => ({
  field: key, headerName: label, minWidth: 155, flex: 1,
  renderCell: ({ row }) => <StatusBadge value={String(row[key] || noData)} />,
});
const columns: GridColDef<TrackingRow>[] = [
  { field: 'no', headerName: 'No', width: 82 },
  { field: 'enrollment', headerName: 'No. Induk', minWidth: 120, flex: 1 },
  { field: 'program', headerName: 'Program', minWidth: 155, flex: 1 },
  { field: 'school', headerName: 'Asal sekolah', minWidth: 160, flex: 1 },
  { field: 'year', headerName: 'Tahun', width: 90 },
  { field: 'batch', headerName: 'Batch', width: 95 },
  status('graduation', 'Kelulusan'), status('finance', 'Keuangan'),
  { field: 'documents', headerName: 'Dokumen', minWidth: 150, flex: 1,
    valueGetter: (_, row) => row.documents.status, renderCell: ({ row }) => <StatusBadge value={row.documents.status} /> },
  { field: 'progress', headerName: 'Dokumen wajib', minWidth: 150,
    valueGetter: (_, row) => row.documents.progress === undefined ? noData : `${row.documents.progress}%` },
  status('ojtStatus', 'Status OJT'),
  { field: 'ojtLocation', headerName: 'Tempat OJT', minWidth: 170, flex: 1 },
  status('placementStatus', 'Status placement'),
  { field: 'company', headerName: 'Perusahaan', minWidth: 160, flex: 1 },
  { field: 'country', headerName: 'Negara', minWidth: 120, flex: 1 },
  { field: 'position', headerName: 'Posisi', minWidth: 145, flex: 1 },
  status('interview', 'Interview'),
  { field: 'issue', headerName: 'Temuan', width: 230 },
  { field: 'issueCount', headerName: 'Jumlah temuan', width: 116, valueGetter: (_, row) => row.attention.length },
  { field: 'priority', headerName: 'Prioritas', minWidth: 150,
    renderCell: ({ value }) => value ? <Chip size="small" color={priorityColor(value)} label={value} /> : '—' },
  { field: 'readinessOjt', headerName: 'Kesiapan OJT', minWidth: 155,
    valueGetter: (_, row) => row.readiness.ojt.label, renderCell: ({ value }) => <StatusBadge value={value} /> },
  { field: 'readinessPlacement', headerName: 'Kesiapan placement', minWidth: 165,
    valueGetter: (_, row) => row.readiness.placement.label, renderCell: ({ value }) => <StatusBadge value={value} /> },
];

export default function TrackingList({ view = 'tracking' }: { view?: View }) {
  const { user, loading, data, sourceError, query, setQuery, authorizeExport } = useWorkspace();
  const { students, audit } = useTracking();
  const teacher = user?.role === 'TEACHER';
  const profileLinks = canUse(user, 'tracking');
  const availableReports = teacher ? reportKeys.filter(key => key !== 'finance' && key !== 'attention') : reportKeys;
  const [params, setParams] = useSearchParams();
  const { pathname, search } = useLocation();
  const requested = params.get('report') as Report | null;
  const report = requested && availableReports.includes(requested) ? requested : 'individual';
  const variant = view === 'reports' ? report : view;
  const focusedAttention = variant === 'attention';
  const eligible = useMemo(() => focusedAttention ? students.filter(student => student.attention.length > 0) : students, [focusedAttention, students]);
  const filtered = useMemo(() => {
    const selected = selectStudents(eligible, params, query);
    if (focusedAttention) selected.sort((a, b) =>
      priorities.indexOf(selectedIssues(a, params)[0].priority) - priorities.indexOf(selectedIssues(b, params)[0].priority));
    return selected;
  }, [eligible, params, query, focusedAttention]);
  const chosenStage = params.get('stage');
  const chosenPhase = params.get('phase');
  const journeyFilter = isStage(chosenStage) && chosenPhase && Object.hasOwn(stageStates, chosenPhase)
    ? `${stages[chosenStage]} · ${stageStates[chosenPhase as StageState]}` : '';
  const selectedCount = filterKeys.filter(key => params.has(key)).length + Number(Boolean(journeyFilter)) + Number(params.get('attention') === '1');
  const hasFilter = Boolean(query.trim() || selectedCount);
  const options = useMemo(() => Object.fromEntries(filterKeys.map(key => [key, filterOptions(eligible, key)])), [eligible]);
  const unresolved = audit.reduce((count, tab) => count + tab.nameMismatch + tab.ambiguous + tab.withoutKey + tab.withoutProfile, 0);
  const rows = useMemo(() => filtered.map(({ id: profileId, ...row }) => {
    const topIssue = selectedIssues({ ...row, id: profileId }, params)[0];
    return { ...row, id: row.profile.rowNumber, profileId, issue: topIssue ? issueLabels[topIssue.kind] : '—', priority: topIssue?.priority ?? '' };
  }), [filtered, params]);
  const gridColumns = useMemo<GridColDef<TrackingRow>[]>(() => [
    {
      field: 'name', headerName: 'Nama siswa', minWidth: 185, flex: 1.2,
      renderCell: ({ row, hasFocus }) => row.profileId && profileLinks ? (
        <Button component={Link} to={studentProfilePath(row.profileId)} state={{ returnPath: pathname, returnSearch: search }}
          aria-label={`${row.name || 'Lihat profil'} · ${row.no ? 'No ' + row.no : 'No. Induk ' + row.enrollment}`}
          size="small" tabIndex={hasFocus ? 0 : -1} sx={{ maxWidth: '100%', minWidth: 0, px: 0 }}>
          <Typography variant="inherit" noWrap title={row.name}>{row.name || 'Lihat profil'}</Typography>
        </Button>
      ) : <Typography variant="body2" title="Profil belum memiliki kunci unik">{row.name || noData}</Typography>,
    },
    ...tableColumns[variant].filter(field => !teacher || !['finance','enrollment','issue'].includes(field))
      .flatMap(field => columns.filter(column => column.field === field)),
  ], [variant, pathname, search, teacher, profileLinks]);

  function changeFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
  }

  function reset() {
    setQuery('');
    setParams(view === 'reports' && report !== 'individual' ? { report } : {}, { replace: true, preventScrollReset: true });
  }

  const initialLoading = loading && !data.fetchedAt;
  const canExport = canUse(user, 'reports', 'export') && view === 'reports' && report !== 'individual' && filtered.length > 0 && !loading && !sourceError;
  const label = view === 'reports' ? 'Rekap per siswa' : 'Daftar siswa';
  const allowedFilters = view === 'tracking' && !params.get('attention')
    ? filterKeys.filter(key => key !== 'priority')
    : filterKeys;

  return <>
    <PageHeading title={viewText[view][0]} description={viewText[view][1]}
      action={view === 'tracking' && canUse(user, 'attention') ? <Button component={Link} to={paths.attention} variant="outlined">Buka tindak lanjut</Button> : undefined} />
    {focusedAttention && unresolved > 0 && (
      <Alert severity="warning" sx={{ mb: 3 }}>
        {unresolved} baris sumber ditahan dari penggabungan karena kunci kosong, ganda, atau nama berbeda.
      </Alert>
    )}
    <Panel title={label} description={data.fetchedAt ? `${filtered.length.toLocaleString('id-ID')} profil` : undefined}
      action={canExport ? <Button variant="outlined" onClick={async () => {
        if (await authorizeExport()) downloadReport(report, filtered);
      }}>Ekspor CSV</Button> : undefined}>
      <Stack spacing={2} sx={{ mb: 2.5 }}>
        {view === 'reports' && (
          <FilterSelect label="Jenis laporan" value={reports[report]} options={availableReports.map(key => reports[key])} allLabel={null}
            onChange={value => changeFilter('report', availableReports.find(key => reports[key] === value) ?? 'individual')} />
        )}
        <Search aria-label={view === 'reports' ? 'Cari pada laporan' : 'Cari pada daftar siswa'} value={query} onChange={event => setQuery(event.target.value)}
          placeholder="Cari nama, No, No. Induk, sekolah, angkatan, atau jurusan" />
        {(journeyFilter || params.get('attention') === '1') && (
          <Stack direction="row" gap={1} flexWrap="wrap">
            {journeyFilter && <Chip size="small" label={journeyFilter} onDelete={() => {
              const next = new URLSearchParams(params);
              next.delete('stage');
              next.delete('phase');
              setParams(next, { replace: true, preventScrollReset: true });
            }} />}
            {params.get('attention') === '1' && <Chip size="small" label="Perlu tindak lanjut" onDelete={() => changeFilter('attention', '')} />}
          </Stack>
        )}
        <Accordion disableGutters elevation={0} defaultExpanded={Boolean(selectedCount)} sx={{ border: 1, borderColor: 'divider', '&:before': { display: 'none' } }}>
          <AccordionSummary expandIcon={<IconifyIcon icon="ph:caret-down-bold" fontSize={15} />}>
            <Typography variant="h6">{selectedCount ? `Filter · ${selectedCount} aktif` : 'Filter siswa'}</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' } }}>
              {allowedFilters.filter(key => !teacher || !['finance', 'priority','school'].includes(key)).map(key => <FilterSelect key={key}
                label={filters[key].label} options={options[key]} value={params.get(key) ?? ''}
                onChange={value => changeFilter(key, value)} />)}
            </Box>
          </AccordionDetails>
        </Accordion>
        {hasFilter && <Button onClick={reset} sx={{ alignSelf: 'flex-start' }}>Reset filter</Button>}
      </Stack>
      {focusedAttention && data.fetchedAt && !eligible.length
        ? <EmptyState title="Tidak ada siswa dengan temuan" />
        : <RecordGrid label={label} columns={gridColumns} rows={rows}
          loading={initialLoading} unavailable={Boolean(sourceError && !data.fetchedAt)} filtered={hasFilter} />}
    </Panel>
  </>;
}
