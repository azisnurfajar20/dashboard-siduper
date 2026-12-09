import { useScrollTrigger } from '@mui/material';
import type { AppBarProps } from '@mui/material';
import { cloneElement } from 'react';
import type { ReactElement } from 'react';

const ElevationScroll = ({ children }: { children: ReactElement<AppBarProps> }) => {
  const trigger = useScrollTrigger({ disableHysteresis: true, threshold: 0 });
  return cloneElement(children, { elevation: trigger ? 3 : 0 });
};

export default ElevationScroll;
