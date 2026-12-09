export const rootPaths = { root: '/', pagesRoot: 'pages', authRoot: 'authentication' };

const paths = {
  signin: '/authentication/sign-in',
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
};

export const studentProfilePath = (id: string) => paths.tracking + '/' + encodeURIComponent(id);

export function trackingPath(filters: Record<string, string> = {}) {
  const search = new URLSearchParams(filters).toString();
  return paths.tracking + (search ? '?' + search : '');
}

export default paths;
