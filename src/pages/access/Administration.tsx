import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControlLabel, MenuItem, Stack, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, Typography,
} from '@mui/material';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import PasswordTextField from 'components/common/PasswordTextField';
import { api } from 'siduper/data';
import { EmptyState, PageHeading, Panel } from 'siduper/Ui';

type Module = 'users' | 'schools' | 'permissions' | 'audit' | 'settings';
type Entry = { id: string; name: string; status: string };
type UserEntry = Entry & { username: string; email: string; role: string; schoolId: string; department: string; linked: boolean; lastLogin: string };
type SchoolEntry = Entry & { city: string; studentCount: number | null; teacherCount: number; mapping: string };
type RoleEntry = Entry & { description: string };
type Rule = { role: string; module: string; allowed: string[] };
type AuditEntry = { id: string; at: string; actor: string; role: string; action: string; target: string; result: string };
type UsersData = { users: UserEntry[]; roles: string[]; departments: string[]; schools: SchoolEntry[]; departmentEnabled: boolean; lastLoginEnabled: boolean; adminAvailable: boolean };
type SchoolData = { schools: SchoolEntry[]; cityEnabled: boolean };
type PermissionData = { roles: RoleEntry[]; modules: string[]; actions: string[]; rules: Rule[]; permissionTab: boolean; roleStatus: boolean };
type Settings = { provider: string; adminAvailable: boolean; persistentSessions: boolean; tabs: Record<string, string>;
  permissionsTab: boolean; missingUserColumns: string[]; missingRoleColumns: string[] };
type Save = (route: string, method: 'POST' | 'PUT', body: object) => Promise<void>;
const titles: Record<Module, string> = { users: 'User Management', schools: 'School Management', permissions: 'Role & Permissions', audit: 'Audit Log', settings: 'Settings' };
const statusOptions = ['ACTIVE', 'INACTIVE'];
const dateLabel = (value: string) => value && !Number.isNaN(new Date(value).getTime())
  ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(value)) + ' WIB' : value || '—';
const url = (path: string) => '/api/admin/' + path;
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Permintaan tidak dapat diselesaikan.';
const keyOf = (entry: Entry, index: number) => entry.id + '-' + index;

function Rows({ headers, rows }: { headers: string[]; rows: { key: string; cells: ReactNode[] }[] }) {
  if (!rows.length) return <EmptyState title="Tidak ada catatan untuk ditampilkan" />;
  return <Box sx={{ maxWidth: '100%', overflowX: 'auto' }}>
    <Table size="small" aria-label={headers[0]} sx={{ minWidth: 500, '& td': { overflowWrap: 'anywhere' } }}>
      <TableHead><TableRow>{headers.map(header => <TableCell key={header}>{header}</TableCell>)}</TableRow></TableHead>
      <TableBody>{rows.map(row => <TableRow key={row.key}>{row.cells.map((cell, index) => <TableCell key={index}>{cell ?? '—'}</TableCell>)}</TableRow>)}</TableBody>
    </Table>
  </Box>;
}

function Select({ label, options, value, onChange, empty, required }: {
  label: string; options: (string | [string, string])[]; value: string; onChange: (value: string) => void; empty?: string; required?: boolean;
}) {
  const pairs = options.map(option => typeof option === 'string' ? [option, option] : option);
  if (value && !pairs.some(([id]) => id === value)) pairs.unshift([value, value]);
  return <TextField select fullWidth size="small" label={label} value={value} required={required} onChange={event => onChange(event.target.value)}>
    {empty && <MenuItem value="">{empty}</MenuItem>}
    {pairs.map(([id, name]) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
  </TextField>;
}

function Status({ status }: { status: string }) {
  return <Chip size="small" label={status || '—'} color={status === 'ACTIVE' ? 'success' : 'default'} />;
}

function FormDialog({ title, onClose, submit, children, confirm = 'Simpan' }: {
  title: string; onClose: () => void; submit: () => Promise<void>; children: ReactNode; confirm?: string;
}) {
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const pending = useRef(false);
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setWorking(true);
    setError('');
    try { await submit(); onClose(); }
    catch (failure) { setError(errorText(failure)); }
    finally { setWorking(false); pending.current = false; }
  }
  return <Dialog open onClose={working ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="admin-form-title">
    <Box component="form" onSubmit={onSubmit} aria-busy={working}>
      <DialogTitle id="admin-form-title">{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 0.75 }} component="fieldset" disabled={working} border={0} p={0} m={0} minWidth={0}>
          {children}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={working}>Batal</Button>
        <Button type="submit" variant="contained" disabled={working}>{working ? 'Memproses…' : confirm}</Button>
      </DialogActions>
    </Box>
  </Dialog>;
}

const accountDefaults = { name: '', username: '', email: '', role: 'TEACHER', schoolId: '', department: '', status: 'ACTIVE' };
const byId = (group: string, id: string) => group + '/' + encodeURIComponent(id);

function UserEditor({ entry, data, close, save }: { entry: UserEntry | null; data: UsersData; close: () => void; save: Save }) {
  const [user, setUser] = useState(entry ?? accountDefaults);
  const [invitation, setInvitation] = useState(true);
  const [password, setPassword] = useState('');
  function set(field: string, value: string) { setUser(current => ({ ...current, [field]: value })); }
  function submit() {
    const body = { ...user, schoolId: user.schoolId, department: user.role === 'STAFF' ? user.department : '',
      ...(!entry && { invitation, ...(!invitation && { password }) }) };
    return save(entry ? byId('users', entry.id) : 'users', entry ? 'PUT' : 'POST', body);
  }
  const availableRoles = data.roles.filter(role => role !== 'STAFF' || data.departmentEnabled);
  return <FormDialog title={entry ? 'Ubah akun' : 'Tambah akun'} onClose={close} submit={submit}>
    <TextField label="Nama lengkap" value={user.name} required onChange={event => set('name', event.target.value)} inputProps={{ maxLength: 160 }} />
    <TextField label="Username" value={user.username} autoComplete="off" required onChange={event => set('username', event.target.value)} inputProps={{ maxLength: 64 }} />
    <TextField label="Email" value={user.email} type="email" required onChange={event => set('email', event.target.value)} />
    <Select label="Role" options={availableRoles} value={user.role} onChange={value => set('role', value)} required />
    <Select label="Sekolah" empty="Pilih sekolah" options={data.schools.map(item => [item.id, item.name])} value={user.schoolId} onChange={value => set('schoolId', value)} required={user.role === 'TEACHER'} />
    {user.role === 'STAFF' && <Select label="Divisi" empty="Pilih divisi" options={data.departments} value={user.department} onChange={value => set('department', value)} required />}
    <Select label="Status akun" options={statusOptions} value={user.status} onChange={value => set('status', value)} required />
    {!entry && <>
      <FormControlLabel control={<Checkbox checked={invitation} onChange={event => setInvitation(event.target.checked)} />} label="Kirim tautan pengaturan kata sandi ke akun aktif" />
      {!invitation && <PasswordTextField label="Kata sandi awal" autoComplete="new-password" value={password} required
        onChange={event => setPassword(event.target.value)} inputProps={{ minLength: 12, maxLength: 72 }} />}
    </>}
  </FormDialog>;
}

function Users({ data, save }: { data: UsersData; save: Save }) {
  const [editor, setEditor] = useState<UserEntry | null>();
  const [reset, setReset] = useState<UserEntry>();
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [school, setSchool] = useState('');
  const [status, setStatus] = useState('');
  const lower = query.trim().toLocaleLowerCase('id');
  const close = () => setEditor(undefined);
  const shown = data.users.filter(user => (!role || user.role === role) && (!school || user.schoolId === school) &&
    (!status || user.status === status) && (!lower || [user.name, user.email, user.username].some(value => value.toLocaleLowerCase('id').includes(lower))));
  const schools = new Map(data.schools.map(item => [item.id, item.name]));
  return <Panel title="Daftar akun" action={<Button variant="contained" disabled={!data.adminAvailable} onClick={() => setEditor(null)}>Tambah akun</Button>}>
    <Stack spacing={1.5} sx={{ mb: 2 }}>
      {!data.adminAvailable && <Alert severity="warning">Konfigurasikan SUPABASE_SERVICE_ROLE_KEY untuk membuat akun dan mengubah email.</Alert>}
      {(!data.departmentEnabled || !data.lastLoginEnabled) && <Alert severity="info">Header {[
        !data.departmentEnabled && 'DEPARTMENT', !data.lastLoginEnabled && 'LAST_LOGIN',
      ].filter(Boolean).join(' dan ')} diperlukan untuk fitur terkait.</Alert>}
      <Stack spacing={1.5} direction={{ xs: 'column', md: 'row' }}>
        <TextField fullWidth size="small" label="Cari pengguna" value={query} onChange={event => setQuery(event.target.value)} />
        <Select label="Role" empty="Semua" options={data.roles} value={role} onChange={setRole} />
        <Select label="Sekolah" empty="Semua" options={data.schools.map(item => [item.id, item.name])} value={school} onChange={setSchool} />
        <Select label="Status" empty="Semua" options={statusOptions} value={status} onChange={setStatus} />
      </Stack>
    </Stack>
    <Rows headers={['Nama', 'Username / Email', 'Role', 'Sekolah / Divisi', 'Status', 'Login terakhir', 'Aksi']}
      rows={shown.map((entry, index) => ({ key: keyOf(entry, index), cells: [entry.name, <>{entry.username}<br />{entry.email}</>, entry.role,
        [schools.get(entry.schoolId) ?? entry.schoolId, entry.department].filter(Boolean).join(' / ') || '—', <Status status={entry.status} />, dateLabel(entry.lastLogin),
        <Stack direction="row" gap={0.5} flexWrap="wrap">
          <Button size="small" onClick={() => setEditor(entry)}>Ubah</Button>
          {entry.status === 'ACTIVE' && entry.linked && <Button size="small" onClick={() => setReset(entry)}>Reset kata sandi</Button>}
        </Stack>] }))} />
    {editor !== undefined && <UserEditor entry={editor} data={data} close={close} save={save} />}
    {reset && <FormDialog title="Kirim reset kata sandi?" onClose={() => setReset(undefined)} confirm="Kirim"
      submit={() => save(byId('users', reset.id) + '/reset', 'POST', {})}>
      <Typography>Tautan reset akan dikirim ke email akun {reset.name}.</Typography>
    </FormDialog>}
  </Panel>;
}

function SchoolEditor({ entry, cityEnabled, close, save }: { entry: SchoolEntry | null; cityEnabled: boolean; close: () => void; save: Save }) {
  const [school, setSchool] = useState(entry ?? { id: '', name: '', city: '', status: 'ACTIVE' });
  function set(field: string, value: string) { setSchool(current => ({ ...current, [field]: value })); }
  return <FormDialog title={entry ? 'Ubah sekolah' : 'Tambah sekolah'} onClose={close}
    submit={() => save(entry ? byId('schools', entry.id) : 'schools', entry ? 'PUT' : 'POST', school)}>
    <TextField label="School ID" value={school.id} required disabled={Boolean(entry)} onChange={event => set('id', event.target.value)} inputProps={{ maxLength: 80 }} />
    <TextField label="Nama sekolah" value={school.name} required onChange={event => set('name', event.target.value)} helperText="Gunakan nama resmi yang sama dengan kolom Asal Sekolah di data siswa." />
    {cityEnabled && <TextField label="Kota / kabupaten" value={school.city} onChange={event => set('city', event.target.value)} />}
    <Select label="Status" options={statusOptions} value={school.status} onChange={value => set('status', value)} required />
  </FormDialog>;
}

function Schools({ data, save }: { data: SchoolData; save: Save }) {
  const [editor, setEditor] = useState<SchoolEntry | null>();
  return <Panel title="Daftar sekolah" action={<Button variant="contained" onClick={() => setEditor(null)}>Tambah sekolah</Button>}>
    <Rows headers={['School ID', 'Sekolah', 'Kota', 'Status', 'Guru', 'Siswa', 'Pemetaan', 'Aksi']}
      rows={data.schools.map((entry, index) => ({ key: keyOf(entry, index), cells: [entry.id, entry.name, entry.city, <Status status={entry.status} />,
        entry.teacherCount, entry.studentCount, entry.mapping === 'valid' && entry.studentCount === 0 ? 'Nama belum cocok dengan data siswa' : entry.mapping,
        <Button size="small" onClick={() => setEditor(entry)}>Ubah</Button>] }))} />
    {editor !== undefined && <SchoolEditor entry={editor} cityEnabled={data.cityEnabled} close={() => setEditor(undefined)} save={save} />}
  </Panel>;
}

function RoleEditor({ entry, statusEnabled, close, save }: { entry: RoleEntry; statusEnabled: boolean; close: () => void; save: Save }) {
  const [description, setDescription] = useState(entry.description);
  const [status, setStatus] = useState(entry.status);
  return <FormDialog title={'Ubah role ' + entry.name} onClose={close} submit={() => save(byId('roles', entry.id), 'PUT', { description, status })}>
    <TextField label="Deskripsi" multiline value={description} onChange={event => setDescription(event.target.value)} inputProps={{ maxLength: 300 }} />
    {statusEnabled && entry.name !== 'SUPER_ADMIN' && <Select label="Status role" value={status} onChange={setStatus} options={statusOptions} />}
  </FormDialog>;
}

function RuleEditor({ data, initial, close, save }: { data: PermissionData; initial: Rule; close: () => void; save: Save }) {
  const [role, setRole] = useState(initial.role);
  const [module, setModule] = useState(initial.module);
  const [allowed, setAllowed] = useState(initial.allowed);
  function select(nextRole: string, nextModule: string) {
    setRole(nextRole);
    setModule(nextModule);
    setAllowed(data.rules.find(rule => rule.role === nextRole && rule.module === nextModule)?.allowed ?? []);
  }
  return <FormDialog title="Atur izin modul" onClose={close} submit={() => save('permissions', 'PUT', { role, module, allowed })}>
    <Select label="Role" options={data.roles.filter(entry => entry.status === 'ACTIVE').map(entry => entry.name)}
      empty="Pilih role" value={role} onChange={value => select(value, module)} required />
    <Select label="Modul" options={data.modules.filter(item => item !== 'profile')} empty="Pilih modul" value={module}
      onChange={value => select(role, value)} required />
    <Typography variant="body2">Aturan yang tersimpan menjadi daftar izin role. Sertakan setiap modul yang perlu tetap terbuka.</Typography>
    <Stack direction="row" gap={1} flexWrap="wrap">
      {data.actions.map(action => <FormControlLabel key={action} label={action} control={<Checkbox checked={allowed.includes(action)}
        onChange={event => setAllowed(current => event.target.checked ? [...current, action] : current.filter(item => item !== action))} />} />)}
    </Stack>
  </FormDialog>;
}

function Permissions({ data, save }: { data: PermissionData; save: Save }) {
  const [editing, setEditing] = useState<RoleEntry>();
  const [rule, setRule] = useState<Rule>();
  return <Stack spacing={3}>
    <Panel title="Role">
      <Rows headers={['Role', 'Deskripsi', 'Status', 'Aksi']} rows={data.roles.map((entry, index) => ({
        key: keyOf(entry, index), cells: [entry.name, entry.description, <Status status={entry.status} />, <Button size="small" onClick={() => setEditing(entry)}>Ubah</Button>],
      }))} />
    </Panel>
    <Panel title="Izin modul" action={data.permissionTab && <Button variant="contained" onClick={() => setRule({ role: '', module: '', allowed: [] })}>Atur izin</Button>}>
      {!data.permissionTab && <Alert severity="info">Izin bawaan per role sedang digunakan. Siapkan tab PERMISSIONS untuk pengaturan izin modul.</Alert>}
      {data.permissionTab && <Rows headers={['Role', 'Modul', 'Izin', 'Aksi']} rows={data.rules.map((entry, index) => ({
        key: entry.role + entry.module + index,
        cells: [entry.role, entry.module, entry.allowed.join(', ') || 'Diblokir', <Button size="small" onClick={() => setRule(entry)}>Ubah</Button>],
      }))} />}
    </Panel>
    {editing && <RoleEditor entry={editing} statusEnabled={data.roleStatus} close={() => setEditing(undefined)} save={save} />}
    {rule && <RuleEditor data={data} initial={rule} close={() => setRule(undefined)} save={save} />}
  </Stack>;
}

function Configuration({ values }: { values: Settings }) {
  return <Panel title="Konfigurasi akses">
    <Rows headers={['Pengaturan', 'Status']} rows={[
      ['Provider autentikasi', values.provider], ['Supabase Admin API', values.adminAvailable ? 'Key tersedia' : 'Key perlu diisi'],
      ['Penyimpanan sesi', values.persistentSessions ? 'Supabase Postgres' : 'File server'],
      ['Izin modul', values.permissionsTab ? 'Tab tersedia' : 'Izin bawaan'],
      ['Kolom opsional USERS', values.missingUserColumns.join(', ') || 'Lengkap'],
      ['Kolom opsional ROLES', values.missingRoleColumns.join(', ') || 'Lengkap'],
      ...Object.entries(values.tabs),
    ].map(([key, value]) => ({ key, cells: [key, value] }))} />
  </Panel>;
}

type Response = UsersData | SchoolData | PermissionData | { events: AuditEntry[] } | Settings;
function AdminView({ module }: { module: Module }) {
  const [record, setRecord] = useState<Response>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const version = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++version.current;
    try {
      const result = await api<Response>(url(module));
      if (request === version.current) { setRecord(result); setError(''); }
    } catch (failure) {
      if (request === version.current) { setRecord(undefined); setError(errorText(failure)); }
    }
  }, [module]);
  useEffect(() => {
    void refresh();
    return () => { version.current++; };
  }, [refresh]);
  const save: Save = async (route, method, body) => {
    const result = await api<{ notice?: string }>(url(route), method, body);
    setNotice(result.notice || 'Perubahan berhasil disimpan.');
    await refresh();
  };
  return <>
    <PageHeading title={titles[module]} action={<Button variant="outlined" onClick={() => void refresh()}>Muat ulang</Button>} />
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    {notice && <Alert severity="success" onClose={() => setNotice('')} sx={{ mb: 2 }}>{notice}</Alert>}
    {!record && !error && <CircularProgress aria-label="Memuat pengaturan" />}
    {record && module === 'users' && <Users data={record as UsersData} save={save} />}
    {record && module === 'schools' && <Schools data={record as SchoolData} save={save} />}
    {record && module === 'permissions' && <Permissions data={record as PermissionData} save={save} />}
    {record && module === 'settings' && <Configuration values={record as Settings} />}
    {record && module === 'audit' && <Panel title="Aktivitas terbaru">
      <Rows headers={['Waktu', 'Pelaku', 'Role', 'Aktivitas', 'Target', 'Hasil']}
        rows={(record as { events: AuditEntry[] }).events.map(event => ({
          key: event.id, cells: [dateLabel(event.at), event.actor, event.role, event.action, event.target, event.result],
        }))} />
    </Panel>}
  </>;
}

export default function Administration({ module }: { module: Module }) {
  return <AdminView key={module} module={module} />;
}

