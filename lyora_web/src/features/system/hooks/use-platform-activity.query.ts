import { useQuery } from '@tanstack/react-query';
import { systemService } from '../services/system.service';
import { systemKeys } from './system.keys';

export function useAdminPlatformActivityQuery(date?: string) {
  return useQuery({
    queryKey: systemKeys.platformActivity(date),
    queryFn: () => systemService.getPlatformActivity(date),
    staleTime: 15 * 1000,
    refetchInterval: 30 * 1000,
  });
}
