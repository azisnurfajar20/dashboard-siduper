import { Box, Drawer } from '@mui/material';
import { useState } from 'react';
import type { GroupId } from 'routes/sitemap';
import SidebarContent from './SidebarContent';
import type { NavigationPreferences } from './SidebarContent';

interface VerticalNavbarProps {
  drawerWidth: number;
  desktopWidth: number;
  compact: boolean;
  mobileOpen: boolean;
  onToggleCompact: () => void;
  onHandleDrawerClose: () => void;
}

const VerticalNavbar = ({ drawerWidth, desktopWidth, compact, mobileOpen, onToggleCompact, onHandleDrawerClose }: VerticalNavbarProps) => {
  const [preferences, setPreferences] = useState<NavigationPreferences>({});
  const onToggleGroup = (group: GroupId, open: boolean, pathname: string) =>
    setPreferences(previous => ({ ...previous, [group]: { open, pathname } }));

  return (
    <Box sx={{ width: { lg: desktopWidth }, flexShrink: 0 }}>
      <Drawer variant="temporary" open={mobileOpen} onClose={onHandleDrawerClose} ModalProps={{ keepMounted: true }}
        PaperProps={{ id: 'siduper-mobile-navigation', component: 'nav', 'aria-label': 'Navigasi utama SIDUPER' }}
        sx={{
          display: { xs: 'block', lg: 'none' },
          '& .MuiDrawer-paper': { boxSizing: 'border-box', width: `min(${drawerWidth}px, 90vw)` },
        }}>
        <SidebarContent onNavigate={onHandleDrawerClose} preferences={preferences} onToggleGroup={onToggleGroup} />
      </Drawer>
      <Drawer variant="permanent" PaperProps={{ id: 'siduper-desktop-navigation', component: 'nav', 'aria-label': 'Navigasi utama SIDUPER' }}
        sx={{ display: { xs: 'none', lg: 'block' }, '& .MuiDrawer-paper': { boxSizing: 'border-box', width: desktopWidth } }}>
        <SidebarContent compact={compact} onToggleCompact={onToggleCompact} preferences={preferences} onToggleGroup={onToggleGroup} />
      </Drawer>
    </Box>
  );
};

export default VerticalNavbar;
