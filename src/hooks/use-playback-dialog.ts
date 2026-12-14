import { useLayoutEffect, useRef, type SyntheticEvent } from "react";

// Only animate explicit dismissal. Connection changes and access loss unmount immediately.
export function usePlaybackDialog(close: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute("open", "");
    return () => dialog.close?.();
  }, []);

  function dismiss() {
    const dialog = ref.current;
    if (
      !dialog?.animate ||
      !window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches
    ) {
      close();
      return;
    }
    if (dialog.hasAttribute("data-closing")) return;
    dialog.setAttribute("data-closing", "");
    const out = dialog.animate([{ opacity: 0, transform: "translateY(6px) scale(.985)" }], {
      duration: 130,
      easing: "ease-in",
      fill: "forwards",
    });
    const finish = () => {
      if (dialog.isConnected) close();
    };
    out.onfinish = finish;
    out.oncancel = finish;
  }

  function onCancel(event: SyntheticEvent) {
    event.preventDefault();
    dismiss();
  }

  return { ref, dismiss, onCancel };
}
