# CFA Músicas: web y app instalada

La app carga `server.url` en Capacitor. La nueva configuración apunta a `https://cfa-music-service-diary.lovable.app/`, publicación validada el 2 de diciembre de 2026. Las versiones ya instaladas siguen abriendo el sitio original: instala la nueva compilación para cambiarlo; no se puede actualizar a distancia esa dirección.

## Cambiar a la misma publicación
1. Publica este proyecto y confirma la dirección HTTPS permanente.
2. Desde la raíz ejecuta `node native-source/configure-web-url.mjs https://TU-DOMINIO-PUBLICADO/`. El comando rechaza vistas previas y comprueba que responde con una página antes de cambiar la configuración.
3. El paquete nativo independiente ya incluye sus dependencias. En `native-source`, ejecuta `npm ci`, crea `gh-pages-dist/index.html` como pantalla de conexión y ejecuta `npm run sync:android` (o `npm run sync:ios` en macOS). No compiles esta web como sitio estático: la app abre la publicación HTTPS y usa sus funciones y datos compartidos.
4. Recompila Android/iOS, firma e instala la nueva versión. iOS requiere macOS y Xcode; esta carpeta por sí sola no produce un IPA.
5. Abre web y app con cuentas autorizadas; crea o edita una lista compartida en la web y comprueba su lectura en la app, también al volver del segundo plano.

## Qué se sincroniza
- **Pantallas:** una vez que ambas cargan el mismo sitio, los cambios publicados se ven al volver a cargarlo. Guardar cambios en Lovable no los publica.
- **Calendario compartido:** ambas usan los mismos datos, con revisión cada 15 segundos mientras están abiertas, al recuperar el foco y al reconectar.
- **Repertorio local:** sigue siendo independiente por navegador/dispositivo; no se convierte en datos compartidos.
- **Consola Yamaha DM3:** web y app pueden emparejarse con el mismo puente WSS local; verán los últimos comandos enviados, no lecturas de la consola. Cada cliente debe habilitar el envío explícitamente. El ensayo permanece local y nunca controla el equipo. Playback MIDI es independiente.

## Compilación Android en GitHub
La definición `android-workflow.yml` se coloca en `.github/workflows/build-apk.yml` de la rama de revisión. Ejecuta **Build Android APK** en esa rama con `site_url` igual a la URL publicada, incluyendo `/` final. Verifica la publicación antes de compilar, usa el paquete nativo independiente, conserva descargas Gradle y verifica la firma y el destino dentro del APK. El resultado aparece como `cfa-musicas-android-shared-web` en los archivos de la ejecución.

El APK de prueba se firma con una clave de depuración; puede requerir desinstalar una versión anterior con otra firma. No desinstales sin respaldar primero el repertorio local. Para distribuir actualizaciones sobre una app ya firmada se necesita su misma clave de firma, que nunca debe subirse al repositorio. La nueva versión es 1.1 (código 2).

Los cambios de diseño se publican desde Lovable y se ven al reabrir o recargar la aplicación, sin recompilar de nuevo mientras conserve esta misma dirección. Editar una lista desde la app requiere una cuenta administradora y guarda en el mismo calendario que la web. Esto no convierte el repertorio por dispositivo en datos compartidos.

Las compilaciones antiguas siguen abriendo el sitio original hasta que se distribuye la versión recompilada. Los flujos originales de GitHub Actions no deben sustituirse por un despliegue estático de este proyecto TanStack con funciones de servidor.
