import { Stack, Typography } from '@mui/material';
import type { SxProps, Theme } from '@mui/material';
import { Link } from 'react-router-dom';
import Logo from 'components/icons/Logo';

const LogoHeader = ({ sx, onNavigate }: { sx?: SxProps<Theme>; onNavigate?: () => void }) => (
  <Stack direction="row" alignItems="center" columnGap={2} component={Link} to="/" onClick={onNavigate}
    sx={[{ color: 'primary.darker', textDecoration: 'none' }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}>
    <Logo sx={{ fontSize: { xs: 42, lg: 56 } }} />
    <Typography variant="h2" component="span">SIDUPER</Typography>
  </Stack>
);

export default LogoHeader;
