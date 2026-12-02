import { queryOptions } from '@tanstack/react-query';
import { listServices } from './services.functions';
export const servicesOptions = (year: number) => queryOptions({
  queryKey: ['services', year],
  queryFn: () => listServices({ data: { year } }),
  staleTime: 30_000,
  // La web y las apps consultan las mismas listas sin añadir tablas ni migraciones.
  refetchInterval: 15_000,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
});