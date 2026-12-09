import { Box, Stack, Toolbar, useMediaQuery, useTheme } from '@mui/material';
import { useEffect, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { useLocation } from 'react-router-dom';
import VerticalNavbar from './sidebar/VerticalNavbar';
import Topbar from './topbar/Topbar';
import Footer from './footer/Footer';

const drawerWidth = 280;
const collapsedWidth = 72;

const MainLayout = ({ children }: PropsWithChildren) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const { pathname } = useLocation();
  const desktop = useMediaQuery(useTheme().breakpoints.up('lg'));
  const desktopWidth = compact ? collapsedWidth : drawerWidth;

  useEffect(() => { if (desktop) setMobileOpen(false); }, [desktop]);
  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <Stack direction="row">
      <Box component="a" href="#main-content" sx={{
        position: 'fixed', top: 8, left: 8, zIndex: 1500, p: 1, bgcolor: 'background.paper',
        transform: 'translateY(-150%)', '&:focus': { transform: 'none' },
      }}>Lewati ke konten</Box>
      <Topbar drawerWidth={desktopWidth} mobileOpen={mobileOpen && !desktop} onHandleDrawerToggle={() => setMobileOpen(open => !open)} />
      <VerticalNavbar drawerWidth={drawerWidth} desktopWidth={desktopWidth} compact={compact}
        onToggleCompact={() => setCompact(current => !current)} mobileOpen={mobileOpen && !desktop} onHandleDrawerClose={() => setMobileOpen(false)} />
      <Box id="main-content" tabIndex={-1} component="main" sx={{
        flexGrow: 1, minWidth: 0, minHeight: '100vh', bgcolor: 'background.default',
        width: { xs: '100%', lg: `calc(100% - ${desktopWidth}px)` },
        p: { xs: 2, sm: 4 }, outline: 'none',
      }}>
        <Toolbar sx={{ minHeight: { xs: 68, md: 92, xl: 120 } }} />
        {children}
        <Footer />
      </Box>
    </Stack>
  );
};

export default MainLayout;
