import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { useEffect, useState } from "react";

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

  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;

    let active = true;

    const checkForUpdate = async () => {
      try {
        const [appInfo, response] = await Promise.all([
          App.getInfo(),
          fetch(latestReleaseUrl, {
            headers: { Accept: "application/vnd.github+json" },
            cache: "no-store",
          }),
        ]);

        if (!response.ok) {
          throw new Error(`GitHub release check failed with HTTP ${response.status}`);
        }

        const latestRelease = parseLatestAndroidRelease(await response.json());
        if (
          active &&
          latestRelease &&
          isAndroidVersionNewer(latestRelease.version, appInfo.version)
        ) {
          setRelease(latestRelease);
        }
      } catch (error) {
        console.error("Unable to check for Android app updates:", error);
      }
    };

    void checkForUpdate();
    return () => {
      active = false;
    };
  }, []);

  return (
    <AlertDialog open={release !== null} onOpenChange={(open) => !open && setRelease(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hay una nueva versión de CFA Músicas</AlertDialogTitle>
          <AlertDialogDescription>
            La versión {release?.version} está lista. Descárgala para mantener la aplicación
            actualizada.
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
