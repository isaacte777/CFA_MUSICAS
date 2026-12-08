import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { APP_BACK_EVENT } from "@/lib/app-back-navigation";

export function NativeBackButtonHandler() {
  const router = useRouter();

  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;

    let disposed = false;
    let removeListener: (() => void) | undefined;

    void App.addListener("backButton", ({ canGoBack }) => {
      const backEvent = new Event(APP_BACK_EVENT, { cancelable: true });
      window.dispatchEvent(backEvent);
      if (backEvent.defaultPrevented) return;

      const escapeEvent = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      document.dispatchEvent(escapeEvent);
      if (escapeEvent.defaultPrevented) return;

      if (canGoBack) {
        window.history.back();
        return;
      }

      if (router.state.location.pathname !== "/") {
        void router.navigate({ to: "/" }).catch((error: unknown) => {
          console.error("Unable to return to the calendar:", error);
        });
        return;
      }

      void App.exitApp().catch((error: unknown) => {
        console.error("Unable to close the app:", error);
      });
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
      removeListener?.();
    };
  }, [router]);

  return null;
}
