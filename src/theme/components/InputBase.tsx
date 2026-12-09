import { Theme } from '@mui/material';
import { Components } from '@mui/material/styles/components';

const InputBase: Components<Omit<Theme, 'components'>>['MuiInputBase'] = {
  styleOverrides: {
    inputTypeSearch: ({ theme }) => ({
      padding: `${theme.spacing(1.5, 3, 1.5, 1)} !important`,
      '&.MuiInputBase-inputSizeSmall': {
        padding: `${theme.spacing(1, 1.5, 1, 0.75)} !important`,
        fontSize: theme.typography.fontSize,
      },
    }),
    inputHiddenLabel: ({ theme }) => ({
      '&:not(.MuiInputBase-inputSizeSmall.MuiInputBase-inputTypeSearch)': {
        paddingTop: `${theme.spacing(2.125)} !important`,
        paddingBottom: `${theme.spacing(2.125)} !important`,
      },
    }),
  },
};

export default InputBase;
