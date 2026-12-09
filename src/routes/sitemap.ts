import type { ComponentType } from 'react';
import type { SvgIconProps } from '@mui/material';
import paths, { rootPaths } from './paths';
import DashboardIcon from 'components/icons/DashboardIcon';

export interface MenuItem {
  id: number;
  name: string;
  pathName: string;
  path?: string;
  active?: boolean;
  icon?: string;
  svgIcon?: ComponentType<SvgIconProps>;
  items?: MenuItem[];
}

const sitemap: MenuItem[] = [
  { id: 1, name: 'Ringkasan', pathName: 'dashboard', path: rootPaths.root, svgIcon: DashboardIcon },
  { id: 9, name: 'Student Tracking', pathName: 'tracking', path: paths.tracking, icon: 'mdi:account-school-outline' },
  { id: 10, name: 'Tindak Lanjut', pathName: 'attention', path: paths.attention, icon: 'mdi:clipboard-text-outline' },
  { id: 2, name: 'Data Siswa', pathName: 'students', path: paths.students, icon: 'mdi:account-school-outline' },
  { id: 3, name: 'Placement', pathName: 'placement', path: paths.placement, icon: 'mdi:briefcase-outline' },
  { id: 4, name: 'OJT', pathName: 'ojt', path: paths.ojt, icon: 'mdi:clipboard-text-outline' },
  { id: 5, name: 'Dokumen', pathName: 'documents', path: paths.documents, icon: 'mdi:file-document-outline' },
  { id: 6, name: 'ID Card', pathName: 'id-card', path: paths.idCard, icon: 'mdi:card-account-details-outline' },
  { id: 7, name: 'Laporan', pathName: 'reports', path: paths.reports, icon: 'mdi:chart-line' },
  { id: 8, name: 'Status data', pathName: 'data-status', path: paths.status, icon: 'mdi:database-outline' },
];

export default sitemap;
