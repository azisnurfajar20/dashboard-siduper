import { Link, Typography } from '@mui/material';

const Footer = () => (
  <Typography variant="subtitle2" color="text.primary" component="footer" sx={{ pt: 3.75, textAlign: { xs: 'center', md: 'right' } }}>
    Sistem SIDUPER · Tema <Link href="https://themewagon.com/" target="_blank" rel="noopener noreferrer">ThemeWagon</Link>
  </Typography>
);

export default Footer;
