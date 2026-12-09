import { Box, Button, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import paths from 'routes/paths';
import { PageHeading, Panel } from 'siduper/Ui';
import { useWorkspace } from 'siduper/Workspace';

export default function AccountProfile() {
  const { user } = useWorkspace();
  if (!user) return null;
  const fields = [['Nama', user.name], ['Username', user.username], ['Email', user.email], ['Role', user.role],
    ['Sekolah', user.schoolName], ['Divisi', user.department]];
  return <>
    <PageHeading title="Profil Saya" />
    <Panel title="Informasi akun">
      <Stack component="dl" spacing={1.5} sx={{ m: 0, overflowWrap: 'anywhere' }}>
        {fields.filter(([, value]) => value).map(([label, value]) => <Box key={label}>
          <Typography component="dt" variant="subtitle2" color="text.secondary">{label}</Typography>
          <Typography component="dd" sx={{ m: 0 }}>{value}</Typography>
        </Box>)}
      </Stack>
      {user.provider === 'supabase' && <Button component={Link} to={paths.forgot} variant="outlined" sx={{ mt: 2 }}>Atur ulang kata sandi</Button>}
    </Panel>
  </>;
}

