import { Alert, Box, Button, Container, Paper, Stack, TextField, Typography } from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import LogoHeader from 'layouts/main-layout/sidebar/LogoHeader';
import PasswordTextField from 'components/common/PasswordTextField';
import paths from 'routes/paths';
import { api } from 'siduper/data';

function Recovery({ reset = false }: { reset?: boolean }) {
  const [tokenHash] = useState(() => {
    if (!reset) return '';
    return new URLSearchParams(window.location.hash.slice(1)).get('token_hash') ||
      new URLSearchParams(window.location.search).get('token_hash') || '';
  });
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (reset && tokenHash) window.history.replaceState(window.history.state, '', window.location.pathname);
  }, [reset, tokenHash]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') ?? '');
    if (reset && password !== form.get('confirmation')) {
      setError('Konfirmasi kata sandi harus sama.');
      return;
    }
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      if (reset) {
        await api('/api/auth/reset-password', 'POST', { tokenHash, password });
        setResult('Kata sandi berhasil diperbarui. Silakan masuk kembali.');
      } else {
        const response = await api<{ message: string }>('/api/auth/forgot-password', 'POST', { username: form.get('username') });
        setResult(response.message);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Permintaan tidak dapat diselesaikan.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <Container component="main" maxWidth="sm" sx={{ py: { xs: 4, sm: 10 } }}>
    <LogoHeader sx={{ justifyContent: 'center', mb: { xs: 3, sm: 5 } }} />
    <Paper sx={{ p: { xs: 3, sm: 5 } }}>
      <Typography variant="h3" component="h1">{reset ? 'Atur kata sandi baru' : 'Lupa kata sandi'}</Typography>
      <Stack spacing={2.5} sx={{ mt: 3 }}>
        {result ? <Alert severity="success">{result}</Alert> : reset && !tokenHash
          ? <Alert severity="warning">Buka tautan reset dari email atau minta tautan baru.</Alert>
          : <Box component="form" onSubmit={submit} aria-busy={busy}>
            <Stack spacing={2.5}>
              {reset ? <>
                <PasswordTextField label="Kata sandi baru" name="password" autoComplete="new-password" fullWidth required disabled={busy}
                  inputProps={{ minLength: 12, maxLength: 72 }} helperText="Gunakan 12–72 karakter." />
                <PasswordTextField label="Konfirmasi kata sandi" name="confirmation" autoComplete="new-password" fullWidth required disabled={busy} />
              </> : <TextField label="Username" name="username" autoComplete="username" fullWidth required disabled={busy} />}
              {error && <Alert severity="error">{error}</Alert>}
              <Button type="submit" variant="contained" fullWidth disabled={busy}>{busy ? 'Memproses…' : reset ? 'Simpan kata sandi' : 'Kirim tautan reset'}</Button>
            </Stack>
          </Box>}
        {reset && !result && <Button component={Link} to={paths.forgot}>Minta tautan baru</Button>}
        <Button component={Link} to={paths.signin}>Kembali ke halaman masuk</Button>
      </Stack>
    </Paper>
  </Container>;
}

export const ForgotPassword = () => <Recovery />;
export const ResetPassword = () => <Recovery reset />;

