import { Theme } from '@mui/material';
import { Components } from '@mui/material/styles/components';

const PaginationItem: Components<Omit<Theme, 'components'>>['MuiPaginationItem'] = {
  defaultProps: {},
  styleOverrides: {
    text: ({ theme }) => ({
      fontFamily: theme.typography.body1.fontFamily,
      fontSize: theme.typography.fontSize,
      '&.Mui-selected': {
        color: theme.palette.primary.contrastText,
        backgroundColor: theme.palette.primary.main,
      },
      '&.Mui-selected:hover': {
        backgroundColor: theme.palette.primary.dark,
      },
      '&.Mui-selected:active': {
        backgroundColor: theme.palette.primary.darker,
      },
    }),
  },
};

export default PaginationItem;
