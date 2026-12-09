import { Button, Stack, Typography } from '@mui/material';
import { decomposeColor } from '@mui/material/styles';
import { Link } from 'react-router-dom';
import Image from 'components/base/Image';
import errorImg from 'assets/404-page.webp';
import { brand } from 'theme/colors';

function brandIllustrationFilter() {
  const source = [93, 95, 239];
  const target = decomposeColor(brand.primary).values;
  // Shift pixels by their blue-red difference. Neutral pixels and the original artwork stay intact.
  const matrix = source.flatMap((channel, index) => {
    const shift = (target[index] - channel) / (source[2] - source[0]);
    return [Number(index === 0) - shift, Number(index === 1), Number(index === 2) + shift, 0, 0];
  }).concat([0, 0, 0, 1, 0]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"><filter id="accent" color-interpolation-filters="sRGB"><feColorMatrix values="${matrix.join(' ')}"/></filter></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}#accent")`;
}

const illustrationFilter = brandIllustrationFilter();

const Page404 = () => (
  <Stack component="main" alignItems="center" justifyContent="center" spacing={3} sx={{ minHeight: '100vh', px: 3, py: 5, bgcolor: 'background.paper' }}>
    <Image src={errorImg} alt="" sx={{ width: 'min(100%, 420px)', maxHeight: 300, objectFit: 'contain', filter: illustrationFilter }} />
    <Typography component="h1" variant="h3" textAlign="center">Halaman tidak ditemukan</Typography>
    <Button variant="contained" component={Link} to="/">Ke ringkasan</Button>
  </Stack>
);

export default Page404;
