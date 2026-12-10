import * as echarts from 'echarts/core';
import { AriaComponent, GridComponent, TooltipComponent } from 'echarts/components';
import { BarChart } from 'echarts/charts';
import { CanvasRenderer } from 'echarts/renderers';
import { Box, Card, CardContent, Skeleton, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TableSortLabel, Typography } from '@mui/material';
import { useMemo, useState } from 'react';
import IconifyIcon from 'components/base/IconifyIcon';
import ReactEchart from 'components/base/ReactEhart';
import { percentage, programs } from './dashboard-model';
import type { ProgramCounts, YearCounts } from './dashboard-model';

echarts.use([AriaComponent, GridComponent, TooltipComponent, BarChart, CanvasRenderer]);

const cardBackground: Record<string, string> = {
  service: '#EAF2FC', product: '#F9EAF3', housekeeping: '#E7F8FA', barista: '#FFF0E6', pastry: '#FFF6DE',
};
const number = (value: number) => value.toLocaleString('id-ID');

export function ProgramSummary({ counts, loading, available }: {
  counts: ProgramCounts; loading: boolean; available: boolean;
}) {
  return <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: {
    xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))',
  } }}>
    {programs.map(program => <Card key={program.id} sx={{ bgcolor: cardBackground[program.id], borderRadius: 3, minWidth: 0, height: '100%' }}>
      <CardContent sx={{ p: { xs: 1.75, sm: 2.25 }, '&:last-child': { pb: { xs: 1.75, sm: 2.25 } } }}>
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1.5, minHeight: 42 }}>
          <Box sx={{ flex: '0 0 auto', width: 38, height: 38, borderRadius: 2, bgcolor: program.color,
            color: 'common.white', display: 'grid', placeItems: 'center' }}>
            <IconifyIcon icon={program.icon} sx={{ fontSize: 21 }} />
          </Box>
          <Typography variant="subtitle2" sx={{ color: '#173B5E', fontWeight: 600, lineHeight: 1.3, overflowWrap: 'normal' }}>
            {program.label}
          </Typography>
        </Stack>
        <Typography component="p" variant="h3" sx={{ color: program.color, lineHeight: 1.1 }}>
          {loading ? <Skeleton width={56} /> : available ? number(counts[program.id]) : '—'}
        </Typography>
        <Typography variant="caption" sx={{ color: '#536B82' }}>Jumlah siswa</Typography>
      </CardContent>
    </Card>)}
  </Box>;
}

export function GroupedProgramChart({ years, counts, loading, available }: {
  years: string[]; counts: YearCounts; loading: boolean; available: boolean;
}) {
  const series = useMemo(() => programs.map(program => ({
    name: program.label,
    type: 'bar' as const,
    data: years.map(year => counts[year]?.[program.id] ?? 0),
    barMaxWidth: 26,
    label: { show: true, position: 'top' as const, color: '#31465A', fontSize: 10,
      formatter: (params: { value: number }) => params.value ? String(params.value) : '' },
    itemStyle: { color: program.color, borderRadius: [4, 4, 0, 0] },
    emphasis: { focus: 'series' as const },
  })), [years, counts]);
  const option = useMemo(() => ({
    aria: { enabled: true, label: { description: `Jumlah siswa per tahun angkatan dan program. ${years.join(', ')}` } },
    animation: false,
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { top: 18, right: 18, bottom: years.length > 8 ? 58 : 38, left: 58, containLabel: true },
    xAxis: { type: 'category', data: years, axisTick: { show: false }, axisLine: { lineStyle: { color: '#CFD8E3' } },
      axisLabel: { color: '#536B82', hideOverlap: true, rotate: years.length > 8 ? 28 : 0, margin: 12 } },
    yAxis: { type: 'value', name: 'Jumlah siswa', nameLocation: 'middle', nameGap: 42, minInterval: 1,
      axisLabel: { color: '#536B82' }, splitLine: { lineStyle: { color: '#E7EDF3' } } },
    series,
  }), [series, years]);

  if (loading) return <Skeleton variant="rounded" height={350} />;
  if (!available) return <Typography color="text.secondary">Kolom program pendidikan atau tahun angkatan belum tersedia.</Typography>;
  if (!years.length) return <Typography color="text.secondary">Belum ada data angkatan pada filter yang dipilih.</Typography>;
  return <Stack spacing={0.75}>
    <Box role="list" aria-label="Legenda program pendidikan" sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.5, rowGap: 0.75 }}>
      {programs.map(program => <Box key={program.id} role="listitem" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6 }}>
        <Box aria-hidden="true" sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: program.color, flex: '0 0 auto' }} />
        <Typography variant="caption" sx={{ color: '#42566A' }}>{program.label}</Typography>
      </Box>)}
    </Box>
    <ReactEchart echarts={echarts} option={option} style={{ height: 'clamp(300px, 36vw, 390px)', width: '100%' }} />
  </Stack>;
}

export function StudentFlow({ total, ojtPlaced, employed, period, loading, ojtAvailable, employedAvailable,
  ojtAccess, employmentAccess, linkIssues }: {
  total: number; ojtPlaced: number; employed: number; period: string; loading: boolean;
  ojtAvailable: boolean; employedAvailable: boolean; ojtAccess: boolean; employmentAccess: boolean; linkIssues: number;
}) {
  const value = (item: number, visible: boolean) => loading ? <Skeleton width={76} sx={{ bgcolor: 'rgba(255,255,255,.25)' }} />
    : visible ? number(item) : '—';
  return <Stack spacing={2}>
    <Typography variant="subtitle2" color="text.secondary">Periode: {loading ? 'Memuat…' : period}</Typography>
    <Box sx={{ display: 'grid', alignItems: 'stretch', gap: 1.25, gridTemplateColumns: {
      xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr)',
    } }}>
      <FlowStat title="Jumlah Siswa" value={value(total, true)} subtitle="Seluruh profil pada filter ini" background="#073A70" color="#FFFFFF" />
      <Box sx={{ display: 'grid', placeItems: 'center', color: 'primary.main', transform: { xs: 'rotate(90deg)', lg: 'none' } }}>
        <IconifyIcon icon="mdi:arrow-right" sx={{ fontSize: 25 }} />
      </Box>
      <FlowStat title="Penempatan OJT" value={value(ojtPlaced, ojtAvailable && ojtAccess)}
        subtitle={`${ojtAvailable && ojtAccess ? percentage(ojtPlaced, total) : '—'} siswa memiliki lokasi/penempatan OJT`}
        background="#EDF6FC" color="#145A8D" outlined />
      <Box sx={{ display: 'grid', placeItems: 'center', color: 'primary.main', transform: { xs: 'rotate(90deg)', lg: 'none' } }}>
        <IconifyIcon icon="mdi:arrow-right" sx={{ fontSize: 25 }} />
      </Box>
      <FlowStat title="Serapan Kerja" value={value(employed, employedAvailable && employmentAccess)}
        subtitle={`${employedAvailable && employmentAccess ? percentage(employed, total) : '—'} siswa tercatat sudah bekerja`}
        background="#E5F5F3" color="#087F78" />
    </Box>
    {!loading && (!ojtAccess || !employmentAccess) && <Typography variant="caption" color="text.secondary">
      {!ojtAccess && !employmentAccess ? 'Ringkasan OJT dan placement tidak tersedia untuk akses akun ini.'
        : !ojtAccess ? 'Ringkasan OJT tidak tersedia untuk akses akun ini.' : 'Ringkasan placement tidak tersedia untuk akses akun ini.'}
    </Typography>}
    {!loading && ojtAccess && employmentAccess && (!ojtAvailable || !employedAvailable) && <Typography variant="caption" color="text.secondary">
      {!ojtAvailable && !employedAvailable ? 'Kolom lokasi/penempatan OJT dan status placement tidak tersedia.'
        : !ojtAvailable ? 'Kolom lokasi/penempatan OJT tidak tersedia.' : 'Kolom Status Placement tidak tersedia.'}
    </Typography>}
    {!loading && ojtAccess && employmentAccess && linkIssues > 0 && <Typography variant="caption" color="warning.dark">
      {number(linkIssues)} catatan OJT/Placement belum cocok dengan profil dan tidak masuk hitungan; verifikasi nomor serta nama pada Student Tracking.
    </Typography>}
    <Typography variant="caption" color="text.secondary">
      Setiap profil dihitung satu kali. Penempatan OJT memakai kolom lokasi/penempatan yang terisi; serapan kerja memakai status “On Working” atau “Sudah bekerja”.
    </Typography>
  </Stack>;
}

function FlowStat({ title, value, subtitle, background, color, outlined = false }: {
  title: string; value: React.ReactNode; subtitle: string; background: string; color: string; outlined?: boolean;
}) {
  return <Box sx={{ borderRadius: 2.5, px: 2, py: 1.75, minWidth: 0, minHeight: 132, bgcolor: background, color,
    border: outlined ? '1px dashed #69A7D5' : '1px solid transparent', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
    <Typography variant="subtitle2" sx={{ color, fontWeight: 700 }}>{title}</Typography>
    <Typography component="p" variant="h2" sx={{ color, my: 0.5 }}>{value}</Typography>
    <Typography variant="caption" sx={{ color, opacity: 0.86, lineHeight: 1.35 }}>{subtitle}</Typography>
  </Box>;
}

export function AreaTable({ rows, loading }: { rows: { area: string; count: number }[]; loading: boolean }) {
  const [sort, setSort] = useState<{ key: 'area' | 'count'; direction: 'asc' | 'desc' }>({ key: 'count', direction: 'desc' });
  const sortedRows = useMemo(() => [...rows].sort((a, b) => {
    const compared = sort.key === 'count' ? a.count - b.count : a.area.localeCompare(b.area, 'id');
    return sort.direction === 'asc' ? compared : -compared;
  }), [rows, sort]);
  const changeSort = (key: 'area' | 'count') => setSort(current => ({
    key, direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc',
  }));

  return <TableContainer sx={{ maxHeight: 390, border: '1px solid #E1E8EF', borderRadius: 2 }}>
    <Table stickyHeader size="small" aria-label="Distribusi asal daerah siswa">
      <TableHead><TableRow>
        {(['area', 'count'] as const).map(key => <TableCell key={key} sortDirection={sort.key === key ? sort.direction : false}
          sx={{ bgcolor: 'primary.main', color: 'common.white', fontWeight: 700, whiteSpace: 'normal',
            width: key === 'area' ? '58%' : '42%', minWidth: key === 'count' ? 96 : 0, px: 1 }}>
          <TableSortLabel active={sort.key === key} direction={sort.key === key ? sort.direction : 'asc'}
            aria-label={`Urutkan berdasarkan ${key === 'area' ? 'asal daerah' : 'jumlah siswa'}`}
            onClick={() => changeSort(key)} sx={{ color: 'common.white', whiteSpace: 'normal', lineHeight: 1.2,
              '&.Mui-active': { color: 'common.white' },
              '& .MuiTableSortLabel-icon': { color: 'common.white !important' } }}>
            {key === 'area' ? 'Asal Daerah' : <>Jumlah<br />Siswa</>}
          </TableSortLabel>
        </TableCell>)}
      </TableRow></TableHead>
      <TableBody>
        {loading ? [0, 1, 2, 3].map(row => <TableRow key={row}><TableCell colSpan={2}><Skeleton /></TableCell></TableRow>)
          : sortedRows.length ? sortedRows.map(row => <TableRow key={row.area} hover>
            <TableCell sx={{ maxWidth: 190, overflowWrap: 'anywhere' }}>{row.area}</TableCell>
            <TableCell align="right">{number(row.count)}</TableCell>
          </TableRow>)
            : <TableRow><TableCell colSpan={2}><Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
              Belum ada data asal daerah.
            </Typography></TableCell></TableRow>}
      </TableBody>
    </Table>
  </TableContainer>;
}
