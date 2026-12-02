# CFA Músicas — versión Lovable

Esta carpeta contiene la aplicación TanStack importada y sus mejoras. No sustituye la raíz original ni activa sus antiguos flujos de GitHub Actions.

La consola visual está disponible con ensayo local; falta conectar el modelo real. El puente MIDI solo controla Playback.

Publica la aplicación desde Lovable para activar la versión web. Luego usa native-source/configure-web-url.mjs con la URL permanente y recompila la app instalada. Las versiones instaladas antiguas no cambian de dirección por subir código a GitHub.

Las variables de entorno y credenciales no se exportan. Configura el mismo proyecto Cloud y el alojamiento compatible con funciones de servidor al desplegar fuera de Lovable. No despliegues esta carpeta como una página estática.

Pruebas: bun install y bun run test -- --maxWorkers=2.
