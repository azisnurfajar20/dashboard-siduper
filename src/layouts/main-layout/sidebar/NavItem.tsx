import { ListItem, ListItemButton, ListItemIcon, ListItemText, Tooltip } from '@mui/material';
import { NavLink } from 'react-router-dom';
import type { MenuItem } from 'routes/sitemap';
import IconifyIcon from 'components/base/IconifyIcon';

const NavItem = ({ item, active, compact, onNavigate }: {
  item: MenuItem; active: boolean; compact: boolean; onNavigate?: () => void;
}) => {
  const { name, path, icon, svgIcon: SvgIcon } = item;

  return (
    <ListItem disablePadding sx={{ py: 0.125 }}>
      <Tooltip title={compact ? name : ''} placement="right" disableInteractive>
        <ListItemButton component={NavLink} to={path} end={!item.detailPath} selected={active}
          aria-label={compact ? name : undefined} onClick={onNavigate}
          sx={{
            px: compact ? 0 : 1.5, py: 0.5, minHeight: 40, gap: 1.5,
            justifyContent: compact ? 'center' : 'flex-start', borderRadius: 2,
            '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '-2px' },
            '&.Mui-selected.Mui-focusVisible': { outlineColor: 'primary.contrastText' },
          }}>
          <ListItemIcon sx={{ minWidth: 0, mr: 0, color: 'primary.main' }}>
            {icon ? <IconifyIcon icon={icon} fontSize={21} /> : SvgIcon && <SvgIcon sx={{ fontSize: 21 }} />}
          </ListItemIcon>
          {!compact && <ListItemText primary={name} sx={{ fontSize: 15, fontWeight: active || item.featured ? 600 : 400 }} />}
        </ListItemButton>
      </Tooltip>
    </ListItem>
  );
};

export default NavItem;
