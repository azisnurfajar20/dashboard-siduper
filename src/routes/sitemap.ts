import type { ComponentType } from 'react';
import type { SvgIconProps } from '@mui/material';
import { matchPath } from 'react-router-dom';
import DashboardIcon from 'components/icons/DashboardIcon';
import paths, { rootPaths } from './paths';

export type GroupId = 'main' | 'students' | 'school' | 'monitoring' | 'administration' | 'account';

export interface NavigationGroup {
  id: GroupId;
  name: string;
  disclosure?: { defaultOpen: boolean; icon: string };
}

export interface MenuItem {
  id: number;
  name: string;
  pathName: string;
  path: string;
  group: GroupId;
  order: number;
  permission: string;
  icon?: string;
  svgIcon?: ComponentType<SvgIconProps>;
  detailPath?: string;
  teacherGroup?: GroupId;
  supabaseOnly?: boolean;
  featured?: boolean;
}

export const navigationGroups: readonly NavigationGroup[] = [
  { id: 'main', name: 'Utama' },
  { id: 'students', name: 'Manajemen Siswa', disclosure: { defaultOpen: true, icon: 'mdi:folder-open-outline' } },
  { id: 'school', name: 'Monitoring Siswa' },
  { id: 'administration', name: 'Administrasi', disclosure: { defaultOpen: false, icon: 'mdi:shield-account-outline' } },
  { id: 'monitoring', name: 'Monitoring & Laporan' },
  { id: 'account', name: 'Akun' },
];

const sitemap: readonly MenuItem[] = [
  { id: 1, name: 'Ringkasan', pathName: 'dashboard', path: rootPaths.root, group: 'main', order: 10, permission: 'dashboard', svgIcon: DashboardIcon },
  { id: 9, name: 'Student Tracking', pathName: 'tracking', path: paths.tracking, detailPath: paths.studentProfile, group: 'main', order: 20, permission: 'tracking', featured: true, icon: 'mdi:account-school-outline' },
  { id: 10, name: 'Tindak Lanjut', pathName: 'attention', path: paths.attention, group: 'monitoring', order: 30, permission: 'attention', icon: 'mdi:clipboard-text-outline' },
  { id: 2, name: 'Data Siswa', pathName: 'students', path: paths.students, group: 'students', order: 40, permission: 'students', icon: 'mdi:account-group-outline' },
  { id: 5, name: 'Dokumen', pathName: 'documents', path: paths.documents, group: 'students', teacherGroup: 'school', order: 50, permission: 'documents', icon: 'mdi:file-document-outline' },
  { id: 4, name: 'OJT', pathName: 'ojt', path: paths.ojt, group: 'students', teacherGroup: 'school', order: 60, permission: 'ojt', icon: 'mdi:briefcase-clock-outline' },
  { id: 3, name: 'Placement', pathName: 'placement', path: paths.placement, group: 'students', teacherGroup: 'school', order: 70, permission: 'placement', icon: 'mdi:briefcase-outline' },
  { id: 6, name: 'ID Card', pathName: 'id-card', path: paths.idCard, group: 'students', order: 80, permission: 'id-card', icon: 'mdi:card-account-details-outline' },
  { id: 7, name: 'Laporan', pathName: 'reports', path: paths.reports, group: 'monitoring', teacherGroup: 'school', order: 90, permission: 'reports', icon: 'mdi:chart-line' },
  { id: 8, name: 'Status Data', pathName: 'data-status', path: paths.status, group: 'monitoring', order: 100, permission: 'settings', icon: 'mdi:database-outline' },
  { id: 11, name: 'User Management', pathName: 'manage-users', path: paths.manageUsers, group: 'administration', order: 110, permission: 'users', supabaseOnly: true, icon: 'mdi:account-cog-outline' },
  { id: 12, name: 'School Management', pathName: 'manage-schools', path: paths.manageSchools, group: 'administration', order: 120, permission: 'schools', supabaseOnly: true, icon: 'mdi:school-outline' },
  { id: 13, name: 'Role & Permissions', pathName: 'manage-permissions', path: paths.managePermissions, group: 'administration', order: 130, permission: 'permissions', supabaseOnly: true, icon: 'mdi:shield-key-outline' },
  { id: 14, name: 'Audit Log', pathName: 'audit', path: paths.audit, group: 'administration', order: 140, permission: 'audit', supabaseOnly: true, icon: 'mdi:history' },
  { id: 15, name: 'Pengaturan', pathName: 'settings', path: paths.settings, group: 'administration', order: 150, permission: 'settings', supabaseOnly: true, icon: 'mdi:cog-outline' },
  { id: 16, name: 'Profil Saya', pathName: 'profile', path: paths.profile, group: 'account', order: 160, permission: 'profile', icon: 'mdi:account-outline' },
];

export const groupFor = (item: MenuItem, role?: string) =>
  role === 'TEACHER' ? item.teacherGroup ?? item.group : item.group;

export function findNavigationItem(pathname: string) {
  return sitemap.find(item => matchPath(item.path, pathname) || (item.detailPath && matchPath(item.detailPath, pathname)));
}

export default sitemap;
