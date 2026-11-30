// GitHub Pages build only: minimal stand-ins so route modules can be rendered without a router.
import type { AnchorHTMLAttributes } from 'react';
export const createFileRoute = (_path: string) => <T extends object>(options: T) => ({ options });
export function Link({ to, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  return <a href={import.meta.env.BASE_URL + to.replace(/^\//, '')} {...props} />;
}
