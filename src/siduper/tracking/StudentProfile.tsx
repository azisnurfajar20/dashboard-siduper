import {
  Alert, Box, Button, Chip, Divider, GlobalStyles, LinearProgress, List, ListItem,
  Skeleton, Stack, Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import paths from 'routes/paths';
import IconifyIcon from 'components/base/IconifyIcon';
import { api, documentLink, tabs } from '../data';
import type { SheetData } from '../data';
import { allowsRoute, canUse } from '../access';
import { EmptyState, PageHeading, Panel, StatusBadge, TableLoading } from '../Ui';
import { useWorkspace } from '../Workspace';
import { buildTracking, expiryWindow, field, issueLabels, noData, stages, stageStates } from './model';
import type { Stage, StageState, TrackedStudent } from './model';
import { useTracking } from './useTracking';

type Entry = [label: string, value: string];
const stageColors = {
  completed: 'success', inProgress: 'info', pending: 'warning', blocked: 'error',
  notApplicable: 'default', unknown: 'default',
} as const;
const statusColor = (state: StageState) => stageColors[state];
const detailLayout = {
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
  columnGap: 3, rowGap: 1.75,
};

function Details({ entries, optional = [] }: { entries: Entry[]; optional?: Entry[] }) {
  return (
    <Box component="dl" sx={{ ...detailLayout, m: 0, overflowWrap: 'anywhere' }}>
      {[...entries, ...optional.filter(([, value]) => value)].map(([label, value]) => (
        <Box key={label} sx={{ minWidth: 0 }}>
          <Typography component="dt" variant="subtitle2" color="text.secondary">{label}</Typography>
          <Typography component="dd" variant="body1" sx={{ m: 0 }}>{value || noData}</Typography>
        </Box>
      ))}
    </Box>
  );
}

function StudentPhoto({ src, name }: { src?: string; name: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>(src ? 'loading' : 'unavailable');
  return <Box sx={{
    width: '100%', aspectRatio: '3 / 4', position: 'relative', overflow: 'hidden',
    border: 1, borderColor: 'divider', borderRadius: '8px', bgcolor: 'primary.lighter',
    display: 'grid', placeItems: 'center',
  }}>
    {state === 'loading' && <Skeleton variant="rectangular" animation="wave" aria-hidden="true"
      sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />}
    {state === 'unavailable' ? <Stack alignItems="center" spacing={0.4} sx={{ p: 0.75, textAlign: 'center', color: 'primary.darker' }}>
      <IconifyIcon icon="mdi:account-outline" fontSize={30} />
      <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.35 }}>Foto tidak tersedia</Typography>
    </Stack> : <Box component="img" src={src} alt={name ? `Foto ${name}` : 'Foto siswa'}
      aria-hidden={state !== 'ready'} decoding="async" referrerPolicy="no-referrer"
      onLoad={() => setState('ready')} onError={() => setState('unavailable')}
      sx={{
        position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain',
        visibility: state === 'ready' ? 'visible' : 'hidden',
      }} />}
  </Box>;
}

function Identity({ student, onPrint, teacher, photoSrc }: {
  student: TrackedStudent; onPrint?: () => void; teacher: boolean; photoSrc?: string;
}) {
  const entries: Entry[] = teacher
    ? [['Asal sekolah', student.school]]
    : [['Nomor siswa', student.no], ['No. Induk', student.enrollment]];
  const optional: Entry[] = [['Program pendidikan', student.program], ['Angkatan', student.year], ['Batch', student.batch]];
  return <Panel title="Identitas siswa" action={
    onPrint && <Button data-no-print variant="outlined" onClick={onPrint}>
      Cetak / simpan PDF
    </Button>
  }>
    <Box sx={{
      display: 'grid', alignItems: 'start', gap: { xs: 2, sm: 3 },
      gridTemplateColumns: { xs: '96px minmax(0, 1fr)', sm: '120px minmax(0, 1fr)', md: '150px minmax(0, 1fr)' },
    }}>
      <StudentPhoto key={photoSrc ?? 'unavailable'} src={photoSrc} name={student.name} />
      <Stack spacing={{ xs: 1, sm: 1.5 }} sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <Typography variant="h3" component="h2" sx={{ fontSize: { xs: '1.125rem', sm: '1.5rem', md: '1.75rem' } }}>
          {student.name || noData}
        </Typography>
        <Details entries={entries} optional={optional} />
      </Stack>
    </Box>
  </Panel>;
}

function Summary({ student, teacher }: { student: TrackedStudent; teacher: boolean }) {
  const statuses: Entry[] = [
    ['Kelulusan', student.graduation], ['Keuangan', student.finance], ['Dokumen', student.documents.status],
    ['OJT', student.ojtStatus], ['Placement', student.placementStatus],
  ];
  return <Panel title="Ringkasan status">
    <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))' } }}>
      {statuses.filter(([label]) => !teacher || label !== 'Keuangan').map(([label, value]) => (
        <Box key={label} sx={{ minWidth: 0, border: 1, borderColor: 'divider', borderRadius: 2, p: 1.25 }}>
          <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.75 }}>{label}</Typography>
          <StatusBadge value={value || noData} />
          {label === 'Dokumen' && student.documents.progress !== undefined && (
            <Typography variant="caption" display="block">{student.documents.progress}% dokumen wajib tersedia</Typography>
          )}
        </Box>
      ))}
    </Box>
    <Divider sx={{ my: 2 }} />
    <Box sx={detailLayout}>
      {([
        ['Kesiapan OJT', student.readiness.ojt],
        ['Kesiapan placement', student.readiness.placement],
      ] as const).map(([label, readiness]) => (
        <Stack key={label} spacing={0.5} alignItems="flex-start">
          <Typography variant="h6">{label}</Typography>
          <StatusBadge value={readiness.label} />
          <Typography variant="subtitle2">{readiness.reason}</Typography>
        </Stack>
      ))}
    </Box>
    {!!student.attention.length && <Typography variant="subtitle2" sx={{ mt: 2 }}>
      Tindak lanjut utama: {student.attention[0].next}
    </Typography>}
  </Panel>;
}

function Journey({ student }: { student: TrackedStudent }) {
  return <Panel title="Student Journey" description="Setiap tahap dipantau dari catatannya sendiri dan dapat berjalan bersamaan.">
    <Box component="ol" sx={{
      m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 1.25,
      gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(5, minmax(0, 1fr))' },
    }}>
      {(Object.keys(stages) as Stage[]).map(key => {
        const step = student.journey[key];
        return <Box component="li" key={key} sx={{ p: 1.5, borderRadius: 2, bgcolor: 'primary.lighter', overflowWrap: 'anywhere' }}>
          <Typography variant="h6" sx={{ mb: 0.5 }}>{stages[key]}</Typography>
          <Chip size="small" label={stageStates[step.state]} color={statusColor(step.state)} />
          <Typography variant="subtitle2" sx={{ mt: 0.75 }}>{step.evidence}</Typography>
        </Box>;
      })}
    </Box>
  </Panel>;
}

function Documents({ documents }: { documents: TrackedStudent['documents'] }) {
  const uri = documentLink(documents.file);
  return <Panel title="Document Tracking"
    description={documents.sourceStatus ? `Status di Sheet: ${documents.sourceStatus}` : 'Status dokumen belum tercatat di Sheet.'}
    action={uri && <Button data-no-print component="a" href={uri} target="_blank" rel="noopener noreferrer" variant="outlined">Buka dokumen</Button>}>
    {documents.progress !== undefined ? (
      <Stack spacing={0.75} sx={{ mb: 2 }}>
        <Typography variant="subtitle2">{documents.completed} dari {documents.required} dokumen wajib tersedia · {documents.progress}%</Typography>
        <LinearProgress variant="determinate" value={documents.progress} aria-label="Kelengkapan dokumen wajib" />
      </Stack>
    ) : (
      <Alert severity="info" sx={{ mb: 2 }}>{documents.requirementsKnown
        ? 'Tidak ada dokumen wajib pada profil ini.'
        : 'Persentase dokumen wajib belum tersedia karena kewajiban per dokumen belum tercatat.'}</Alert>
    )}
    <List disablePadding>
      {documents.items.map((item, index) => (
        <ListItem key={item.name} disableGutters divider={index < documents.items.length - 1} sx={{ py: 1, alignItems: 'flex-start' }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} justifyContent="space-between" sx={{ width: '100%', overflowWrap: 'anywhere' }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="h6">{item.name}</Typography>
              {item.required !== undefined && <Typography variant="caption" color="text.secondary">{item.required ? 'Wajib' : 'Tidak wajib'}</Typography>}
              {item.number && <Typography variant="subtitle2">Nomor: {item.number}</Typography>}
              {item.issued && <Typography variant="subtitle2">Terbit: {item.issued}</Typography>}
              {item.expiry && <Typography variant="subtitle2">Berlaku sampai: {item.expiry}</Typography>}
              {item.state === 'other' && item.value && <Typography variant="subtitle2">Status di Sheet: {item.value}</Typography>}
              {item.note && <Typography variant="subtitle2">{item.note}</Typography>}
            </Box>
            <Stack direction="row" gap={0.75} flexWrap="wrap" alignItems="flex-start" sx={{ minWidth: 0 }}>
              <StatusBadge value={item.label} />
              {item.required !== false && item.daysLeft !== undefined && item.daysLeft <= expiryWindow && (
                <Chip size="small" color={item.daysLeft < 0 ? 'error' : 'warning'} label={item.daysLeft < 0 ? 'Kedaluwarsa' : `${item.daysLeft} hari lagi`} />
              )}
            </Stack>
          </Stack>
        </ListItem>
      ))}
    </List>
    {documents.file && !uri && <Typography variant="subtitle2" sx={{ mt: 1.5, overflowWrap: 'anywhere' }}>File dokumen: {documents.file}</Typography>}
  </Panel>;
}

function ProfileContent({ student, onPrint, teacher, photoSrc }: {
  student: TrackedStudent; onPrint?: () => void; teacher: boolean; photoSrc?: string;
}) {
  const profile = student.profile, intake = student.linked[tabs.students];
  const ojt = student.linked[tabs.ojt], placement = student.linked[tabs.placement];
  const registration = field(intake, 'Timestamp');
  const fallback = (...headers: string[]) => field(profile, ...headers) || field(intake, ...headers);
  const owner = field(profile, 'Penanggung Jawab', 'PIC');
  const followUp = field(profile, 'Tindak Lanjut');
  return <Stack data-tracking-print spacing={3}>
    <Identity student={student} onPrint={onPrint} teacher={teacher} photoSrc={photoSrc} />
    <Summary student={student} teacher={teacher} />
    <Journey student={student} />
    <Panel title="Data Siswa">
      <Details entries={teacher ? [['Asal sekolah', student.school], ['Status kelulusan', student.graduation]] : [
        ['Asal sekolah', student.school], ['Tempat lahir', fallback('Tempat', 'Tempat Lahir')],
        ['Tanggal lahir', fallback('Tanggal Lahir')], ['Tinggi badan', fallback('Tinggi Badan')],
        ['Berat badan', fallback('Berat Badan')], ['Status kelulusan', student.graduation], ['Status keuangan', student.finance],
      ]} optional={[
        ['Jenis kelamin', fallback('Jenis Kelamin')], ['Usia di Sheet', fallback('Usia')], ['Asal daerah', field(profile, 'Asal Daerah')],
        ['Program pendidikan', student.program], ['Angkatan', student.year], ['Batch', student.batch],
        ['Status siswa di Sheet', student.studentStatus], ['No. handphone', fallback('No. Handphone')], ['English Grade', field(profile, 'English Grade')],
        ['Keterangan pendataan', field(intake, 'Keterangan')],
      ]} />
    </Panel>
    <Documents documents={student.documents} />
    <Panel title="On the Job Training">
      <Details entries={[
        ['Tempat OJT', student.ojtLocation], ['Negara', field(ojt, 'Negara')], ['Status OJT', student.ojtStatus],
      ]} optional={[
        ['Lokasi', field(ojt, 'Placement On The Job Training', 'Tempat OJT') ? field(ojt, 'Lokasi') : ''],
        ['Progres interview', field(ojt, 'Progress Interview')], ['Periode', field(ojt, 'Periode OJT')],
        ['Tahun', field(ojt, 'Tahun')], ['Departemen', field(ojt, 'Departemen')], ['Posisi', field(ojt, 'Posisi')],
        ['Tanggal mulai', field(ojt, 'Tanggal Mulai OJT', 'Tanggal Mulai')], ['Tanggal selesai', field(ojt, 'Tanggal Selesai OJT', 'Tanggal Selesai')],
        ['Durasi', field(ojt, 'Durasi')], ['Hasil evaluasi', field(ojt, 'Hasil Evaluasi')], ['Keterangan', field(ojt, 'Keterangan')],
      ]} />
    </Panel>
    <Panel title="Placement Tracking">
      <Details entries={[
        ['Perusahaan', student.company], ['Posisi pekerjaan', student.position], ['Negara', student.country], ['Status placement', student.placementStatus],
      ]} optional={[
        ['Hotel / kapal', field(placement, 'Nama Hotel atau Kapal', 'Nama Hotel', 'Nama Kapal')],
        ['Lokasi', field(placement, 'Location', 'Lokasi')], ['Periode', field(placement, 'Periode')],
        ['Progress interview', student.interview], ['Tanggal interview', field(placement, 'Tanggal Interview')],
        ['Hasil interview', field(placement, 'Hasil Interview')],
        ['Status keberangkatan', student.departure], ['Tanggal keberangkatan', field(placement, 'Tanggal Keberangkatan')],
        ['Mulai bekerja', field(placement, 'Tanggal Mulai Bekerja')], ['Keterangan', field(placement, 'Keterangan')],
      ]} />
    </Panel>
    {!teacher && <Panel title="Perlu tindak lanjut" description={student.attention.length ? `${student.attention.length} temuan` : undefined}>
      {student.attention.length ? (
        <Stack divider={<Divider />} spacing={1.5}>
          {student.attention.map((issue, i) => (
            <Box key={issue.kind + i} sx={{ overflowWrap: 'anywhere' }}>
              <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
                <Typography variant="h6">{issueLabels[issue.kind]}</Typography>
                <Chip size="small" label={issue.priority} color={issue.priority === 'Kedaluwarsa' ? 'error' : 'warning'} />
              </Stack>
              <Typography variant="subtitle2">{issue.evidence}</Typography>
              <Typography variant="subtitle2">{issue.next}</Typography>
            </Box>
          ))}
        </Stack>
      ) : <Typography variant="subtitle2">Tidak ada temuan berdasarkan data yang tersedia.</Typography>}
      {(owner || followUp) && <Box sx={{ mt: 2 }}><Details entries={[]} optional={[['Penanggung jawab', owner], ['Tindak lanjut tercatat', followUp]]} /></Box>}
    </Panel>}
    {!teacher && <Panel title="Riwayat aktivitas">
      {registration
        ? <Details entries={[[registration, 'Pendataan siswa']]} optional={[[ 'Petugas', field(intake, 'Petugas')], ['Keterangan', field(intake, 'Keterangan')]]} />
        : <Typography variant="subtitle2">Sumber data belum menyediakan riwayat aktivitas untuk profil ini.</Typography>}
    </Panel>}
  </Stack>;
}

const origins = [paths.tracking, paths.reports, paths.attention];

export default function StudentProfile() {
  const { user, data, loading, sourceError, authorizeExport, refreshAccess } = useWorkspace();
  const { byId } = useTracking();
  const { studentId } = useParams();
  const { state } = useLocation();
  const remote = user?.provider === 'supabase';
  const teacher = user?.role === 'TEACHER';
  const scope = user?.accessRevision;
  const [detail, setDetail] = useState<{ id: string; scope?: string; student?: TrackedStudent; error?: string }>();
  useEffect(() => {
    if (!remote || !studentId) return;
    let active = true;
    api<SheetData>('/api/students/' + encodeURIComponent(studentId)).then(response => {
      if (!active) return;
      if (response.viewer?.accessRevision !== scope) {
        setDetail({ id: studentId, scope, error: 'Cakupan akses berubah.' });
        void refreshAccess();
        return;
      }
      setDetail({ id: studentId, scope, student: buildTracking(response).students[0] });
    }).catch(error => {
      if (active) setDetail({ id: studentId, scope, error: error instanceof Error ? error.message : 'Profil belum dapat dimuat.' });
      void refreshAccess();
    });
    return () => { active = false; };
  }, [remote, studentId, scope, refreshAccess, data.scopeRevision]);
  const current = detail && detail.id === studentId && detail.scope === scope ? detail : undefined;
  const student = remote ? current?.student : studentId ? byId.get(studentId) : undefined;
  const photoSrc = studentId && student && !teacher && canUse(user, 'students') && Object.hasOwn(student.profile, 'Foto')
    ? '/api/students/' + encodeURIComponent(studentId) + '/photo' : undefined;
  const pending = remote ? !current : loading && !data.fetchedAt;
  const pathname = origins.includes(state?.returnPath) && allowsRoute(user, state.returnPath) ? state.returnPath : paths.tracking;
  const search = typeof state?.returnSearch === 'string' && state.returnSearch.startsWith('?') ? state.returnSearch : '';
  return <>
    <GlobalStyles styles={{
      '@media print': {
        'body:has([data-tracking-print]) header, body:has([data-tracking-print]) nav, body:has([data-tracking-print]) footer, body:has([data-tracking-print]) [data-no-print], body:has([data-tracking-print]) #main-content > .MuiToolbar-root': {
          display: 'none !important',
        },
        'body:has([data-tracking-print]) #main-content': { width: '100%', minHeight: 'auto', padding: 0, backgroundColor: '#fff' },
        '[data-tracking-print] .MuiPaper-root': { boxShadow: 'none', border: '1px solid #ddd' },
        '[data-tracking-print] h2, [data-tracking-print] li': { breakInside: 'avoid' },
      },
    }} />
    <Box data-no-print>
      <PageHeading title="Profil Siswa" description="Profil 360°" action={
        <Button component={Link} to={{ pathname, search }} variant="outlined">Kembali ke daftar</Button>
      } />
    </Box>
    {pending ? <TableLoading />
      : student && !(remote && sourceError) ? <ProfileContent key={studentId} student={student} teacher={teacher} photoSrc={photoSrc}
        onPrint={canUse(user, 'reports', 'export') && data.fetchedAt && !sourceError ? async () => {
          if (await authorizeExport()) window.print();
        } : undefined} />
      : <Panel title="Detail siswa"><EmptyState
        title={sourceError && !data.fetchedAt ? 'Profil belum dapat dimuat' : 'Profil tidak ditemukan'}
        description={current?.error || 'Periksa daftar siswa. Profil tanpa kunci unik tidak dapat dibuka melalui tautan detail.'} /></Panel>}
  </>;
}
