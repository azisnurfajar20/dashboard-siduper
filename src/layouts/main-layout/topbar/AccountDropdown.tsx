import { Avatar, Box, Button, ListItemIcon, Menu, MenuItem, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import paths from 'routes/paths';
import IconifyIcon from 'components/base/IconifyIcon';
import { useWorkspace } from 'siduper/Workspace';

const AccountDropdown = () => {
  const { user, logout, loggingOut } = useWorkspace();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  if (!user) return null;
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase() || 'S';
  return (
    <>
      <Button onClick={event => setAnchor(event.currentTarget)} aria-label="Menu akun" disabled={loggingOut} aria-busy={loggingOut}
        aria-controls={anchor ? 'account-menu' : undefined} aria-haspopup="menu" aria-expanded={Boolean(anchor)}
        sx={{ px: { xs: 0.5, sm: 1 }, minWidth: 'auto' }}>
        <Avatar sx={{ width: { xs: 38, sm: 48, xl: 60 }, height: { xs: 38, sm: 48, xl: 60 }, borderRadius: 4,
          bgcolor: 'secondary.lighter', color: 'primary.darker', mr: { xl: 2 } }}>{initials}</Avatar>
        <Box sx={{ display: { xs: 'none', xl: 'block' }, minWidth: 0, maxWidth: 150 }}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <Typography variant="h6" component="span" noWrap color="primary.darker">{user.name}</Typography>
            <IconifyIcon icon="ph:caret-down-bold" fontSize={14} />
          </Stack>
          <Typography variant="subtitle2" textAlign="left" color="text.primary">{user.role}</Typography>
        </Box>
      </Button>
      <Menu id="account-menu" anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }} anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}>
        <Box sx={{ px: 2, py: 1, maxWidth: 260, overflowWrap: 'anywhere' }}>
          <Typography variant="h6">{user.name}</Typography>
          <Typography variant="body2">{user.email}</Typography>
          {user.schoolName && <Typography variant="body2">{user.schoolName}</Typography>}
        </Box>
        <MenuItem component={Link} to={paths.profile} onClick={() => setAnchor(null)}>
          <ListItemIcon><IconifyIcon icon="mdi:account-outline" fontSize={20} /></ListItemIcon> Profil Saya
        </MenuItem>
        <MenuItem onClick={() => { setAnchor(null); void logout(); }}>
          <ListItemIcon><IconifyIcon icon="mdi:logout" fontSize={20} /></ListItemIcon> Keluar
        </MenuItem>
      </Menu>
    </>
  );
};

export default AccountDropdown;
