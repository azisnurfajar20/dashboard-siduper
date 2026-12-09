import { Box, ButtonBase, Chip, Divider, IconButton, List, Stack, Toolbar, Tooltip, Typography } from '@mui/material';
import { useId } from 'react';
import { useLocation } from 'react-router-dom';
import IconifyIcon from 'components/base/IconifyIcon';
import { findNavigationItem } from 'routes/sitemap';
import type { GroupId, MenuItem, NavigationGroup } from 'routes/sitemap';
import paths from 'routes/paths';
import { landing, visibleNavigation } from 'siduper/access';
import { useWorkspace } from 'siduper/Workspace';
import CollapsedItems from './CollapsedItems';
import LogoHeader from './LogoHeader';
import NavItem from './NavItem';

export type NavigationPreferences = Partial<Record<GroupId, { open: boolean; pathname: string }>>;

interface SidebarContentProps {
  compact?: boolean;
  onToggleCompact?: () => void;
  onNavigate?: () => void;
  preferences: NavigationPreferences;
  onToggleGroup: (group: GroupId, open: boolean, pathname: string) => void;
}

const headingStyle = { fontSize: 11, fontWeight: 600, lineHeight: 1.4, letterSpacing: '0.045em', textTransform: 'uppercase' };

function SidebarGroup({ group, activeId, compact, open, onToggle, onNavigate, connection }: {
  group: NavigationGroup & { items: MenuItem[] }; activeId?: number; compact: boolean; open: boolean;
  onToggle: () => void; onNavigate?: () => void; connection?: string;
}) {
  const id = useId();
  const disclosure = group.id === 'administration' || group.items.length > 1 ? group.disclosure : undefined;
  return (
    <Box component="section" aria-label={group.name}
      sx={{ flexShrink: 0, mt: group.id === 'account' ? 'auto' : undefined, pt: group.id === 'account' ? 1.25 : 0 }}>
      {group.id === 'account' && <Divider sx={{ mb: 1 }} />}
      {disclosure ? (
        <Tooltip title={compact ? group.name : ''} placement="right" disableInteractive>
          <ButtonBase onClick={onToggle} aria-label={compact ? group.name : undefined} aria-expanded={open} aria-controls={id}
            sx={{
              ...headingStyle, width: '100%', minHeight: 34, px: compact ? 0 : 1.5, gap: 0.5,
              justifyContent: compact ? 'center' : 'space-between', borderRadius: 2, color: 'text.secondary',
              '&:hover': { bgcolor: 'action.hover', color: 'primary.darker' },
              '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '-2px' },
            }}>
            {compact ? <IconifyIcon icon={disclosure.icon} fontSize={19} /> : group.name}
            <IconifyIcon icon="ph:caret-down-bold" fontSize={11} sx={{
              transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 170ms',
              '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }} />
          </ButtonBase>
        </Tooltip>
      ) : compact ? (group.id !== 'main' && group.id !== 'account' && <Divider sx={{ mb: 0.75 }} />) : (
        <Typography component="h2" sx={{ ...headingStyle, color: 'text.secondary', px: 1.5, py: 0.75 }}>{group.name}</Typography>
      )}
      <Box id={id}>
        {disclosure ? (
          <CollapsedItems items={group.items} open={open} activeId={activeId} compact={compact} onNavigate={onNavigate} />
        ) : (
          <List disablePadding>
            {group.items.map(item => <NavItem key={item.id} item={item} active={item.id === activeId}
              compact={compact} onNavigate={onNavigate} />)}
          </List>
        )}
      </Box>
      {connection && !compact && <Chip size="small" variant="outlined" label={connection}
        sx={{ mt: 0.75, ml: 1.5, maxWidth: 'calc(100% - 24px)', color: 'text.secondary', borderColor: 'divider' }} />}
    </Box>
  );
}

const SidebarContent = ({ compact = false, onToggleCompact, onNavigate, preferences, onToggleGroup }: SidebarContentProps) => {
  const { user, data, loading, sourceError } = useWorkspace();
  const { pathname } = useLocation();
  const activeItem = findNavigationItem(pathname);
  const connected = data.status?.connection === 'connected' && !sourceError;
  const connection = loading ? 'Google Sheets – Sinkronisasi' : connected ? 'Google Sheets – Terhubung' : 'Google Sheets – Perlu diperiksa';
  const toggleLabel = compact ? 'Perluas sidebar' : 'Ringkas sidebar';
  return (
    <>
      <Toolbar disableGutters sx={{
        flexShrink: 0, px: compact ? 0 : 2.5, minHeight: compact ? 108 : 92, gap: 0.5,
        flexDirection: compact ? 'column' : 'row', justifyContent: 'center',
      }}>
        <LogoHeader onNavigate={onNavigate} home={landing(user)} compact={compact}
          sx={{ flexGrow: compact ? 0 : 1, '& svg': { fontSize: compact ? 32 : 40 }, '& span': { fontSize: '1.18rem' } }} />
        {onToggleCompact && <Tooltip title={toggleLabel} placement={compact ? 'right' : 'bottom'}>
          <IconButton size="small" aria-label={toggleLabel} aria-controls="siduper-desktop-navigation"
            onClick={onToggleCompact} sx={{ width: 36, height: 36, color: 'primary.main' }}>
            <IconifyIcon icon={compact ? 'mdi:chevron-right' : 'mdi:chevron-left'} fontSize={22} />
          </IconButton>
        </Tooltip>}
        {!onToggleCompact && onNavigate && <IconButton size="small" aria-label="Tutup navigasi" onClick={onNavigate}
          sx={{ width: 40, height: 40, color: 'primary.main' }}>
          <IconifyIcon icon="mdi:close" fontSize={22} />
        </IconButton>}
      </Toolbar>
      <Stack sx={{ gap: 1.15, minHeight: 0, flex: 1, overflowY: 'auto', overflowX: 'hidden', px: compact ? 1 : 2, pb: 2 }}>
        {visibleNavigation(user).map(group => {
          const hasActive = group.items.some(item => item === activeItem);
          const preference = preferences[group.id];
          const open = hasActive && preference?.pathname !== pathname ? true : preference?.open ?? group.disclosure?.defaultOpen ?? true;
          const hasConnection = group.items.some(item => item.path === paths.status);
          return <SidebarGroup key={group.id} group={group} activeId={activeItem?.id} open={open}
            onToggle={() => onToggleGroup(group.id, !open, pathname)} compact={compact} onNavigate={onNavigate}
            connection={hasConnection ? connection : undefined} />;
        })}
      </Stack>
    </>
  );
};

export default SidebarContent;
