export const roles = ['SUPER_ADMIN', 'ADMIN', 'STAFF', 'TEACHER'];
export const actions = ['view', 'create', 'update', 'delete', 'export'];
export const modules = ['dashboard', 'tracking', 'attention', 'students', 'documents', 'ojt', 'placement', 'id-card', 'reports', 'users', 'schools', 'permissions', 'audit', 'settings', 'profile'];
export const tabModules = Object.freeze({
  'Data Siswa': 'students', 'Data Siswa Duper': 'students', 'Data Proses Dokumen': 'documents',
  'Data Proses OJT': 'ojt', 'Data Proses Placement': 'placement',
});
const operations = ['students', 'documents', 'ojt', 'placement', 'id-card'];
const management = ['users', 'schools', 'permissions', 'audit', 'settings'];
const writes = ['view', 'create', 'update', 'delete'];
const part = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
export const norm = value => part(value).toLowerCase();
export const roleId = value => {
  const role = norm(value).replace(/[ -]/g, '_').toUpperCase();
  return role === 'STAF' ? 'STAFF' : role;
};
export const moduleId = value => norm(value).replace(/[ _]/g, '-');
export const departmentChoices = ['DOKUMEN', 'OJT', 'PLACEMENT', 'ADMINISTRASI'];
const departmentModule = {
  dokumen: 'documents', document: 'documents', documents: 'documents',
  ojt: 'ojt', placement: 'placement', administrasi: 'students', students: 'students',
};
export const staffModule = department => Object.hasOwn(departmentModule, norm(department)) ? departmentModule[norm(department)] : undefined;

export function permissionSet(role, department, rules = [], legacy = false) {
  const allowed = {};
  const grant = (list, rights = ['view']) => {
    for (const module of list) allowed[module] = [...rights];
  };
  grant(['dashboard', 'profile']);
  if (role === 'SUPER_ADMIN' || role === 'ADMIN' || legacy && role === 'STAFF') {
    grant(['tracking', 'attention']);
    grant(operations, writes);
    grant(['reports'], ['view', 'export']);
  }
  if (role === 'SUPER_ADMIN') grant(management, actions);
  if (legacy) grant(['settings']);
  if (role === 'STAFF') {
    const module = staffModule(department);
    if (module) grant([module], writes);
  }
  if (role === 'TEACHER') grant(['tracking', 'documents', 'ojt', 'placement']);
  const owned = rules.filter(rule => rule.role === role);
  const constrained = Object.create(null);
  for (const [module, rights] of Object.entries(allowed)) {
    if (!owned.length || module === 'profile' || (role === 'SUPER_ADMIN' && management.includes(module))) {
      constrained[module] = rights;
      continue;
    }
    const match = owned.filter(rule => rule.module === module);
    if (match.length === 1 && match[0].allowed.includes('view')) {
      constrained[module] = rights.filter(action => match[0].allowed.includes(action));
    }
  }
  if (role === 'TEACHER') {
    const exportRules = owned.filter(rule => rule.module === 'reports');
    if (exportRules.length === 1 && exportRules[0].allowed.includes('view') && exportRules[0].allowed.includes('export')) {
      constrained.reports = ['view', 'export'];
    }
  }
  return constrained;
}

export function can(user, module, action = 'view') {
  return Boolean(user && Object.hasOwn(user.permissions ?? {}, module) && user.permissions[module].includes(action));
}

export function accessError(status, message, code) {
  return Object.assign(new Error(message), { status, code, publicMessage: message });
}

export function requirePermission(module, action = 'view') {
  return (req, res, next) => can(req.user, module, action) ? next()
    : res.status(403).json({ error: 'Anda tidak memiliki izin untuk tindakan ini.' });
}
