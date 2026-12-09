import { Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import IconifyIcon from 'components/base/IconifyIcon';

export interface SummaryItem {
  value: number | null;
  label: string;
  caption: string;
  bgColor: string;
  iconBackgroundColor: string;
  icon: string;
}

const SaleCard = ({ item, loading }: { item: SummaryItem; loading?: boolean }) => (
  <Card sx={{ borderRadius: 4, bgcolor: item.bgColor, height: '100%' }}>
    <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
      <Stack sx={{ width: 40, height: 40, borderRadius: '50%', bgcolor: item.iconBackgroundColor,
        justifyContent: 'center', alignItems: 'center', mb: 2 }}>
        <IconifyIcon icon={item.icon} sx={{ fontSize: 22, color: 'common.white' }} />
      </Stack>
      <Typography variant="h3" component="p" color="primary.darker" mb={0.5}>
        {loading ? <Skeleton width={48} /> : item.value?.toLocaleString('id-ID') ?? '—'}
      </Typography>
      <Typography variant="h6" color="grey.800" component="p">{item.label}</Typography>
      <Typography variant="caption" color="primary.darker" component="p" mt={0.5}>{item.caption}</Typography>
    </CardContent>
  </Card>
);

export default SaleCard;
