import * as echarts from 'echarts/core';
import { AriaComponent, GridComponent, TooltipComponent } from 'echarts/components';
import { BarChart } from 'echarts/charts';
import { CanvasRenderer } from 'echarts/renderers';
import { useTheme } from '@mui/material';
import { useMemo } from 'react';
import ReactEchart from 'components/base/ReactEhart';

echarts.use([AriaComponent, TooltipComponent, GridComponent, BarChart, CanvasRenderer]);

const TotalRevenueChart = ({ title, data, onSelect }: {
  title: string; data: [string, number][]; onSelect?: (category: string) => void;
}) => {
  const theme = useTheme();
  const option = useMemo(() => ({
    aria: { enabled: true, label: { description: title + '. ' + data.map(([name, count]) => name + ': ' + count).join(', ') } },
    animation: false,
    color: [theme.palette.primary.main],
    tooltip: { trigger: 'axis', renderMode: 'richText' },
    grid: { top: 12, right: 12, bottom: 26, left: 48 },
    xAxis: { data: data.map(([label]) => label), axisTick: { show: false }, axisLine: { show: false },
      axisLabel: { hideOverlap: true, color: theme.palette.grey[200] } },
    yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: theme.palette.grey.A400 } } },
    series: [{
      name: title, type: 'bar', data: data.map(([, count]) => count), barMaxWidth: 40,
      itemStyle: { borderRadius: [4, 4, 0, 0] },
      emphasis: { itemStyle: { color: theme.palette.primary.dark } },
    }],
  }), [title, data, theme]);
  const events = useMemo(() => onSelect ? {
    click: (event: { componentType?: string; name?: string }) => {
      if (event.componentType === 'series' && event.name) onSelect(event.name);
    },
  } : undefined, [onSelect]);
  return <ReactEchart echarts={echarts} option={option} onEvents={events} style={{ height: 204 }} />;
};

export default TotalRevenueChart;
