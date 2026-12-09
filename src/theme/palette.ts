import type { PaletteColorOptions, PaletteOptions } from '@mui/material/styles';
import { brand, grey, orange, red, green, blue, yellow } from './colors';

declare module '@mui/material/styles' {
  interface Palette {
    neutral: PaletteColor;
    green: PaletteColor;
    orange: PaletteColor;
    red: PaletteColor;
    yellow: PaletteColor;
  }

  interface PaletteOptions {
    neutral?: PaletteColorOptions;
    green?: PaletteColorOptions;
    orange?: PaletteColorOptions;
    red?: PaletteColorOptions;
    yellow?: PaletteColorOptions;
  }
  interface PaletteColor {
    lighter: string;
    darker: string;
  }
  interface SimplePaletteColorOptions {
    lighter?: string;
    darker?: string;
  }
}

const primary = {
  lighter: brand.light,
  light: brand.soft,
  main: brand.primary,
  dark: brand.hover,
  darker: brand.active,
  contrastText: brand.foreground,
};

const palette: PaletteOptions = {
  grey,
  text: {
    primary: '#0F3659',
    secondary: grey[800],
  },

  background: {
    default: brand.background,
    paper: brand.foreground,
  },

  action: {
    hover: brand.light,
    selected: brand.light,
  },

  neutral: {
    lighter: grey[50],
    light: grey[300],
    main: grey[500],
    dark: grey[700],
    darker: grey[900],
    contrastText: '#fff',
  },

  primary,

  secondary: {
    ...primary,
    main: brand.hover,
    dark: brand.active,
  },

  error: {
    lighter: red[50],
    light: red[300],
    main: red[500],
    dark: red[700],
    darker: red[900],
  },

  warning: {
    lighter: orange[50],
    light: orange[300],
    main: orange[500],
    dark: orange[700],
    darker: orange[900],
  },

  success: {
    lighter: green[50],
    light: green[300],
    main: green[500],
    dark: green[700],
    darker: green[900],
  },

  info: {
    lighter: blue[50],
    light: blue[300],
    main: blue[500],
  },

  green: {
    light: green[100],
    main: green[200],
    dark: green[400],
    darker: green[600],
  },

  orange: {
    main: orange[400],
  },

  red: {
    main: red[800],
  },

  yellow: {
    main: yellow[500],
  },
};

export default palette;
