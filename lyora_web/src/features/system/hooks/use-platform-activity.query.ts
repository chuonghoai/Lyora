import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { systemService } from '../services/system.service';
import { systemKeys } from './system.keys';

export function useAdminPlatformActivityQuery(
  date?: string,
  options?: { enablePolling?: boolean },
) {
  const enablePolling = options?.enablePolling ?? !date;
  return useQuery({
    queryKey: systemKeys.platformActivity(date),
    queryFn: () => systemService.getPlatformActivity(date),
    placeholderData: keepPreviousData,
    staleTime: 15 * 1000,
    refetchInterval: enablePolling ? 30 * 1000 : false,
  });
}
