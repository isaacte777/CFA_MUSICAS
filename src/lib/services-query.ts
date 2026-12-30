import { queryOptions } from '@tanstack/react-query';
import { listAuthenticatedServices, listChurchServices } from './services.functions';
export const servicesOptions = (year: number, churchId: string | null = null, isAdmin = false) => queryOptions({
  queryKey: churchId
    ? isAdmin ? ['services', churchId, year, 'admin'] : ['services', churchId, year]
    : isAdmin ? ['services', year, 'admin'] : ['services', year],
  networkMode: 'always',
  queryFn: () => churchId
    ? listChurchServices({ data: { year, churchId } })
    : listAuthenticatedServices({ data: { year } }),
  staleTime: 30_000,
  refetchInterval: 15_000,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
});
