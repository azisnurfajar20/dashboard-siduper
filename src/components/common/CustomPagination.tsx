import { Typography, Stack, Pagination } from '@mui/material';
import { gridPageSelector, gridPageCountSelector, useGridSelector, gridPageSizeSelector, gridExpandedRowCountSelector, useGridApiContext } from '@mui/x-data-grid';

const CustomPagination = () => {
  const apiRef = useGridApiContext();
  const page = useGridSelector(apiRef, gridPageSelector);
  const pageCount = useGridSelector(apiRef, gridPageCountSelector);
  const pageSize = useGridSelector(apiRef, gridPageSizeSelector);
  const total = useGridSelector(apiRef, gridExpandedRowCountSelector);
  const from = total ? page * pageSize + 1 : 0;
  const to = Math.min((page + 1) * pageSize, total);
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} alignItems="center" justifyContent="flex-end" gap={{ xs: 1, sm: 3 }}
      sx={{ width: 1, flexWrap: 'wrap', '& .MuiPagination-ul': { justifyContent: 'center' } }}>
      <Typography variant="subtitle2" color="grey.600">{from}–{to} dari {total} catatan</Typography>
      {pageCount > 1 && <Pagination aria-label="Paginasi tabel" color="primary" size="small"
        count={pageCount} page={page + 1} siblingCount={0}
        getItemAriaLabel={(type, value) => {
          if (type === 'page') return 'Halaman ' + value;
          if (type === 'next') return 'Halaman berikutnya';
          if (type === 'previous') return 'Halaman sebelumnya';
          if (type === 'first') return 'Halaman pertama';
          if (type === 'last') return 'Halaman terakhir';
          return 'Halaman lainnya';
        }}
        onChange={(_, value) => apiRef.current.setPage(value - 1)} />}
    </Stack>
  );
};

export default CustomPagination;
