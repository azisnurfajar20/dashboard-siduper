import { AppBar, Box, IconButton, Stack, Toolbar, Typography } from '@mui/material';
import { Link, matchPath, useLocation, useNavigate } from 'react-router-dom';
import sitemap from 'routes/sitemap';
import paths from 'routes/paths';
import Logo from 'components/icons/Logo';
import IconifyIcon from 'components/base/IconifyIcon';
import Search from 'components/common/Search';
import { useWorkspace } from 'siduper/Workspace';
import ElevationScroll from './ElevationScroll';
import AccountDropdown from './AccountDropdown';
import Notification from './Notification';

const Topbar = ({ drawerWidth, mobileOpen, onHandleDrawerToggle }: { drawerWidth: number; mobileOpen: boolean; onHandleDrawerToggle: () => void }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { query, setQuery } = useWorkspace();
  const title = sitemap.find(item => item.path === pathname)?.name ??
    (matchPath(paths.studentProfile, pathname) ? 'Profil Siswa' : 'SIDUPER');
  return (
    <ElevationScroll>
      <AppBar position="fixed" sx={{ width: { lg: `calc(100% - ${drawerWidth}px)` } }}>
        <Toolbar sx={{ minHeight: { xs: 68, md: 92, xl: 120 }, gap: { xs: 1, md: 2, xl: 4 } }}>
          <IconButton aria-label="Buka navigasi" aria-controls="siduper-mobile-navigation" aria-expanded={mobileOpen}
            onClick={onHandleDrawerToggle} sx={{ display: { lg: 'none' } }}>
            <IconifyIcon icon="mdi:menu" fontSize={26} />
          </IconButton>
          <Box component={Link} to="/" aria-label="Ringkasan SIDUPER" sx={{ display: { xs: 'flex', lg: 'none' }, flexShrink: 0 }}>
            <Logo sx={{ fontSize: 36 }} />
          </Box>
          <Typography variant="h1" component="div" noWrap color="primary.darker"
            sx={{ fontSize: { xs: '1.05rem', sm: '1.5rem', xl: '2.25rem' }, flexShrink: { md: 0 }, minWidth: 0 }}>
            {title}
          </Typography>
          <Box component="form" role="search" onSubmit={event => {
            event.preventDefault();
            const hasStudentSearch = [paths.tracking, paths.attention, paths.reports, paths.students].includes(pathname);
            if (query.trim() && !hasStudentSearch) navigate(paths.tracking);
          }} sx={{ display: { xs: 'none', md: 'block' }, maxWidth: 550, minWidth: 0, flex: 1, mx: 'auto' }}>
            <Search value={query} onChange={event => setQuery(event.target.value)} aria-label="Cari siswa"
              submitLabel="Cari siswa" placeholder="Cari nama, nomor, sekolah, atau jurusan" />
          </Box>
          <Stack direction="row" alignItems="center" spacing={{ xs: 0.5, sm: 1.5 }} sx={{ ml: 'auto' }}>
            <Notification />
            <AccountDropdown />
          </Stack>
        </Toolbar>
      </AppBar>
    </ElevationScroll>
  );
};

export default Topbar;
