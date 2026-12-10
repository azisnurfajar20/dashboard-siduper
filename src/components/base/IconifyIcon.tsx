import { Box } from '@mui/material';
import type { BoxProps } from '@mui/material';
import { Icon } from '@iconify/react';
import accountSchool from '@iconify-icons/mdi/account-school-outline';
import briefcase from '@iconify-icons/mdi/briefcase-outline';
import clipboard from '@iconify-icons/mdi/clipboard-text-outline';
import fileDocument from '@iconify-icons/mdi/file-document-outline';
import card from '@iconify-icons/mdi/card-account-details-outline';
import chart from '@iconify-icons/mdi/chart-line';
import database from '@iconify-icons/mdi/database-outline';
import menu from '@iconify-icons/mdi/menu';
import logout from '@iconify-icons/mdi/logout';
import tray from '@iconify-icons/mdi/tray';
import refresh from '@iconify-icons/mdi/refresh';
import pencil from '@iconify-icons/mdi/pencil-outline';
import trash from '@iconify-icons/mdi/trash-can-outline';
import plus from '@iconify-icons/mdi/plus';
import caret from '@iconify-icons/ph/caret-down-bold';
import magnifier from '@iconify-icons/gravity-ui/magnifier';
import notification from '@iconify-icons/clarity/notification-line';
import visible from '@iconify-icons/material-symbols-light/visibility-outline-rounded';
import hidden from '@iconify-icons/material-symbols-light/visibility-off-outline-rounded';
import accountGroup from '@iconify-icons/mdi/account-group-outline';
import briefcaseClock from '@iconify-icons/mdi/briefcase-clock-outline';
import accountCog from '@iconify-icons/mdi/account-cog-outline';
import school from '@iconify-icons/mdi/school-outline';
import shieldKey from '@iconify-icons/mdi/shield-key-outline';
import history from '@iconify-icons/mdi/history';
import cog from '@iconify-icons/mdi/cog-outline';
import account from '@iconify-icons/mdi/account-outline';
import folderOpen from '@iconify-icons/mdi/folder-open-outline';
import shieldAccount from '@iconify-icons/mdi/shield-account-outline';
import chevronLeft from '@iconify-icons/mdi/chevron-left';
import chevronRight from '@iconify-icons/mdi/chevron-right';
import close from '@iconify-icons/mdi/close';
import silverwareForkKnife from '@iconify-icons/mdi/silverware-fork-knife';
import chefHat from '@iconify-icons/mdi/chef-hat';
import broom from '@iconify-icons/mdi/broom';
import coffee from '@iconify-icons/mdi/coffee';
import bakery from '@iconify-icons/mdi/bakery';
import arrowRight from '@iconify-icons/mdi/arrow-right';

const localIcons = {
  'mdi:account-school-outline': accountSchool,
  'mdi:briefcase-outline': briefcase,
  'mdi:clipboard-text-outline': clipboard,
  'mdi:file-document-outline': fileDocument,
  'mdi:card-account-details-outline': card,
  'mdi:chart-line': chart,
  'mdi:database-outline': database,
  'mdi:menu': menu,
  'mdi:logout': logout,
  'mdi:tray': tray,
  'mdi:refresh': refresh,
  'mdi:pencil-outline': pencil,
  'mdi:trash-can-outline': trash,
  'mdi:plus': plus,
  'ph:caret-down-bold': caret,
  'gravity-ui:magnifier': magnifier,
  'clarity:notification-line': notification,
  'material-symbols-light:visibility-outline-rounded': visible,
  'material-symbols-light:visibility-off-outline-rounded': hidden,
  'mdi:account-group-outline': accountGroup,
  'mdi:briefcase-clock-outline': briefcaseClock,
  'mdi:account-cog-outline': accountCog,
  'mdi:school-outline': school,
  'mdi:shield-key-outline': shieldKey,
  'mdi:history': history,
  'mdi:cog-outline': cog,
  'mdi:account-outline': account,
  'mdi:folder-open-outline': folderOpen,
  'mdi:shield-account-outline': shieldAccount,
  'mdi:chevron-left': chevronLeft,
  'mdi:chevron-right': chevronRight,
  'mdi:close': close,
  'mdi:silverware-fork-knife': silverwareForkKnife,
  'mdi:chef-hat': chefHat,
  'mdi:broom': broom,
  'mdi:coffee': coffee,
  'mdi:bakery': bakery,
  'mdi:arrow-right': arrowRight,
};

const IconifyIcon = ({ icon, ...rest }: BoxProps & { icon: string }) => (
  <Box component={Icon} icon={localIcons[icon as keyof typeof localIcons] ?? icon} aria-hidden="true" {...rest} />
);

export default IconifyIcon;
