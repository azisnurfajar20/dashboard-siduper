import { Grid, Paper, Typography } from '@mui/material';
import SaleCard from './SaleCard';
import type { SummaryItem } from './SaleCard';

const Sales = ({ items, loading }: { items: SummaryItem[]; loading?: boolean }) => (
  <Paper component="section" sx={{ p: { xs: 2, sm: 3 }, height: '100%' }}>
    <Typography variant="h4" component="h2" color="primary.darker" mb={2}>Ikhtisar operasional</Typography>
    <Grid container spacing={2} columns={{ xs: 2, md: 4 }}>
      {items.map(item => <Grid item xs={1} key={item.label}><SaleCard item={item} loading={loading} /></Grid>)}
    </Grid>
  </Paper>
);

export default Sales;
