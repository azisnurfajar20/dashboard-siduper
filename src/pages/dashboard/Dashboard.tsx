import { Box, Button, Stack } from '@mui/material';
import { useCallback, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import paths, { trackingPath } from 'routes/paths';
import { choices, tabs } from 'siduper/data';
import { FilterSelect } from 'siduper/Operations';
import { EmptyState, PageHeading, Panel, RefreshButton } from 'siduper/Ui';
import { useWorkspace } from 'siduper/Workspace';
import { canUse } from 'siduper/access';
import { selectStudents } from 'siduper/tracking/filters';
import { useTracking } from 'siduper/tracking/useTracking';
import { calculateDashboard, hasAnyHeader } from './dashboard-model';
import { AreaTable, GroupedProgramChart, ProgramSummary, StudentFlow } from './DashboardVisuals';

type Params = Record<string, string>;

export default function Dashboard() {
  const { user, data, loading, load, sourceError, setQuery } = useWorkspace();
  const teacher = user?.role === 'TEACHER';
  const tracking = canUse(user, 'tracking');
  const canViewOjt = canUse(user, 'ojt');
  const canViewPlacement = canUse(user, 'placement');
  const { students, audit } = useTracking();
  const [year, setYear] = useState('');
  const [batch, setBatch] = useState('');
  const scope = useMemo<Params>(() => ({ ...(year ? { year } : {}), ...(batch ? { batch } : {}) }), [year, batch]);
  const current = useMemo(() => selectStudents(students, new URLSearchParams(scope)), [students, scope]);
  const summary = useMemo(() => calculateDashboard(current), [current]);
  const go = useCallback((params: Params) => trackingPath({ ...scope, ...params }), [scope]);
  const clearSearch = useCallback(() => setQuery(''), [setQuery]);
  const initialLoading = loading && !data.fetchedAt;
  const profileHeaders = data.sheets[tabs.profiles]?.headers ?? [];
  const programAvailable = hasAnyHeader(profileHeaders, ['Jurusan', 'Program Pendidikan']);
  const yearAvailable = hasAnyHeader(profileHeaders, ['Tahun', 'Angkatan']);
  const ojtAvailable = hasAnyHeader(data.sheets[tabs.ojt]?.headers ?? [], [
    'Placement On The Job Training', 'Tempat OJT', 'Lokasi',
  ]);
  const employedAvailable = hasAnyHeader(data.sheets[tabs.placement]?.headers ?? [], ['Status Placement']);
  const areaAvailable = hasAnyHeader(profileHeaders, [
    'Asal Daerah', 'Asal Kabupaten/Kota', 'Kabupaten/Kota', 'Kabupaten / Kota', 'Kota/Kabupaten',
  ]);
  const relationIssues = audit.filter(item => item.tab === tabs.ojt || item.tab === tabs.placement)
    .reduce((sum, item) => sum + item.withoutKey + item.withoutProfile + item.ambiguous + item.nameMismatch, 0);

  return <>
    <PageHeading title={teacher ? 'School Dashboard' : 'Ringkasan'} description={teacher ? user.schoolName : 'Pantau jumlah siswa dan perkembangan program pendidikan.'}
      action={<RefreshButton busy={loading} onRefresh={() => void load(true)} />} />
    {sourceError && !data.fetchedAt ? <Panel title="Ringkasan siswa"><EmptyState title="Data belum dapat dimuat" description="Periksa koneksi Google Sheets, lalu coba muat ulang." /></Panel> : (
      <Stack spacing={2.5}>
        <Box sx={{ display: 'grid', gap: 1.5, alignItems: 'center',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 210px) minmax(0, 210px) auto' } }}>
          <FilterSelect label="Tahun angkatan" value={year} options={choices(students.map(row => row.year))} onChange={setYear} />
          <FilterSelect label="Batch" value={batch} options={choices(students.map(row => row.batch))} onChange={setBatch} />
          {(year || batch) && <Button sx={{ justifySelf: 'start' }} onClick={() => { setYear(''); setBatch(''); }}>Reset filter</Button>}
        </Box>

        <ProgramSummary counts={summary.programCounts} loading={initialLoading} available={programAvailable} />
        {programAvailable && summary.unclassifiedPrograms > 0 && <Box sx={{ px: 0.25, color: 'text.secondary' }}>
          <TypographyNote>{summary.unclassifiedPrograms.toLocaleString('id-ID')} profil belum cocok dengan lima kategori (program kosong atau di luar kategori).</TypographyNote>
        </Box>}

        <Panel title="Jumlah Siswa Berdasarkan Tahun" description="Setiap tahun menampilkan jumlah siswa pada lima program pendidikan.">
          <GroupedProgramChart years={summary.years} counts={summary.yearCounts} loading={initialLoading}
            available={programAvailable && yearAvailable} />
        </Panel>

        <Box sx={{ display: 'grid', gap: 2.5, alignItems: 'start',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 3fr) minmax(240px, 1fr)' } }}>
          <Panel title="Pemetaan Karya Siswa: Jumlah Siswa, Penempatan OJT, dan Serapan Kerja">
            <StudentFlow total={summary.total} ojtPlaced={summary.ojtPlaced} employed={summary.employed}
              period={summary.period} loading={initialLoading} ojtAvailable={ojtAvailable} employedAvailable={employedAvailable}
              ojtAccess={canViewOjt} employmentAccess={canViewPlacement} linkIssues={relationIssues} />
          </Panel>
          <Panel title="Asal Daerah Siswa" description="Distribusi profil menurut daerah asal.">
            {areaAvailable || initialLoading
              ? <AreaTable rows={summary.areas} loading={initialLoading} />
              : <TypographyNote>Kolom asal daerah belum tersedia di Data Siswa Duper.</TypographyNote>}
          </Panel>
        </Box>

        {tracking && <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button component={Link} to={go({})} onClick={clearSearch} variant="outlined">Buka Student Tracking</Button>
        </Box>}
      </Stack>
    )}
  </>;
}

function TypographyNote({ children }: { children: ReactNode }) {
  return <Box component="p" sx={{ typography: 'subtitle2', color: 'text.secondary', m: 0 }}>{children}</Box>;
}
