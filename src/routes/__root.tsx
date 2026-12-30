import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { AdminAuthProvider } from "@/components/AdminAuthProvider";
import { MusicianAccessGate } from "@/components/MusicianAccessGate";
import { AdminModalHost } from "@/components/AdminModalHost";
import { AnnouncementPopup } from "@/components/AnnouncementPopup";
import { AndroidUpdatePrompt } from "@/components/AndroidUpdatePrompt";
import { FirstVisitIntro } from "@/components/FirstVisitIntro";
import { NativeBackButtonHandler } from "@/components/NativeBackButtonHandler";
import appCss from "../styles.css?url";
import responsiveCss from "../responsive.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "CFA Músicas · Calendario de Ministerio" },
      { name: "description", content: "Calendario de canciones y equipos de CFA Artes Caacupé." },
      { property: "og:title", content: "CFA Músicas" },
      { property: "og:description", content: "Calendario de canciones y equipos de CFA Artes Caacupé." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#000000" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "CFA Músicas" },
    ],
    links: [
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Playfair+Display:wght@600;700&display=swap" },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "stylesheet", href: responsiveCss },
      { rel: "icon", href: `${import.meta.env.BASE_URL}favicon.png`, type: "image/png" },
      { rel: "manifest", href: `${import.meta.env.BASE_URL}manifest.json` },
      { rel: "apple-touch-icon", href: `${import.meta.env.BASE_URL}apple-touch-icon.png` },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    let registration:ServiceWorkerRegistration|undefined;
    let lastCheck=0, disposed=false;
    function checkUpdate() {
      if(!registration||document.visibilityState!=='visible'||Date.now()-lastCheck<15_000)return;
      lastCheck=Date.now();void registration.update().catch(()=>{});
    }
    function refreshShellOnLogin(){
      // Never interrupt a musician's open song or an unsaved form.
      const login=document.querySelector('.cfa-main-login');
      if(login&&document.visibilityState==='visible'&&!Array.from(login.querySelectorAll<HTMLInputElement>('input:not([type=hidden])')).some(input=>input.name!=='username'&&input.value)){
        window.location.reload();
      }
    }
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      const scope = import.meta.env.BASE_URL;
      const hadController=Boolean(navigator.serviceWorker.controller);
      void navigator.serviceWorker.register(`${scope}sw.js`, { scope, updateViaCache: 'none' })
        .then(reg=>{if(!disposed){registration=reg;checkUpdate();}})
        .catch(err => console.warn('No se pudo preparar la página sin conexión.', err));
      if(hadController)navigator.serviceWorker.addEventListener('controllerchange',refreshShellOnLogin);
      document.addEventListener('visibilitychange',checkUpdate);
      window.addEventListener('focus',checkUpdate);
    }
    function reconnect() {
      void queryClient.invalidateQueries({ queryKey: ['services'] });
      checkUpdate();
    }
    window.addEventListener('online', reconnect);
    return () => {
      disposed=true;window.removeEventListener('online', reconnect);
      window.removeEventListener('focus',checkUpdate);document.removeEventListener('visibilitychange',checkUpdate);
      if('serviceWorker' in navigator)navigator.serviceWorker.removeEventListener('controllerchange',refreshShellOnLogin);
    };
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <AdminAuthProvider>
        <MusicianAccessGate><AdminModalHost>
          <NativeBackButtonHandler />
          <FirstVisitIntro>
            <AndroidUpdatePrompt />
            <AnnouncementPopup />
          </FirstVisitIntro>
          <Outlet />
        </AdminModalHost></MusicianAccessGate>
      </AdminAuthProvider>
    </QueryClientProvider>
  );
}
