import { Box, Button, Chip, List, Paper, Stack, Toolbar, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import sitemap from 'routes/sitemap';
import paths from 'routes/paths';
import { useWorkspace } from 'siduper/Workspace';
import LogoHeader from './LogoHeader';
import NavItem from './NavItem';

const SidebarContent = ({ onNavigate }: { onNavigate?: () => void }) => {
  const { data, loading, sourceError } = useWorkspace();
  const connected = data.status?.connection === 'connected' && !sourceError;
  return (
    <>
      <Toolbar disableGutters sx={{ px: 4, minHeight: { xs: 92, xl: 120 } }}>
        <LogoHeader onNavigate={onNavigate} />
      </Toolbar>
      <Box sx={{ px: 4, overflowY: 'auto', pb: 3 }}>
        <Stack gap={4}>
          <List disablePadding sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {sitemap.map(item => <NavItem key={item.id} item={item} onNavigate={onNavigate} />)}
          </List>
          <Paper elevation={0} sx={{ p: 2.5, borderRadius: 4, bgcolor: 'secondary.lighter' }}>
            <Stack spacing={1.25} alignItems="flex-start">
              <Typography variant="h6" color="primary.darker">Google Sheets</Typography>
              <Chip size="small" color={loading ? 'info' : connected ? 'success' : 'warning'}
                label={loading ? 'Menyinkronkan' : connected ? 'Terhubung' : 'Perlu diperiksa'} />
              <Button component={Link} to={paths.status} onClick={onNavigate} size="small">Lihat status data</Button>
            </Stack>
          </Paper>
        </Stack>
      </Box>
    </>
  );
};

export default SidebarContent;
