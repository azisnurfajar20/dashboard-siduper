import { Box, Drawer } from '@mui/material';
import SidebarContent from './SidebarContent';

interface VerticalNavbarProps {
  drawerWidth: number;
  mobileOpen: boolean;
  onHandleDrawerClose: () => void;
}

const VerticalNavbar = ({ drawerWidth, mobileOpen, onHandleDrawerClose }: VerticalNavbarProps) => (
  <Box component="nav" aria-label="Navigasi utama" sx={{ width: { lg: drawerWidth }, flexShrink: 0 }}>
    <Drawer variant="temporary" open={mobileOpen} onClose={onHandleDrawerClose} ModalProps={{ keepMounted: true }}
      PaperProps={{ id: 'siduper-mobile-navigation', component: 'nav', 'aria-label': 'Menu SIDUPER' }}
      sx={{ display: { xs: 'block', lg: 'none' }, '& .MuiDrawer-paper': { boxSizing: 'border-box', width: `min(${drawerWidth}px, 90vw)` } }}>
      <SidebarContent onNavigate={onHandleDrawerClose} />
    </Drawer>
    <Drawer variant="permanent" sx={{
      display: { xs: 'none', lg: 'block' },
      '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
    }} open>
      <SidebarContent />
    </Drawer>
  </Box>
);

export default VerticalNavbar;
