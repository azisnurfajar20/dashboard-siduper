export const rootPaths = { root: '/', pagesRoot: 'pages', authRoot: 'authentication' };

const paths = {
  signin: '/authentication/sign-in',
  forgot: '/authentication/forgot-password',
  reset: '/authentication/reset-password',
  signup: '/authentication/sign-up',
  students: '/data-siswa',
  tracking: '/student-tracking',
  studentProfile: '/student-tracking/:studentId',
  attention: '/tindak-lanjut',
  placement: '/placement',
  ojt: '/ojt',
  documents: '/dokumen',
  idCard: '/id-card',
  reports: '/laporan',
  status: '/status-data',
  manageUsers: '/admin/pengguna',
  manageSchools: '/admin/sekolah',
  managePermissions: '/admin/izin',
  audit: '/admin/audit',
  settings: '/admin/pengaturan',
  profile: '/profil-saya',
};

export const studentProfilePath = (id: string) => paths.tracking + '/' + encodeURIComponent(id);

export function trackingPath(filters: Record<string, string> = {}) {
  const search = new URLSearchParams(filters).toString();
  return paths.tracking + (search ? '?' + search : '');
}

export default paths;
