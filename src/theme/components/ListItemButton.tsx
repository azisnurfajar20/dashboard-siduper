import { Components, Theme } from '@mui/material';

const ListItemButton: Components<Omit<Theme, 'components'>>['MuiListItemButton'] = {
  styleOverrides: {
    gutters: ({ theme }) => ({
      borderRadius: theme.shape.borderRadius * 4,
      '&:hover': {
        backgroundColor: theme.palette.action.hover,
        color: theme.palette.primary.darker,
      },

      '&.Mui-selected': {
        backgroundColor: theme.palette.primary.main,
        color: theme.palette.primary.contrastText,
        '& .MuiListItemIcon-root': { color: 'inherit' },
        '&:hover': {
          backgroundColor: theme.palette.primary.dark,
        },
        '&:active': { backgroundColor: theme.palette.primary.darker },
      },
      '&:active': { backgroundColor: theme.palette.primary.light },
    }),
  },
};
export default ListItemButton;
