# CFA Músicas: web y app instalada

La app conservada carga `server.url` en Capacitor. Actualmente apunta al sitio original; no apunta a esta nueva publicación. No se puede actualizar a distancia la dirección de una app que ya fue instalada.

## Cambiar a la misma publicación
1. Publica este proyecto y confirma la dirección HTTPS permanente.
2. Desde la raíz ejecuta `node native-source/configure-web-url.mjs https://TU-DOMINIO-PUBLICADO/`. El comando rechaza vistas previas y comprueba que responde con una página antes de cambiar la configuración.
3. En el entorno nativo existente, copia la configuración actualizada a la raíz que usa Capacitor. Conserva las dependencias y carpetas nativas originales. Ejecuta la sincronización de Capacitor desde ese entorno.
4. Recompila Android/iOS, firma e instala la nueva versión. iOS requiere macOS y Xcode; esta carpeta por sí sola no produce un IPA.
5. Abre web y app con cuentas autorizadas; crea o edita una lista compartida en la web y comprueba su lectura en la app, también al volver del segundo plano.

## Qué se sincroniza
- **Pantallas:** una vez que ambas cargan el mismo sitio, los cambios publicados se ven al volver a cargarlo. Guardar cambios en Lovable no los publica.
- **Calendario compartido:** ambas usan los mismos datos, con revisión cada 15 segundos mientras están abiertas, al recuperar el foco y al reconectar.
- **Repertorio local:** sigue siendo independiente por navegador/dispositivo; no se convierte en datos compartidos.
- **Consola:** requiere conocer el modelo y conectar el equipo en su red local. El ensayo es local, no envía audio ni comandos y no se sincroniza como una mezcla real. El puente MIDI existente solo controla Playback.

Las compilaciones antiguas siguen abriendo el sitio original hasta que se distribuye la versión recompilada. Los flujos originales de GitHub Actions no deben sustituirse por un despliegue estático de este proyecto TanStack con funciones de servidor.
