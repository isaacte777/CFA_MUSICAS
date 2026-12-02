import { createFileRoute } from '@tanstack/react-router';
import { AdminDialog } from '@/components/AdminDialog';

export const Route = createFileRoute('/admin')({
  head: () => ({ meta: [
    { title: 'Acceso de administrador · CFA Músicas' },
    { name: 'description', content: 'Acceso seguro para administrar el calendario de CFA Artes Caacupé.' },
    { property: 'og:title', content: 'Acceso de administrador · CFA Músicas' },
    { property: 'og:description', content: 'Acceso seguro para administrar el calendario de CFA Artes Caacupé.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: () => <main className="auth-page"><AdminDialog /></main>,
});