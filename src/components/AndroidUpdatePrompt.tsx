import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { useEffect, useRef, useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  isAndroidVersionNewer,
  parseLatestAndroidRelease,
  type AndroidRelease,
} from "@/lib/android-updates";

const latestReleaseUrl =
  "https://api.github.com/repos/isaacte777/CFA_MUSICAS/releases?per_page=100";

export function AndroidUpdatePrompt() {
  const [release, setRelease] = useState<AndroidRelease | null>(null);
  const dismissedVersion = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;

    let active = true;
    let checking = false;
    let checkedAt = 0;
    const request = new AbortController();
    let removeResume: (() => Promise<void>) | undefined;

    const checkForUpdate = async () => {
      if (!active || checking || !navigator.onLine || (checkedAt && Date.now() - checkedAt < 30_000)) return;
      checking = true;
      try {
        const [appInfo, response] = await Promise.all([
          App.getInfo(),
          fetch(latestReleaseUrl, {
            headers: { Accept: "application/vnd.github+json" },
            cache: "no-store",
            signal: request.signal,
          }),
        ]);

        if (!response.ok) {
          throw new Error(`GitHub release check failed with HTTP ${response.status}`);
        }

        const latestRelease = parseLatestAndroidRelease(await response.json());
        checkedAt = Date.now();
        if (
          active &&
          latestRelease &&
          latestRelease.version !== dismissedVersion.current &&
          isAndroidVersionNewer(latestRelease.version, appInfo.version)
        ) {
          setRelease(latestRelease);
        }
      } catch (error) {
        if (active) console.warn("No se pudo comprobar la actualización de Android:", error);
      } finally {
        checking = false;
      }
    };

    const onVisible = () => { if (!document.hidden) void checkForUpdate(); };
    const onResume = () => void checkForUpdate();
    void checkForUpdate();
    window.addEventListener("online", onResume);
    document.addEventListener("visibilitychange", onVisible);
    void App.addListener("resume", onResume).then(listener => {
      if (!active) return listener.remove();
      removeResume = () => listener.remove();
    }).catch(() => {
      // Opening the app, network reconnect and web visibility still check for updates.
    });
    return () => {
      active = false;
      request.abort();
      window.removeEventListener("online", onResume);
      document.removeEventListener("visibilitychange", onVisible);
      void removeResume?.().catch(() => undefined);
    };
  }, []);

  return (
    <AlertDialog open={release !== null} onOpenChange={(open) => {
      if (!open && release) {
        dismissedVersion.current = release.version;
        setRelease(null);
      }
    }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hay una nueva versión de CFA Músicas</AlertDialogTitle>
          <AlertDialogDescription>
            La versión {release?.version} está lista. Abrí la página de descarga, elegí
            cfa-musicas-android.apk y confirmá la actualización en Android. No desinstales la versión anterior.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Más tarde</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              if (!release) return;
              void Browser.open({ url: release.url }).catch((error: unknown) => {
                console.error("Unable to open the Android update page:", error);
              });
            }}
          >
            Descargar actualización
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
