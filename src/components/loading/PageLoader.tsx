import { Box, LinearProgress, Stack } from '@mui/material';
import type { StackProps } from '@mui/material';

const PageLoader = (props: StackProps) => (
  <Stack justifyContent="center" alignItems="center" height="100vh" {...props}>
    <Box width={1 / 2}><LinearProgress aria-label="Memuat SIDUPER" /></Box>
  </Stack>
);

export default PageLoader;
