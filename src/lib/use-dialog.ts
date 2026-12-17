import { useEffect, useRef } from 'react';
import { APP_BACK_EVENT } from './app-back-navigation';

export function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); close.current(); }
      if (event.key !== 'Tab') return;
      const elements = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled])') ?? []).filter(el => el.getClientRects().length > 0);
      const first = elements[0], last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    function appBack(event: Event) {
      if (event.defaultPrevented || !ref.current) return;
      const visible = [...document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"], [role="alertdialog"]')]
        .filter(dialog => dialog.getClientRects().length && dialog.getAttribute('aria-hidden') !== 'true');
      const top = visible.at(-1);
      // Android WebView can drop DOM focus when its keyboard is dismissed.
      if (top ? top !== ref.current : !ref.current.contains(document.activeElement)) return;
      event.preventDefault();
      close.current();
    }
    document.addEventListener('keydown', keydown);
    window.addEventListener(APP_BACK_EVENT, appBack, true);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', keydown);
      window.removeEventListener(APP_BACK_EVENT, appBack, true);
      previous?.focus();
    };
  }, []);
  return ref;
}