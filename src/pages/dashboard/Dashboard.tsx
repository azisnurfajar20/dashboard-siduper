import { Alert, Box, Button, ButtonBase, LinearProgress, Skeleton, Stack, Typography } from '@mui/material';
import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import TotalRevenueChart from 'components/sections/dashboard/total-revenue/TotalRevenueChart';
import SaleCard from 'components/sections/dashboard/todays-sales/SaleCard';
import type { SummaryItem } from 'components/sections/dashboard/todays-sales/SaleCard';
import paths, { trackingPath } from 'routes/paths';
import { choices } from 'siduper/data';
import { FilterSelect } from 'siduper/Operations';
import { EmptyState, PageHeading, Panel, RefreshButton } from 'siduper/Ui';
import { useWorkspace } from 'siduper/Workspace';
import { canUse } from 'siduper/access';
import { journeyDistribution, selectStudents, statusDistribution } from 'siduper/tracking/filters';
import type { Filter } from 'siduper/tracking/filters';
import { noData, normalize, stages } from 'siduper/tracking/model';
import type { Stage, TrackedStudent } from 'siduper/tracking/model';
import { useTracking } from 'siduper/tracking/useTracking';

type Params = Record<string, string>;
type Metric = SummaryItem & { filter?: Params };
type Bar = { label: string; count: number; filter: Params };
const stageKeys = Object.keys(stages) as Stage[];
const number = (value: number) => value.toLocaleString('id-ID');
const cards: { title: string; key: Filter; knownOnly?: boolean }[] = [
  { title: 'Status kelulusan', key: 'graduation' }, { title: 'Status keuangan', key: 'finance' },
  { title: 'Status OJT', key: 'ojt' }, { title: 'Status placement', key: 'placement' },
  { title: 'Placement per negara', key: 'country', knownOnly: true },
  { title: 'Placement per perusahaan', key: 'company', knownOnly: true },
  { title: 'Placement per posisi', key: 'position', knownOnly: true },
];

function metricsFor(students: TrackedStudent[], hasData: boolean): Metric[] {
  function metric(label: string, icon: string, filter: Params, tone = 'primary', caption = 'Profil siswa'): Metric {
    return {
      label, icon, filter, caption, value: hasData ? selectStudents(students, new URLSearchParams(filter)).length : null,
      bgColor: `${tone}.lighter`, iconBackgroundColor: `${tone}.dark`,
    };
  }
  const activeRecorded = students.some(student => ['aktif', 'tidak aktif', 'nonaktif'].includes(normalize(student.studentStatus)));
  const active = metric('Siswa aktif', 'mdi:account-school-outline', { student: 'Aktif' });
  if (!activeRecorded) {
    active.value = null;
    active.caption = 'Status aktif belum tercatat';
    active.filter = undefined;
  }
  return [
    metric('Total siswa', 'mdi:account-school-outline', {}),
    active,
    metric('Lulus', 'mdi:account-school-outline', { graduation: 'Lulus' }, 'success'),
    metric('Keuangan lunas', 'mdi:file-document-outline', { finance: 'Lunas' }, 'success'),
    metric('Dokumen lengkap', 'mdi:file-document-outline', { document: 'Lengkap' }, 'success'),
    metric('Dokumen belum lengkap', 'mdi:file-document-outline', { document: 'Belum lengkap' }, 'warning'),
    metric('OJT dalam proses', 'mdi:clipboard-text-outline', { stage: 'ojt', phase: 'inProgress' }),
    metric('OJT selesai', 'mdi:clipboard-text-outline', { stage: 'ojt', phase: 'completed' }, 'success'),
    metric('Placement dalam proses', 'mdi:briefcase-outline', { stage: 'placement', phase: 'inProgress' }),
    metric('Sudah bekerja', 'mdi:briefcase-outline', { stage: 'working', phase: 'completed' }, 'success'),
    metric('Perlu tindak lanjut', 'mdi:clipboard-text-outline', { attention: '1' }, 'warning'),
  ];
}

function Bars({ items, total, go, clearSearch, loading }: {
  items: Bar[]; total: number; go?: (params: Params) => string; clearSearch: () => void; loading: boolean;
}) {
  if (loading) return <Skeleton variant="rounded" height={96} />;
  if (!items.length) return <Typography variant="subtitle2" color="text.secondary">Belum ada data pada pilihan ini.</Typography>;
  return <Stack spacing={0.5}>
    {items.map(item => {
      const contents = <>
        <Stack direction="row" alignItems="baseline" justifyContent="space-between" gap={1.5} sx={{ mb: 0.5 }}>
          <Typography variant="subtitle2" sx={{ overflowWrap: 'anywhere' }}>{item.label}</Typography>
          <Typography variant="subtitle2" fontWeight={600}>{number(item.count)}</Typography>
        </Stack>
        <LinearProgress variant="determinate" value={total ? 100 * item.count / total : 0} aria-hidden="true" sx={{ borderRadius: 4 }} />
      </>;
      return go ? (
        <ButtonBase component={Link} key={item.label} to={go(item.filter)} onClick={clearSearch}
          sx={{ display: 'block', textAlign: 'left', px: 1, py: 0.75, borderRadius: 1, '&:hover': { bgcolor: 'primary.lighter' } }}>
          {contents}
        </ButtonBase>
      ) : <Box key={item.label} sx={{ px: 1, py: 0.75 }}>{contents}</Box>;
    })}
  </Stack>;
}

export default function Dashboard() {
  const { user, data, loading, load, sourceError, setQuery } = useWorkspace();
  const teacher = user?.role === 'TEACHER';
  const tracking = canUse(user, 'tracking');
  const finance = canUse(user, 'students') && !teacher;
  const attention = canUse(user, 'attention');
  const { students } = useTracking();
  const [year, setYear] = useState('');
  const [batch, setBatch] = useState('');
  const [stage, setStage] = useState<Stage>('education');
  const [target, setTarget] = useState<'readinessOjt' | 'readinessPlacement'>('readinessOjt');
  const navigate = useNavigate();
  const scope = useMemo<Params>(() => {
    const active: Params = {};
    if (year) active.year = year;
    if (batch) active.batch = batch;
    return active;
  }, [year, batch]);
  const current = useMemo(() => selectStudents(students, new URLSearchParams(scope)), [students, scope]);
  const go = useCallback((params: Params) => trackingPath({ ...scope, ...params }), [scope]);
  const clearSearch = useCallback(() => setQuery(''), [setQuery]);
  const selectYear = useCallback((value: string) => {
    clearSearch();
    navigate(go({ year: value }));
  }, [clearSearch, navigate, go]);
  const initialLoading = loading && !data.fetchedAt;
  const metrics = useMemo(() => metricsFor(current, Boolean(data.fetchedAt)), [current, data.fetchedAt]);
  const distributions = useMemo(() => cards.map(card => {
    const counts = statusDistribution(current, card.key).filter(item => !card.knownOnly || item.label !== noData);
    return { ...card, counts, total: counts.reduce((sum, item) => sum + item.count, 0) };
  }), [current]);
  const yearSeries = useMemo(() => statusDistribution(current, 'year')
    .filter(item => item.label !== noData)
    .sort((a, b) => a.label.localeCompare(b.label, 'id', { numeric: true }))
    .map(({ label, count }) => [label, count] as [string, number]), [current]);
  const journey = useMemo(() => journeyDistribution(current, stage).map(item => ({
    ...item, filter: { stage, phase: item.phase },
  })), [current, stage]);
  const readiness = useMemo(() => statusDistribution(current, target).map(item => ({
    ...item, filter: { [target]: item.label },
  })), [current, target]);
  const docs = useMemo(() => statusDistribution(current, 'document').map(item => ({ ...item, filter: { document: item.label } })), [current]);
  const documented = docs.filter(item => ['Lengkap', 'Belum lengkap'].includes(item.label)).reduce((sum, item) => sum + item.count, 0);
  const complete = docs.find(item => item.label === 'Lengkap')?.count ?? 0;

  return <>
    <PageHeading title={teacher ? 'School Dashboard' : 'Ringkasan'} description={teacher ? user.schoolName : 'Pantau perjalanan siswa sesuai akses Anda.'}
      action={<RefreshButton busy={loading} onRefresh={() => void load(true)} />} />
    {sourceError && !data.fetchedAt ? <Panel title="Monitoring siswa"><EmptyState title="Data monitoring belum dapat dimuat" /></Panel> : (
      <Stack spacing={3}>
        <Box sx={{ display: 'grid', gap: 1.5, alignItems: 'center',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 210px) minmax(0, 210px) auto' } }}>
          <FilterSelect label="Tahun" value={year} options={choices(students.map(row => row.year))} onChange={setYear} />
          <FilterSelect label="Batch" value={batch} options={choices(students.map(row => row.batch))} onChange={setBatch} />
          {(year || batch) && <Button sx={{ justifySelf: 'start' }} onClick={() => { setYear(''); setBatch(''); }}>Reset filter</Button>}
        </Box>
        <Panel title="Ringkasan perkembangan" action={
          tracking && <Button component={Link} to={go({})} onClick={clearSearch} variant="outlined">Buka Student Tracking</Button>
        }>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' } }}>
            {metrics.filter(item => (finance || !item.filter?.finance) && (attention || !item.filter?.attention))
              .map(item => tracking && item.filter && data.fetchedAt ? (
              <ButtonBase key={item.label} component={Link} to={go(item.filter)} onClick={clearSearch}
                sx={{ display: 'block', textAlign: 'left', borderRadius: 4, '&:hover .MuiCard-root': { boxShadow: 2 } }}>
                <SaleCard item={item} loading={initialLoading} />
              </ButtonBase>
            ) : <SaleCard key={item.label} item={item} loading={initialLoading} />)}
          </Box>
        </Panel>
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
          <Panel title="Distribusi Student Journey"
            description="Pilih tahap untuk melihat distribusi statusnya.">
            <Stack spacing={1.5}>
              <FilterSelect label="Tahap" value={stages[stage]} options={Object.values(stages)} allLabel={null}
                onChange={value => setStage(stageKeys.find(key => stages[key] === value) ?? 'education')} />
              <Bars items={journey} total={current.length} go={tracking ? go : undefined} clearSearch={clearSearch} loading={initialLoading} />
            </Stack>
          </Panel>
          <Panel title="Kelengkapan dokumen" description="Rasio dihitung dari profil dengan status Lengkap atau Belum Lengkap.">
            {documented > 0 && (
              <Typography variant="h3" sx={{ mb: 1 }}>
                {(100 * complete / documented).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
                <Typography component="span" variant="subtitle2" sx={{ ml: 1 }}>{number(complete)} dari {number(documented)} profil</Typography>
              </Typography>
            )}
            <Bars items={docs} total={current.length} go={tracking ? go : undefined} clearSearch={clearSearch} loading={initialLoading} />
          </Panel>
          {distributions.filter(chart => finance || chart.key !== 'finance').map(chart => (
            <Panel key={chart.key} title={chart.title} description={chart.counts.length > 6 ? '6 kategori terbanyak' : undefined}>
              <Bars items={chart.counts.slice(0, 6).map(item => ({ ...item, filter: { [chart.key]: item.label } }))}
                total={chart.total} go={tracking ? go : undefined} clearSearch={clearSearch} loading={initialLoading} />
              {tracking && chart.counts.length > 6 && <Button size="small" component={Link} to={go({})} onClick={clearSearch}>Lihat semua di daftar</Button>}
            </Panel>
          ))}
          <Panel title="Distribusi kesiapan">
            <Stack spacing={1.5}>
              <FilterSelect label="Kesiapan untuk" value={target === 'readinessOjt' ? 'OJT' : 'Placement'} options={['OJT', 'Placement']} allLabel={null}
                onChange={value => setTarget(value === 'Placement' ? 'readinessPlacement' : 'readinessOjt')} />
              <Bars items={readiness} total={current.length} go={tracking ? go : undefined} clearSearch={clearSearch} loading={initialLoading} />
              <Typography variant="subtitle2" color="text.secondary">Tanpa status atau aturan yang terkonfirmasi, kesiapan ditampilkan sebagai belum diketahui.</Typography>
            </Stack>
          </Panel>
          <Panel title="Siswa per tahun">
            {initialLoading ? <Skeleton variant="rounded" height={180} /> : yearSeries.length ? <>
              <TotalRevenueChart title="Profil siswa per tahun" data={yearSeries} onSelect={tracking ? selectYear : undefined} />
              {tracking && <Stack direction="row" gap={0.5} flexWrap="wrap">
                {yearSeries.map(([value]) => <Button size="small" component={Link} key={value} to={go({ year: value })} onClick={clearSearch}>{value}</Button>)}
              </Stack>}
            </> : <Typography variant="subtitle2">Belum ada data tahun pada pilihan ini.</Typography>}
          </Panel>
          {attention && <Panel title="Tindak lanjut siswa" action={
            <Button component={Link} to={{ pathname: paths.attention, search: new URLSearchParams(scope).toString() }} onClick={clearSearch}>Lihat daftar</Button>
          }>
            <Alert severity="info">Urutan tindak lanjut memakai tanggal kedaluwarsa yang jelas, verifikasi data, dan status tercatat. Temuan ini membantu peninjauan operasional.</Alert>
          </Panel>}
        </Box>
      </Stack>
    )}
  </>;
}
