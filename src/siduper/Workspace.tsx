import { Alert, Button, Snackbar } from '@mui/material';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import PageLoader from 'components/loading/PageLoader';
import MainLayout from 'layouts/main-layout';
import paths from 'routes/paths';
import { ApiError, api, emptyData } from './data';
import type { SheetData, SheetRow, Tab, User } from './data';

interface Message { text: string; severity: 'success' | 'warning' | 'error'; }
interface MutationResult { data?: SheetData; refreshNotice?: string; }
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Permintaan tidak dapat diselesaikan.';

function useWorkspaceState() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [authError, setAuthError] = useState('');
  const [data, setData] = useState(emptyData);
  const [loading, setLoading] = useState(false);
  const [sourceError, setSourceError] = useState('');
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [notifications, setNotifications] = useState<Message[]>([]);
  const request = useRef(0);
  const activeLoad = useRef<number | null>(null);
  const session = useRef(0);
  const logoutPending = useRef(false);
  const mutationPending = useRef(false);

  const announce = useCallback((text: string, severity: Message['severity']) => {
    const item = { text, severity };
    setMessage(item);
    setNotifications(current => [item, ...current].slice(0, 8));
  }, []);

  const clearSession = useCallback(() => {
    request.current++;
    activeLoad.current = null;
    session.current++;
    setUser(null);
    setData(emptyData);
    setSourceError('');
    setLoading(false);
    setQuery('');
    setNotifications([]);
    setMessage(null);
  }, []);

  const handleExpired = useCallback((error: unknown) => {
    if (!(error instanceof ApiError) || error.status !== 401) return false;
    clearSession();
    setAuthError('Sesi Anda telah berakhir. Silakan masuk kembali.');
    return true;
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    api<{ user: User | null }>('/api/auth/session')
      .then(result => {
        if (!active) return;
        setLoading(Boolean(result.user));
        setUser(result.user);
      })
      .catch(error => { if (active) setAuthError(errorText(error)); })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);

  const load = useCallback(async (force = false) => {
    if (activeLoad.current !== null) return;
    const id = ++request.current;
    activeLoad.current = id;
    setLoading(true);
    setSourceError('');
    try {
      const result = await api<SheetData>(force ? '/api/sync' : '/api/data', force ? 'POST' : 'GET', force ? {} : undefined);
      if (request.current !== id) return;
      setData(result);
      const stale = result.status?.lastError;
      setSourceError(stale || '');
      if (force) announce(stale || 'Data berhasil diperbarui.', stale ? 'warning' : 'success');
    } catch (error) {
      if (request.current !== id || handleExpired(error)) return;
      setSourceError(errorText(error));
      if (force) announce(errorText(error), 'error');
    } finally {
      if (activeLoad.current === id) activeLoad.current = null;
      if (request.current === id) setLoading(false);
    }
  }, [announce, handleExpired]);

  useEffect(() => { if (user) void load(); }, [user, load]);

  async function login(email: string, password: string) {
    setAuthError('');
    const result = await api<{ user: User }>('/api/auth/login', 'POST', { email, password });
    setLoading(true);
    setUser(result.user);
  }

  async function logout() {
    if (logoutPending.current) return;
    logoutPending.current = true;
    setLoggingOut(true);
    try {
      await api('/api/auth/logout', 'POST', {});
      clearSession();
    } catch (error) {
      if (!handleExpired(error)) announce(errorText(error), 'error');
    } finally {
      logoutPending.current = false;
      setLoggingOut(false);
    }
  }

  async function mutate(tab: Tab, record: SheetRow | undefined, values?: Record<string, string>) {
    if (mutationPending.current) throw new Error('Tunggu hingga perubahan sebelumnya selesai.');
    mutationPending.current = true;
    const activeSession = session.current;
    const path = '/api/data/' + encodeURIComponent(tab) + (record ? '/' + record.rowNumber : '');
    try {
      const result = await api<MutationResult>(path, values ? (record ? 'PUT' : 'POST') : 'DELETE', values ?? {});
      if (session.current !== activeSession) return;
      if (result.data) {
        request.current++;
        activeLoad.current = null;
        setLoading(false);
        setData(result.data);
        setSourceError(result.data.status?.lastError || '');
      } else {
        await load();
      }
      if (session.current !== activeSession) return;
      const warning = result.refreshNotice || result.data?.status?.lastError;
      announce(warning || (values ? 'Catatan berhasil disimpan.' : 'Catatan berhasil dihapus.'), warning ? 'warning' : 'success');
    } catch (error) {
      if (session.current === activeSession) handleExpired(error);
      throw error;
    } finally {
      mutationPending.current = false;
    }
  }

  return { user, checking, loggingOut, authError, data, loading, sourceError, query, message, notifications, setQuery, setMessage, login, logout, load, mutate };
}

const Workspace = createContext<ReturnType<typeof useWorkspaceState> | null>(null);
export function useWorkspace() {
  const state = useContext(Workspace);
  if (!state) throw new Error('Workspace SIDUPER belum tersedia.');
  return state;
}

export function WorkspaceProvider({ children }: PropsWithChildren) {
  const state = useWorkspaceState();
  return <Workspace.Provider value={state}>{children}</Workspace.Provider>;
}

export function WorkspaceLayout({ children }: PropsWithChildren) {
  const { user, checking, data, loading, sourceError, message, setMessage, load } = useWorkspace();
  const location = useLocation();
  if (checking) return <PageLoader role="status" aria-label="Memeriksa sesi SIDUPER" />;
  if (!user) return <Navigate to={paths.signin} state={{ from: location.pathname, search: location.search }} replace />;

  return (
    <MainLayout>
      {sourceError && (
        <Alert severity={data.fetchedAt ? 'warning' : 'error'} sx={{
          mb: 3, flexWrap: { xs: 'wrap', sm: 'nowrap' },
          '& .MuiAlert-message': { minWidth: 0, overflowWrap: 'anywhere' },
        }}
          action={<Button color="inherit" size="small" disabled={loading} onClick={() => void load(true)}>Coba lagi</Button>}>
          {sourceError}
        </Alert>
      )}
      {children}
      <Snackbar open={Boolean(message)} autoHideDuration={6000} onClose={(_, reason) => {
        if (reason !== 'clickaway') setMessage(null);
      }} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
        {message ? <Alert severity={message.severity} onClose={() => setMessage(null)}>{message.text}</Alert> : undefined}
      </Snackbar>
    </MainLayout>
  );
}
