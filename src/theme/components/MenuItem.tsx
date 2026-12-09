import { Theme } from '@mui/material';
import { Components } from '@mui/material/styles/components';

const MenuItem: Components<Omit<Theme, 'components'>>['MuiMenuItem'] = {
  defaultProps: {},
  styleOverrides: {
    root: ({ theme }) => ({
      whiteSpace: 'normal',
      overflowWrap: 'anywhere',
      '&:hover, &.Mui-focusVisible': {
        backgroundColor: theme.palette.action.hover,
        color: theme.palette.primary.darker,
      },
      '&.Mui-selected': {
        backgroundColor: theme.palette.primary.main,
        color: theme.palette.primary.contrastText,
        '&:hover, &.Mui-focusVisible': { backgroundColor: theme.palette.primary.dark },
        '&:active': { backgroundColor: theme.palette.primary.darker },
      },
    }),
  },
};

export default MenuItem;
