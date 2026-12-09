import { ListItem, ListItemButton, ListItemIcon, ListItemText } from '@mui/material';
import { matchPath, NavLink, useLocation } from 'react-router-dom';
import paths from 'routes/paths';
import type { MenuItem } from 'routes/sitemap';
import IconifyIcon from 'components/base/IconifyIcon';

const NavItem = ({ item, onNavigate }: { item: MenuItem; onNavigate?: () => void }) => {
  const { pathname } = useLocation();
  const { name, path = '/', icon, svgIcon: SvgIcon } = item;
  const nested = path === paths.tracking;
  const active = pathname === path || (nested && Boolean(matchPath(paths.studentProfile, pathname)));
  return (
    <ListItem disablePadding>
      <ListItemButton component={NavLink} to={path} end={!nested} selected={active} onClick={onNavigate}
        sx={{ pl: 3, py: 1.5 }}>
        <ListItemIcon sx={{ mr: 3, color: 'primary.main' }}>
          {icon ? <IconifyIcon icon={icon} fontSize={28} /> : SvgIcon && <SvgIcon sx={{ fontSize: 28 }} />}
        </ListItemIcon>
        <ListItemText primary={name} sx={{ fontWeight: active ? 600 : 400 }} />
      </ListItemButton>
    </ListItem>
  );
};

export default NavItem;
