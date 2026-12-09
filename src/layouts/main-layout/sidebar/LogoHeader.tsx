import { Stack, Typography } from '@mui/material';
import type { SxProps, Theme } from '@mui/material';
import { Link } from 'react-router-dom';
import Logo from 'components/icons/Logo';

const LogoHeader = ({ sx, onNavigate, home = '/', compact = false }: {
  sx?: SxProps<Theme>; onNavigate?: () => void; home?: string; compact?: boolean;
}) => (
  <Stack direction="row" alignItems="center" columnGap={1.25} component={Link} to={home} onClick={onNavigate}
    aria-label={compact ? 'Beranda SIDUPER' : undefined}
    sx={[{ color: 'primary.darker', textDecoration: 'none' }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}>
    <Logo sx={{ fontSize: { xs: 42, lg: 56 } }} />
    {!compact && <Typography variant="h2" component="span">SIDUPER</Typography>}
  </Stack>
);

export default LogoHeader;
