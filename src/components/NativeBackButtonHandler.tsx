import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { APP_BACK_EVENT } from "@/lib/app-back-navigation";

type NativeBackResult = "handled" | "home";
type AndroidWindow = Window & { __cfaAndroidBack?: (canGoBack: boolean) => NativeBackResult };

export function NativeBackButtonHandler() {
  const router = useRouter({ warn: false });

  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;

    let disposed = false;
    let removeListener: (() => void) | undefined;

    function handleBack(canGoBack: boolean): NativeBackResult {
      function tryEscape() {
        const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
        (document.activeElement ?? document).dispatchEvent(event);
        return event.defaultPrevented;
      }
      // Let a dialog or dropdown layered over the page consume Back first.
      const frontPopup = document.querySelector(
        '[data-state="open"][role="alertdialog"], [data-state="open"][role="dialog"], ' +
        '[data-radix-popper-content-wrapper] [data-state="open"], [data-chord-popover]',
      );
      if (frontPopup && tryEscape()) return "handled";
      const backEvent = new Event(APP_BACK_EVENT, { cancelable: true });
      window.dispatchEvent(backEvent);
      if (backEvent.defaultPrevented || (!frontPopup && tryEscape())) return "handled";

      // Never report that it is safe to leave while a modal visibly covers the app.
      const modal = document.querySelector('[aria-modal="true"][role="dialog"], [role="alertdialog"]');
      if (modal instanceof HTMLElement && modal.getClientRects().length) return "handled";

      const base = import.meta.env.BASE_URL;
      const currentPath = window.location.pathname.replace(/\/$/, '');
      const home = currentPath === base.replace(/\/$/, '') || currentPath === `${base}index.html`;
      let sameAppReferrer = false;
      if (document.referrer) {
        const referrer = new URL(document.referrer);
        sameAppReferrer = referrer.origin === window.location.origin && referrer.pathname.startsWith(base);
      }
      if (router?.history.canGoBack()) {
        router.history.back();
        return "handled";
      }
      if (canGoBack && sameAppReferrer) {
        window.history.back();
        return "handled";
      }
      if (!home) {
        if (router) {
          void router.navigate({ to: "/", replace: true }).catch((error: unknown) => {
            console.error("Unable to return to the calendar:", error);
          });
        } else window.location.replace(base);
        return "handled";
      }

      return "home";
    }

    const android = window as AndroidWindow;
    android.__cfaAndroidBack = handleBack;
    // Keep compatibility with APKs released before MainActivity owned the Back button.
    void App.addListener("backButton", ({ canGoBack }) => {
      if (handleBack(canGoBack) === "home") {
        void App.exitApp().catch((error: unknown) => {
          console.error("Unable to close the app:", error);
        });
      }
    })
      .then((listener) => {
        const remove = () => {
          void listener.remove().catch((error: unknown) => {
            console.error("Unable to remove the Android back button listener:", error);
          });
        };
        if (disposed) {
          remove();
          return;
        }
        removeListener = remove;
      })
      .catch((error: unknown) => {
        console.error("Unable to register the Android back button:", error);
      });

    return () => {
      disposed = true;
      if (android.__cfaAndroidBack === handleBack) delete android.__cfaAndroidBack;
      removeListener?.();
    };
  }, [router]);

  return null;
}
