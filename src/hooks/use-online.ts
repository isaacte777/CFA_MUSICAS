import { useSyncExternalStore } from 'react';

function subscribe(notify: () => void) {
  window.addEventListener('offline', notify);
  window.addEventListener('online', notify);
  return () => {
    window.removeEventListener('offline', notify);
    window.removeEventListener('online', notify);
  };
}

export function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}
