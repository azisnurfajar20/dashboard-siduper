import { JWT } from 'google-auth-library';
import { accessError, actions, moduleId, modules, norm, permissionSet, roleId, roles, staffModule } from './permissions.mjs';

const schema = {
  users: ['USER_ID', 'AUTH_USER_ID', 'USERNAME', 'EMAIL', 'FULL_NAME', 'ROLE', 'SCHOOL_ID', 'STATUS'],
  roles: ['ROLE_ID', 'ROLE_NAME', 'DESCRIPTION'],
  schools: ['SCHOOL_ID', 'SCHOOL_NAME', 'STATUS'],
  permissions: ['ROLE', 'MODULE', ...actions.map(action => 'CAN_' + action.toUpperCase())],
};
const text = value => String(value ?? '').trim();
const safeId = value => /^[A-Za-z0-9][\w.-]{0,79}$/u.test(value);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const usernamePattern = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const status = value => text(value).toUpperCase();
const on = value => ['ACTIVE', 'AKTIF'].includes(status(value));
const truthy = new Set(['true', '1', 'yes', 'ya']);
const falsy = new Set(['false', '0', 'no', 'tidak', '']);
const rangeName = name => "'" + name.replaceAll("'", "''") + "'";

const schemaError = kind => accessError(503, `Struktur tab ${kind.toUpperCase()} pada User Management belum valid.`, 'DIRECTORY_SCHEMA');
export function parseTable(kind, values = []) {
  const headers = (values[0] ?? []).map(value => text(value).toUpperCase());
  const nonempty = headers.filter(Boolean);
  if (new Set(nonempty).size !== nonempty.length || schema[kind].some(key => !headers.includes(key))) throw schemaError(kind);
  const rows = values.slice(1).flatMap((row, index) => {
    if (!row.some(cell => text(cell))) return [];
    const record = Object.fromEntries(headers.flatMap((key, col) => key ? [[key, text(row[col])]] : []));
    return [{ ...record, rowNumber: index + 2 }];
  });
  return { headers, rows };
}

const unique = (items, predicate) => {
  const matches = items.filter(predicate);
  return matches.length === 1 ? matches[0] : undefined;
};

export function directorySnapshot(tables) {
  const users = tables.users.rows, schools = tables.schools.rows, listedRoles = tables.roles.rows;
  function roleEntry(value) {
    return unique(listedRoles, row => roleId(row.ROLE_NAME) === roleId(value) || norm(row.ROLE_ID) === norm(value));
  }
  function lookupRole(value) {
    const entry = roleEntry(value);
    const role = roleId(entry?.ROLE_NAME);
    if (!entry || (tables.roles.headers.includes('STATUS') && !on(entry.STATUS)) || !roles.includes(role)) return '';
    return role;
  }
  const rules = (tables.permissions?.rows ?? []).flatMap(row => {
    const role = roleId(roleEntry(row.ROLE)?.ROLE_NAME), module = moduleId(row.MODULE);
    if (!roles.includes(role) || !modules.includes(module)) throw schemaError('permissions');
    const allowed = [];
    for (const action of actions) {
      const val = norm(row['CAN_' + action.toUpperCase()]);
      if (!truthy.has(val) && !falsy.has(val)) throw schemaError('permissions');
      if (truthy.has(val)) allowed.push(action);
    }
    return [{ role, module, allowed }];
  });
  function schoolFor(value) {
    const school = unique(schools, item => norm(item.SCHOOL_ID) === norm(value));
    if (!school || !safeId(school.SCHOOL_ID) || !school.SCHOOL_NAME || !on(school.STATUS)) return undefined;
    if (schools.filter(item => norm(item.SCHOOL_NAME) === norm(school.SCHOOL_NAME)).length !== 1) return undefined;
    return school;
  }
  function resolve(row) {
    if (!row || !on(row.STATUS) || !safeId(row.USER_ID) || !uuid.test(row.AUTH_USER_ID) ||
      !row.FULL_NAME || !emailPattern.test(row.EMAIL) || !usernamePattern.test(norm(row.USERNAME))) return undefined;
    for (const key of ['USER_ID','AUTH_USER_ID','USERNAME','EMAIL']) {
      if (users.filter(item => norm(item[key]) === norm(row[key])).length !== 1) return undefined;
    }
    const role = lookupRole(row.ROLE), school = row.SCHOOL_ID ? schoolFor(row.SCHOOL_ID) : undefined;
    const department = row.DEPARTMENT || '';
    if (!role || (role === 'TEACHER' && !school) || (role === 'STAFF' && !staffModule(department))) return undefined;
    return {
      id: row.USER_ID, authUserId: row.AUTH_USER_ID, username: row.USERNAME, email: row.EMAIL, name: row.FULL_NAME, role,
      provider: 'supabase', department, schoolId: school?.SCHOOL_ID ?? '', schoolName: school?.SCHOOL_NAME ?? '',
      permissions: permissionSet(role, department, rules),
    };
  }
  return {
    tables, users, schools, listedRoles, rules, schoolFor, lookupRole,
    byUsername: username => resolve(unique(users, row => norm(row.USERNAME) === norm(username))),
    byEmail: email => resolve(unique(users, row => norm(row.EMAIL) === norm(email))),
    byAuthId: id => resolve(unique(users, row => norm(row.AUTH_USER_ID) === norm(id))),
  };
}

const column = number => {
  let result = '';
  for (let n = number; n > 0; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result;
  return result;
};

export function createDirectory({ spreadsheetId, tabs, credentials, auth, writeLock = work => work(), now = () => Date.now() }) {
  const base = 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId;
  const api = auth ?? new JWT({ email: credentials.client_email, key: credentials.private_key, scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  const request = (url, method = 'GET', data) => api.request({ url, method, data, retry: false, timeout: 15000 });
  let reading, cached, queue = Promise.resolve();
  async function load() {
    let meta, values;
    try {
      meta = (await request(base + '?fields=sheets(properties(title))')).data;
      const available = new Set(meta.sheets?.map(sheet => sheet.properties.title));
      const kinds = Object.keys(tabs).filter(kind => kind !== 'permissions' || available.has(tabs[kind]));
      if (kinds.some(kind => !available.has(tabs[kind]))) throw schemaError('wajib');
      const url = new URL(base + '/values:batchGet');
      for (const kind of kinds) url.searchParams.append('ranges', rangeName(tabs[kind]) + '!A:ZZ');
      url.searchParams.set('valueRenderOption', 'FORMATTED_VALUE');
      values = (await request(url.href)).data.valueRanges;
      if (!Array.isArray(values) || values.length !== kinds.length) throw schemaError('wajib');
      return directorySnapshot(Object.fromEntries(kinds.map((kind, index) => [kind, parseTable(kind, values[index]?.values)])));
    } catch (error) {
      if (error.code === 'DIRECTORY_SCHEMA') throw error;
      const status = Number(error.response?.status || error.status);
      const messages = {
        429: 'Kuota baca Google Sheets sementara tercapai. Tunggu sekitar satu menit lalu coba lagi.',
        403: 'Akses akun layanan ke Google Sheet User Management ditolak. Periksa izin Viewer dan Sheets API.',
        404: 'Google Sheet User Management tidak ditemukan. Periksa GOOGLE_SHEETS_USER_SPREADSHEET_ID dan izin akun layanan.',
      };
      throw accessError(503, messages[status] || 'User Management Google Sheets tidak dapat diverifikasi. Coba lagi setelah koneksi pulih.', 'DIRECTORY_UNAVAILABLE');
    }
  }
  const read = () => {
    if (cached && now() - cached.at < 5000) return Promise.resolve(cached.value);
    reading ??= load().then(value => { cached = { value, at: now() }; return value; }).catch(error => { cached = undefined; throw error; }).finally(() => { reading = undefined; });
    return reading;
  };
  const locked = action => {
    const next = queue.then(() => writeLock(action));
    queue = next.catch(() => {});
    return next;
  };
  async function save(snapshot, kind, rowNumber, values) {
    cached = undefined;
    const headers = snapshot.tables[kind]?.headers;
    if (!headers) throw accessError(409, `Siapkan tab ${tabs[kind]} sebelum menyimpan.`);
    try {
      if (!rowNumber) {
        const range = rangeName(tabs[kind]) + '!A:' + column(headers.length);
        await request(base + '/values/' + encodeURIComponent(range) + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',
          'POST', { values: [headers.map(key => values[key] ?? '')] });
      } else {
        const data = headers.flatMap((key, i) => Object.hasOwn(values, key) ? [{
          range: rangeName(tabs[kind]) + '!' + column(i + 1) + rowNumber, values: [[values[key]]],
        }] : []);
        if (data.length) await request(base + '/values:batchUpdate', 'POST', { valueInputOption: 'RAW', data });
      }
    } catch { throw accessError(503, 'Perubahan User Management belum dapat dikonfirmasi. Periksa izin tulis dan sinkronisasi.', 'DIRECTORY_WRITE'); }
    finally { cached = undefined; }
  }
  return { read, save, locked };
}

export function validateUserInput(input, snapshot, existing) {
  if (!input || ['name','username','email','role','schoolId','department','status'].some(field =>
    input[field] !== undefined && typeof input[field] !== 'string')) throw accessError(400, 'Format profil pengguna tidak valid.');
  const name = text(input?.name), username = norm(input?.username), email = norm(input?.email), role = roleId(input?.role);
  const schoolId = text(input?.schoolId), department = status(input?.department), active = status(input?.status);
  if (!name || name.length > 160 || !usernamePattern.test(username) || !emailPattern.test(email) || email.length > 254 ||
      !snapshot.lookupRole(role) || !['ACTIVE','INACTIVE'].includes(active) || department.length > 60) {
    throw accessError(400, 'Periksa nama, username, email, role, dan status akun.');
  }
  if (schoolId && !snapshot.schoolFor(schoolId) || role === 'TEACHER' && !schoolId) throw accessError(400, 'Pilih sekolah aktif yang unik.');
  if (role === 'STAFF' && (!snapshot.tables.users.headers.includes('DEPARTMENT') || !staffModule(department))) {
    throw accessError(400, 'Tambah header DEPARTMENT dan pilih divisi staf yang valid.');
  }
  if (snapshot.users.some(row => row.USER_ID !== existing?.USER_ID && (norm(row.USERNAME) === username || norm(row.EMAIL) === email))) {
    throw accessError(409, 'Username atau email sudah digunakan.');
  }
  return { FULL_NAME: name, USERNAME: username, EMAIL: email, ROLE: role, SCHOOL_ID: schoolId, DEPARTMENT: department, STATUS: active };
}

export function validateSchoolInput(input, snapshot, existing) {
  if (!input || ['id','name','city','status'].some(field => input[field] !== undefined && typeof input[field] !== 'string')) {
    throw accessError(400, 'Format sekolah tidak valid.');
  }
  const id = text(input?.id), name = text(input?.name), city = text(input?.city), live = status(input?.status);
  if (!safeId(id) || existing && id !== existing.SCHOOL_ID || !name || name.length > 180 || city.length > 100 || !['ACTIVE','INACTIVE'].includes(live)) {
    throw accessError(400, 'Periksa ID, nama, kota, dan status sekolah. ID sekolah yang sudah digunakan tetap.');
  }
  if (snapshot.schools.some(row => row !== existing && (norm(row.SCHOOL_ID) === norm(id) || norm(row.SCHOOL_NAME) === norm(name)))) {
    throw accessError(409, 'ID atau nama sekolah sudah digunakan.');
  }
  return { SCHOOL_ID: id, SCHOOL_NAME: name, CITY: city, STATUS: live };
}
