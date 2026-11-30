// GitHub Pages build only: server functions are replaced by browser calls, so useServerFn is a passthrough.
export const useServerFn = <T,>(fn: T) => fn;
