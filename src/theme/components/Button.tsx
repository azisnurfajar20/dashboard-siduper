import { Components, Theme } from '@mui/material';

const Button: Components<Omit<Theme, 'components'>>['MuiButton'] = {
  defaultProps: {
    disableElevation: true,
  },
  styleOverrides: {
    root: ({ theme }) => ({
      textTransform: 'none',
      borderRadius: theme.shape.borderRadius * 2,
      fontSize: theme.typography.htmlFontSize, // 16px
      padding: theme.spacing(1, 2), // 8px, 16px
      lineHeight: 1.5,
    }),

    sizeSmall: ({ theme }) => ({
      fontSize: theme.typography.fontSize, // 14px
      padding: theme.spacing(0.75, 1.25), // 6px, 10px
    }),

    sizeLarge: ({ theme }) => ({
      fontSize: theme.typography.fontSize + 4, // 18px
      padding: theme.spacing(1.25, 2.75), // 10px, 22px
    }),

    containedPrimary: ({ theme }) => ({
      fontWeight: 600,
      '&:active': { backgroundColor: theme.palette.primary.darker },
    }),

    outlinedPrimary: ({ theme }) => ({
      color: theme.palette.primary.main,
      borderColor: theme.palette.primary.main,
      '&:hover': {
        color: theme.palette.primary.dark,
        borderColor: theme.palette.primary.dark,
        backgroundColor: theme.palette.primary.lighter,
      },
      '&:active': {
        color: theme.palette.primary.darker,
        borderColor: theme.palette.primary.darker,
      },
    }),

    textPrimary: ({ theme }) => ({
      '&:hover': { backgroundColor: theme.palette.primary.lighter, color: theme.palette.primary.dark },
      '&:active': { color: theme.palette.primary.darker },
    }),

    startIcon: {
      '& > *:first-of-type': {
        fontSize: 16,
      },
    },
    endIcon: {
      '& > *:first-of-type': {
        fontSize: 14,
      },
    },
  },
};

export default Button;
