import { useQuery } from '@tanstack/react-query';
import { localDateKey } from '../../../shared/business-rules';
import type { AnalyticsToday, AnalyticsWindow } from '../../../shared/types';
import { apiGet } from '../../lib/api';

// Dashboard and Analytics share results, including when revisited offline.
// The reporting date follows the same local day as the ledger.
export function useTodayReport(date = localDateKey()) {
  return useQuery({
    queryKey: ['analytics', 'today', date],
    queryFn: () => apiGet<AnalyticsToday>('/api/analytics/today?date=' + date),
    staleTime: 60_000,
  });
}

export function useWindowReport(period: 7 | 30, date = localDateKey()) {
  return useQuery({
    queryKey: ['analytics', period, date],
    queryFn: () => apiGet<AnalyticsWindow>('/api/analytics/' + period + 'd?date=' + date),
    staleTime: 60_000,
  });
}
