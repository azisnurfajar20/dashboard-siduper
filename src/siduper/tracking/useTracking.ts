import { useMemo } from 'react';
import { useWorkspace } from '../Workspace';
import { buildTracking } from './model';

export function useTracking() {
  const { data } = useWorkspace();
  return useMemo(() => buildTracking(data), [data]);
}
