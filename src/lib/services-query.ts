import { queryOptions } from '@tanstack/react-query';
import { listChurchServices, listServices } from './services.functions';
export const servicesOptions = (year: number, churchId: string | null = null) => queryOptions({
  queryKey: churchId ? ['services', churchId, year] : ['services', year],
  queryFn: () => churchId
    ? listChurchServices({ data: { year, churchId } })
    : listServices({ data: { year } }),
  staleTime: 30_000,
  refetchInterval: 15_000,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
});