import { darken } from '@mui/material/styles';
import type { Components, Theme } from '@mui/material/styles';

const Chip: Components<Omit<Theme, 'components'>>['MuiChip'] = {
  styleOverrides: {
    outlined: ({ theme }) => ({
      height: theme.spacing(3),
      borderRadius: theme.shape.borderRadius * 2,
      fontFamily: theme.typography.body2.fontFamily,
      fontWeight: theme.typography.body2.fontWeight,
      fontSize: theme.typography.body2.fontSize,
      lineHeight: theme.typography.body2.lineHeight,
    }),
    filled: ({ theme, ownerState }) => {
      const color = ownerState.color ?? 'default';
      const tone = color === 'success' || color === 'warning' || color === 'error' || color === 'info'
        ? theme.palette[color] : undefined;
      return {
        height: theme.spacing(3),
        borderRadius: theme.shape.borderRadius * 2,
        fontSize: theme.typography.subtitle2.fontSize,
        fontWeight: theme.typography.fontWeightMedium,
        ...(color === 'default' && {
          backgroundColor: theme.palette.grey.A100,
          color: theme.palette.text.primary,
        }),
        ...(tone && {
          backgroundColor: tone.lighter,
          color: darken(tone.main, 0.68),
        }),
      };
    },
  },
};

export default Chip;
