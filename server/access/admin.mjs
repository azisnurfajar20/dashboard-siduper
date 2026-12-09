import { randomBytes, randomUUID } from 'node:crypto';
import { actions, accessError, departmentChoices, moduleId, modules, norm, permissionSet, requirePermission, roleId, roles } from './permissions.mjs';
import { validateSchoolInput, validateUserInput } from './directory.mjs';
import { passwordAllowed } from './auth.mjs';
import { schoolCounts } from './student-scope.mjs';

const find = (rows, key, id) => {
  const matches = rows.filter(row => norm(row[key]) === norm(id));
  if (matches.length !== 1) throw accessError(matches.length ? 409 : 404, 'Data tidak unik atau tidak ditemukan.');
  return matches[0];
};
const presentStatus = value => {
  if (['aktif', 'active'].includes(norm(value))) return 'ACTIVE';
  if (['nonaktif', 'non aktif', 'tidak aktif', 'inactive'].includes(norm(value))) return 'INACTIVE';
  return value || '';
};
const userRow = row => ({
  id: row.USER_ID, username: row.USERNAME, email: row.EMAIL, name: row.FULL_NAME, role: roleId(row.ROLE),
  schoolId: row.SCHOOL_ID, department: row.DEPARTMENT || '', status: presentStatus(row.STATUS),
  lastLogin: row.LAST_LOGIN || '', linked: Boolean(row.AUTH_USER_ID),
});
const schoolRow = (snapshot, row) => ({
  id: row.SCHOOL_ID, name: row.SCHOOL_NAME, city: row.CITY, status: presentStatus(row.STATUS),
  mapping: snapshot.schoolFor(row.SCHOOL_ID) ? 'valid' : 'perlu verifikasi',
  teacherCount: snapshot.users.filter(user => norm(user.SCHOOL_ID) === norm(row.SCHOOL_ID) &&
    (snapshot.lookupRole(user.ROLE) || roleId(user.ROLE)) === 'TEACHER').length,
});

export function installAdmin(app, { directory, supabase, requireAuth, audit, config, sheets }) {
  if (config.provider !== 'supabase') {
    app.use('/api/admin', requireAuth, (_req, res) => res.status(403).json({ error: 'Modul admin membutuhkan Supabase Auth.' }));
    return;
  }
  const path = module => '/api/admin/' + module;
  const guard = (module, action = 'view') => [requireAuth, requirePermission(module, action)];
  const stamp = () => new Date().toISOString();
  function writeIntent(actor, action, id, work) {
    return directory.locked(async () => {
      const snapshot = await directory.read();
      const current = snapshot.byAuthId(actor.authUserId);
      if (!current || current.id !== actor.id || current.role !== 'SUPER_ADMIN') throw accessError(403, 'Akses admin berubah.');
      await audit.write(current, action, id, 'started');
      try {
        const result = await work(snapshot);
        await audit.write(current, action, id).catch(() => {});
        return result;
      } catch (error) {
        await audit.write(current, action, id, 'pending').catch(() => {});
        throw error;
      }
    });
  }
  function allowAdmin() {
    if (!supabase.adminAvailable) throw accessError(503, 'Lengkapi SUPABASE_SERVICE_ROLE_KEY untuk pengelolaan akun.');
  }

  app.get(path('users'), ...guard('users'), async (_req, res) => {
    const snapshot = await directory.read();
    res.json({
      users: snapshot.users.map(row => ({ ...userRow(row), role: snapshot.lookupRole(row.ROLE) || roleId(row.ROLE) })),
      roles: roles.filter(role => snapshot.lookupRole(role)),
      schools: snapshot.schools.map(row => schoolRow(snapshot, row)).filter(row => row.mapping === 'valid'),
      departments: departmentChoices,
      departmentEnabled: snapshot.tables.users.headers.includes('DEPARTMENT'),
      lastLoginEnabled: snapshot.tables.users.headers.includes('LAST_LOGIN'),
      adminAvailable: supabase.adminAvailable,
    });
  });

  app.post(path('users'), ...guard('users', 'create'), async (req, res) => {
    const id = randomUUID();
    const result = await writeIntent(req.user, 'user.create', id, async snapshot => {
      allowAdmin();
      const input = validateUserInput(req.body, snapshot);
      const invitation = req.body.invitation === true;
      if (!invitation && !passwordAllowed(req.body.password)) throw accessError(400, 'Kata sandi awal harus 12–72 karakter.');
      const credential = invitation ? randomBytes(32).toString('hex') : req.body.password;
      const auth = await supabase.createUser(input.EMAIL, credential);
      if (typeof auth?.id !== 'string' || !/^[\da-f-]{36}$/i.test(auth.id)) throw accessError(503, 'Identitas akun Supabase belum dapat dikonfirmasi.');
      try {
        await directory.save(snapshot, 'users', null, { ...input, USER_ID: id, AUTH_USER_ID: auth.id, CREATED_AT: stamp(), UPDATED_AT: stamp() });
      } catch {
        const verified = await directory.read().catch(() => null);
        if (!verified) throw accessError(503, 'Penyimpanan profil belum dapat diverifikasi. Periksa USERS dan Supabase sebelum mencoba lagi.');
        if (!verified.users.some(user => user.USER_ID === id && user.AUTH_USER_ID === auth.id)) {
          const removed = await supabase.deleteUser(auth.id).then(() => true, () => false);
          throw accessError(503, removed
            ? 'Profil belum tersimpan. Pembuatan akun Supabase dibatalkan.'
            : 'Profil belum tersimpan. Periksa akun yang belum terhubung di Supabase.');
        }
      }
      if (invitation && input.STATUS === 'ACTIVE') {
        const sent = await supabase.recover(input.EMAIL).then(() => true, () => false);
        return { ok: true, notice: sent ? 'Instruksi pengaturan kata sandi dikirim.' : 'Akun tersimpan. Gunakan Reset password untuk mengirim ulang instruksi.' };
      }
      return { ok: true };
    });
    res.status(201).json(result);
  });

  app.put(path('users/:id'), ...guard('users', 'update'), async (req, res) => {
    const result = await writeIntent(req.user, 'user.update', req.params.id, async snapshot => {
      const row = find(snapshot.users, 'USER_ID', req.params.id);
      const next = validateUserInput(req.body, snapshot, row);
      const emailChange = norm(next.EMAIL) !== norm(row.EMAIL);
      const currentRole = snapshot.lookupRole(row.ROLE) || roleId(row.ROLE);
      if (row.USER_ID === req.user.id && (next.ROLE !== 'SUPER_ADMIN' || next.STATUS !== 'ACTIVE' || emailChange)) {
        throw accessError(409, 'Peran, status, dan email Super Admin yang sedang masuk tidak dapat diubah di sesi ini.');
      }
      if (currentRole === 'SUPER_ADMIN' && (next.ROLE !== 'SUPER_ADMIN' || next.STATUS !== 'ACTIVE') &&
          !snapshot.users.some(other => other.USER_ID !== row.USER_ID && snapshot.byAuthId(other.AUTH_USER_ID)?.role === 'SUPER_ADMIN')) {
        throw accessError(409, 'Pertahankan sedikitnya satu Super Admin aktif dengan profil valid.');
      }
      if (emailChange) {
        allowAdmin();
        await supabase.updateEmail(row.AUTH_USER_ID, next.EMAIL);
      }
      try {
        await directory.save(snapshot, 'users', row.rowNumber, { ...next, UPDATED_AT: stamp() });
      } catch (error) {
        if (!emailChange) throw error;
        const current = await directory.read().catch(() => null);
        const saved = current?.users.find(user => user.USER_ID === row.USER_ID && user.AUTH_USER_ID === row.AUTH_USER_ID);
        if (saved && norm(saved.EMAIL) === norm(next.EMAIL)) return { ok: true };
        if (saved && norm(saved.EMAIL) === norm(row.EMAIL)) await supabase.updateEmail(row.AUTH_USER_ID, row.EMAIL).catch(() => {});
        throw accessError(503, 'Sinkronisasi email belum dapat dikonfirmasi. Periksa email pada kedua sumber sebelum mengulang.');
      }
      return { ok: true };
    });
    res.json(result);
  });

  app.post(path('users/:id/reset'), ...guard('users', 'update'), async (req, res) => {
    await writeIntent(req.user, 'user.reset', req.params.id, async snapshot => {
      const row = find(snapshot.users, 'USER_ID', req.params.id);
      const valid = snapshot.byAuthId(row.AUTH_USER_ID);
      if (!valid) throw accessError(409, 'Reset hanya tersedia untuk akun aktif yang terhubung.');
      await supabase.recover(valid.email);
    });
    res.json({ ok: true, notice: 'Instruksi reset dikirim.' });
  });

  app.get(path('schools'), ...guard('schools'), async (_req, res) => {
    const snapshot = await directory.read();
    const directoryRows = snapshot.schools.map(row => schoolRow(snapshot, row));
    const source = await sheets.sync().catch(() => null);
    const results = source && !source.status?.lastError ? schoolCounts(source, directoryRows)
      : directoryRows.map(row => ({ ...row, studentCount: null }));
    res.json({ schools: results, cityEnabled: snapshot.tables.schools.headers.includes('CITY') });
  });

  app.post(path('schools'), ...guard('schools', 'create'), async (req, res) => {
    await writeIntent(req.user, 'school.create', req.body?.id, async snapshot => {
      await directory.save(snapshot, 'schools', null, validateSchoolInput(req.body, snapshot));
    });
    res.status(201).json({ ok: true });
  });

  app.put(path('schools/:id'), ...guard('schools', 'update'), async (req, res) => {
    await writeIntent(req.user, 'school.update', req.params.id, async snapshot => {
      const row = find(snapshot.schools, 'SCHOOL_ID', req.params.id);
      await directory.save(snapshot, 'schools', row.rowNumber, validateSchoolInput({ ...req.body, id: row.SCHOOL_ID }, snapshot, row));
    });
    res.json({ ok: true });
  });

  app.get(path('permissions'), ...guard('permissions'), async (_req, res) => {
    const snapshot = await directory.read();
    res.json({
      roles: snapshot.listedRoles.map(row => ({
        id: row.ROLE_ID, name: roleId(row.ROLE_NAME), description: row.DESCRIPTION,
        status: snapshot.tables.roles.headers.includes('STATUS') ? presentStatus(row.STATUS) : 'ACTIVE',
      })),
      modules, actions, rules: snapshot.rules, permissionTab: Boolean(snapshot.tables.permissions),
      roleStatus: snapshot.tables.roles.headers.includes('STATUS'),
    });
  });

  app.put(path('roles/:id'), ...guard('permissions', 'update'), async (req, res) => {
    await writeIntent(req.user, 'role.update', req.params.id, async snapshot => {
      const row = find(snapshot.listedRoles, 'ROLE_ID', req.params.id);
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const desired = String(req.body?.status || row.STATUS || 'ACTIVE').toUpperCase();
      if (description.length > 300 || !['ACTIVE','INACTIVE'].includes(desired) ||
        roleId(row.ROLE_NAME) === 'SUPER_ADMIN' && desired !== 'ACTIVE') throw accessError(400, 'Periksa deskripsi dan status role.');
      await directory.save(snapshot, 'roles', row.rowNumber, { DESCRIPTION: description, STATUS: desired });
    });
    res.json({ ok: true });
  });

  app.put(path('permissions'), ...guard('permissions', 'update'), async (req, res) => {
    await writeIntent(req.user, 'permission.update', roleId(req.body?.role), async snapshot => {
      const role = snapshot.lookupRole(req.body?.role), module = moduleId(req.body?.module);
      const flags = req.body?.allowed;
      if (!role || !modules.includes(module) || !Array.isArray(flags) || flags.some(action => !actions.includes(action)) ||
        (flags.length && !flags.includes('view'))) throw accessError(400, 'Periksa role, modul, dan izin baca.');
      const allowed = new Set(['STAFF' === role ? 'DOKUMEN' : '', 'OJT', 'PLACEMENT', 'ADMINISTRASI']
        .flatMap(dept => permissionSet(role, dept)[module] ?? []));
      if (role === 'TEACHER' && module === 'reports') ['view', 'export'].forEach(action => allowed.add(action));
      if (flags.some(action => !allowed.has(action)) || module === 'profile' ||
        role === 'SUPER_ADMIN' && ['users','schools','permissions','audit','settings'].includes(module)) {
        throw accessError(400, 'Izin ini melampaui batas role atau merupakan izin sistem.');
      }
      const rows = snapshot.tables.permissions?.rows ?? [];
      const matching = rows.filter(row => snapshot.lookupRole(row.ROLE) === role && moduleId(row.MODULE) === module);
      if (matching.length > 1) throw accessError(409, 'Izin ganda. Periksa tab PERMISSIONS.');
      await directory.save(snapshot, 'permissions', matching[0]?.rowNumber, {
        ROLE: role, MODULE: module, ...Object.fromEntries(actions.map(action => ['CAN_' + action.toUpperCase(), flags.includes(action) ? 'TRUE' : 'FALSE'])),
      });
    });
    res.json({ ok: true });
  });

  app.get(path('audit'), ...guard('audit'), async (_req, res) => res.json({ events: await audit.list() }));
  app.get(path('settings'), ...guard('settings'), async (_req, res) => {
    const snapshot = await directory.read();
    res.json({
      provider: config.provider, adminAvailable: supabase.adminAvailable, persistentSessions: config.serverless,
      tabs: config.tabs, permissionsTab: Boolean(snapshot.tables.permissions),
      missingUserColumns: ['DEPARTMENT','CREATED_AT','UPDATED_AT','LAST_LOGIN'].filter(name => !snapshot.tables.users.headers.includes(name)),
      missingRoleColumns: ['STATUS'].filter(name => !snapshot.tables.roles.headers.includes(name)),
    });
  });
}
