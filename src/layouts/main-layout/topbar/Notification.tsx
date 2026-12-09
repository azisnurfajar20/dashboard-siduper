import { Badge, Divider, IconButton, List, ListItem, Popover, Typography } from '@mui/material';
import { useState } from 'react';
import IconifyIcon from 'components/base/IconifyIcon';
import { useWorkspace } from 'siduper/Workspace';

const Notification = () => {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { notifications } = useWorkspace();
  return (
    <>
      <IconButton aria-label="Notifikasi" aria-controls={anchor ? 'notifications' : undefined} aria-expanded={Boolean(anchor)}
        aria-haspopup="dialog" onClick={event => setAnchor(event.currentTarget)}
        sx={{
          bgcolor: 'warning.lighter', borderRadius: 2, width: { xs: 40, sm: 48 }, height: { xs: 40, sm: 48 },
          '&:hover': { bgcolor: 'warning.light' },
        }}>
        <Badge variant="dot" invisible={!notifications.length}>
          <IconifyIcon icon="clarity:notification-line" sx={{ fontSize: 24, color: 'warning.dark' }} />
        </Badge>
      </IconButton>
      <Popover id="notifications" anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}
        PaperProps={{ role: 'dialog', 'aria-labelledby': 'notifications-heading' }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Typography id="notifications-heading" variant="h6" sx={{ px: 2, pt: 2, pb: 1 }}>Notifikasi sesi</Typography>
        <Divider />
        <List sx={{ minWidth: 220, maxWidth: 320 }}>
          {notifications.length ? notifications.map((notice, index) => (
            <ListItem key={index}><Typography variant="subtitle2">{notice.text}</Typography></ListItem>
          )) : <ListItem><Typography variant="subtitle2">Belum ada notifikasi.</Typography></ListItem>}
        </List>
      </Popover>
    </>
  );
};

export default Notification;
