import { Alert, Box, Button, Checkbox, CircularProgress, Container, FormControlLabel, Paper, Stack, TextField, Typography } from '@mui/material';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import LogoHeader from 'layouts/main-layout/sidebar/LogoHeader';
import PasswordTextField from 'components/common/PasswordTextField';
import PageLoader from 'components/loading/PageLoader';
import { allowsRoute, landing } from 'siduper/access';
import paths from 'routes/paths';
import { useWorkspace } from 'siduper/Workspace';

const SignIn = () => {
  const { user, provider, checking, login, authError } = useWorkspace();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState('');
  const requested = location.state?.from;
  const isAllowed = typeof requested === 'string' && requested.startsWith('/') && !requested.startsWith('//') &&
    allowsRoute(user, requested);
  const from = isAllowed ? requested : landing(user);
  const requestedSearch = location.state?.search;
  const search = isAllowed && typeof requestedSearch === 'string' && requestedSearch.startsWith('?') ? requestedSearch : '';
  if (checking) return <PageLoader role="status" aria-label="Memeriksa sesi SIDUPER" />;
  if (user) return <Navigate to={{ pathname: from, search }} replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await login(String(form.get('username') ?? ''), String(form.get('password') ?? ''), form.get('remember') === 'on');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Login gagal.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <Container component="main" maxWidth="sm" sx={{ py: { xs: 4, sm: 10 } }}>
      <LogoHeader sx={{ justifyContent: 'center', mb: { xs: 3, sm: 5 } }} />
      <Paper sx={{ p: { xs: 3, sm: 5 } }}>
        <Typography variant="h3" component="h1">Masuk ke SIDUPER</Typography>
        <Typography variant="subtitle2" sx={{ mt: 1 }}>Gunakan akun internal untuk mengakses data siswa.</Typography>
        <Box component="form" sx={{ mt: 3 }} onSubmit={handleSubmit} aria-busy={busy}>
          <Stack spacing={2.5}>
            <TextField label={provider === 'supabase' ? 'Username atau email' : 'Email'} name="username"
              type={provider === 'supabase' ? 'text' : 'email'} autoComplete="username" fullWidth required disabled={busy} />
            <PasswordTextField label="Kata sandi" name="password" autoComplete="current-password" fullWidth required disabled={busy} />
            {provider === 'supabase' && (
              <Stack direction="row" flexWrap="wrap" alignItems="center" justifyContent="space-between">
                <FormControlLabel control={<Checkbox name="remember" disabled={busy} />} label="Ingat saya" />
                <Button component={Link} to={paths.forgot}>Lupa kata sandi</Button>
              </Stack>
            )}
            {(error || authError) && <Alert severity="error">{error || authError}</Alert>}
            <Button type="submit" size="large" variant="contained" fullWidth disabled={busy}
              startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}>
              {busy ? 'Memeriksa…' : 'Masuk'}
            </Button>
          </Stack>
        </Box>
      </Paper>
    </Container>
  );
};

export default SignIn;
