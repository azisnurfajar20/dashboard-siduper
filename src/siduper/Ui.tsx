import { Box, Breadcrumbs, Button, Chip, CircularProgress, Link, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import type { GridColDef, GridValidRowModel } from '@mui/x-data-grid';
import type { PropsWithChildren, ReactNode } from 'react';
import { Link as RouterLink, matchPath, useLocation } from 'react-router-dom';
import IconifyIcon from 'components/base/IconifyIcon';
import CustomPagination from 'components/common/CustomPagination';
import { findNavigationItem, groupFor, navigationGroups } from 'routes/sitemap';
import { landing } from './access';
import { useWorkspace } from './Workspace';

export function PageHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  const { user } = useWorkspace();
  const { pathname } = useLocation();
  const item = findNavigationItem(pathname);
  const group = item && navigationGroups.find(section => section.id === groupFor(item, user?.role));
  const detail = item?.detailPath && matchPath(item.detailPath, pathname);
  return (
    <Stack spacing={1.5} sx={{ mb: 3 }}>
      <Breadcrumbs aria-label="Breadcrumb">
        <Link component={RouterLink} to={landing(user)} underline="hover">SIDUPER</Link>
        {group && <Typography component="span" variant="subtitle2" color="text.secondary">{group.name}</Typography>}
        {detail && item && <Link component={RouterLink} to={item.path} underline="hover">{item.name}</Link>}
        <Typography component="span" aria-current="page" variant="subtitle2" color="primary.darker">{detail ? title : item?.name ?? title}</Typography>
      </Breadcrumbs>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} alignItems={{ xs: 'flex-start', sm: 'center' }} justifyContent="space-between">
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h1" variant="h2" color="primary.darker">{title}</Typography>
          {description && <Typography variant="subtitle2" sx={{ mt: 0.5 }}>{description}</Typography>}
        </Box>
        {action}
      </Stack>
    </Stack>
  );
}

export function Panel({ title, description, action, children }: PropsWithChildren<{ title: string; description?: string; action?: ReactNode }>) {
  return (
    <Paper component="section" sx={{ p: { xs: 2, sm: 3 }, minWidth: 0 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }} gap={1.5} sx={{ mb: 2 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" variant="h4" color="primary.darker">{title}</Typography>
          {description && <Typography variant="subtitle2">{description}</Typography>}
        </Box>
        {action}
      </Stack>
      {children}
    </Paper>
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <Stack alignItems="center" justifyContent="center" textAlign="center" spacing={1} sx={{ minHeight: 160, p: 2 }}>
      <Box sx={{ color: 'primary.main', bgcolor: 'secondary.lighter', borderRadius: 3, p: 1.25, display: 'flex' }}>
        <IconifyIcon icon="mdi:tray" fontSize={26} />
      </Box>
      <Typography variant="h6" color="primary.darker">{title}</Typography>
      {description && <Typography variant="subtitle2">{description}</Typography>}
    </Stack>
  );
}

export function TableLoading() {
  return <Stack spacing={1} role="status" aria-label="Memuat data">{[0, 1, 2].map(row => <Skeleton key={row} variant="rounded" height={42} />)}</Stack>;
}

export function RecordGrid<T extends GridValidRowModel>({ rows, columns, label, loading, unavailable, filtered }: {
  rows: T[]; columns: GridColDef<T>[]; label: string; loading?: boolean; unavailable?: boolean; filtered?: boolean;
}) {
  if (loading) return <TableLoading />;
  if (unavailable) return <EmptyState title="Catatan belum dapat dimuat" description="Coba muat ulang data dari pemberitahuan koneksi." />;
  if (!rows.length) return <EmptyState title={filtered ? 'Tidak ada hasil' : 'Belum ada catatan'}
    description={filtered ? 'Coba ganti kata kunci atau filter.' : 'Catatan akan tampil setelah tersedia di Google Sheets.'} />;
  return (
    <Box sx={{ width: '100%', minWidth: 0 }}>
      <DataGrid rows={rows} columns={columns} autoHeight rowHeight={56}
        columnHeaderHeight={52} hideFooter={false} hideFooterSelectedRowCount pageSizeOptions={[10]}
        initialState={{ pagination: { paginationModel: { page: 0, pageSize: 10 } } }}
        slots={{ pagination: CustomPagination }} slotProps={{ main: { 'aria-label': label } }}
        sx={{
          '& .MuiDataGrid-cell:focus-within, & .MuiDataGrid-columnHeader:focus-within': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
          '& .MuiDataGrid-columnHeaderTitle': { whiteSpace: 'normal', lineHeight: 1.25, overflowWrap: 'anywhere' },
          '& .MuiDataGrid-footerContainer': { px: 1, py: 1 },
        }}
      />
    </Box>
  );
}

const statusColors = new Map<string, 'success' | 'warning' | 'error' | 'info'>([
  ['lulus', 'success'],
  ['lunas', 'success'],
  ['ada', 'success'],
  ['lengkap', 'success'],
  ['diterima', 'success'],
  ['selesai', 'success'],
  ['on working', 'success'],
  ['aktif', 'success'],
  ['belum lulus', 'warning'],
  ['belum lunas', 'warning'],
  ['belum ada', 'warning'],
  ['belum lengkap', 'warning'],
  ['belum dijadwalkan', 'warning'],
  ['not yet working', 'warning'],
  ['tertunda', 'warning'],
  ['tidak lulus', 'error'],
  ['ditolak', 'error'],
  ['tidak aktif', 'error'],
  ['dalam proses', 'info'],
  ['berjalan', 'info'],
]);

export function StatusBadge({ value }: { value: string }) {
  const key = value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id');
  if (!key || key === '-' || key === '—') return <>—</>;
  return <Chip size="small" label={value} title={value} color={statusColors.get(key) ?? 'default'} />;
}

export function RefreshButton({ busy, onRefresh }: { busy: boolean; onRefresh: () => void }) {
  return <Button variant="outlined" disabled={busy} aria-busy={busy}
    startIcon={busy ? <CircularProgress color="inherit" size={16} /> : <IconifyIcon icon="mdi:refresh" />} onClick={onRefresh}>
    {busy ? 'Memuat…' : 'Perbarui data'}
  </Button>;
}
