import paths from 'routes/paths';
import sitemap, { findNavigationItem, groupFor, navigationGroups } from 'routes/sitemap';
import type { MenuItem } from 'routes/sitemap';
import type { Tab, User } from './data';

export const tabPermission: Record<Tab, string> = {
  'Data Siswa': 'students', 'Data Siswa Duper': 'students', 'Data Proses Dokumen': 'documents',
  'Data Proses OJT': 'ojt', 'Data Proses Placement': 'placement',
};

export function canUse(user: User | null | undefined, module: string, action = 'view') {
  return Boolean(user?.permissions && Object.hasOwn(user.permissions, module) && user.permissions[module].includes(action));
}

const canOpenMenu = (user: User | null | undefined, item: MenuItem) =>
  (!item.supabaseOnly || user?.provider === 'supabase') && canUse(user, item.permission);

export function allowsRoute(user: User | null | undefined, pathname: string) {
  const item = findNavigationItem(pathname);
  return Boolean(item && canOpenMenu(user, item));
}

export function visibleNavigation(user: User | null | undefined) {
  const visible = sitemap.filter(item => canOpenMenu(user, item)).sort((first, second) => first.order - second.order);
  return navigationGroups.flatMap(group => {
    const items = visible.filter(item => groupFor(item, user?.role) === group.id);
    return items.length ? [{ ...group, items }] : [];
  });
}

export const mayLoadData = (user: User | null | undefined) =>
  ['dashboard','tracking','attention','students','documents','ojt','placement','id-card','reports'].some(module => canUse(user, module));

export const landing = (user: User | null | undefined) =>
  sitemap.find(item => canOpenMenu(user, item))?.path ?? paths.profile;
