# CFA Músicas

Calendario de canciones, músicos y voces de CFA Artes Caacupé. La web y las apps de Android y iPhone comparten las mismas pantallas, estilos y listas guardadas.

## Sincronización entre web y apps

- La web pública es **https://cfa-musicas.pages.dev/**.
- Android e iOS usan el proyecto nativo de Capacitor y abren esa misma web publicada. No existe una segunda interfaz que deba editarse por separado.
- Cuando se publica un cambio de diseño o de pantallas en la web, la app lo recibe al abrir o recargar la página. No hay que volver a firmar la app para cada cambio visual.
- Las listas guardadas consultan la misma fuente de datos y se vuelven a comprobar cada 15 segundos, al volver a la app y al recuperar la conexión.
- El repertorio creado manualmente sigue guardado localmente en cada dispositivo. No se ha migrado ni modificado la base de datos.
- La primera apertura y la sincronización necesitan conexión a internet.

## Desarrollo web

Requisitos: Node.js 24 y Bun.

```sh
bun install
bun run dev
```

Para generar la versión estática que comparten las apps y Cloudflare Pages:

```sh
bun run build:pages
```

Las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` deben existir al compilar. La segunda es una clave pública; no guardar claves privadas en el repositorio.

## Android

```sh
bun run build:android
```

El flujo `.github/workflows/build-apk.yml` compila y publica versiones firmadas como releases de GitHub. La app Android revisa esas releases al abrirse y ofrece descargar una versión más reciente desde la página de releases.

Para habilitar publicaciones:

1. Crea una clave JKS de firma en un lugar seguro con `keytool -genkeypair -v -keystore cfa-musicas-release.jks -storetype JKS -alias cfa-musicas -keyalg RSA -keysize 4096 -validity 10000`. Guarda una copia de respaldo; no la compartas por el chat ni la agregues al repositorio.
2. En **Settings → Secrets and variables → Actions** del repositorio, crea los secretos `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD`. El primero debe contener el keystore codificado en Base64.
3. En **Actions → Build Android APK → Run workflow**, ingresa la versión (por ejemplo `1.0.1`) y un `version_code` mayor que el de la versión anterior.

La primera versión firmada con esta clave no se puede instalar encima de APKs debug firmados con otra clave; puede ser necesario desinstalar la versión debug primero. Conserva siempre la clave original: las actualizaciones directas futuras deben firmarse con ella.

## iPhone / iOS

### Preparación automática

```sh
bun install
bun run build:ios
bun run open:ios
```

`build:ios` compila la misma interfaz de la web y la copia al proyecto nativo `ios/App`. Para abrir Xcode y compilar se necesita una Mac con Xcode y CocoaPods compatibles con Capacitor 9.

### Probar en un simulador

1. Ejecutar los comandos anteriores en la Mac.
2. En Xcode, seleccionar el proyecto **App**, un simulador de iPhone y pulsar **Run**.
3. El flujo `.github/workflows/build-ios.yml` también compila una versión sin firma para simulador en cada cambio de `main`; esa versión no es un archivo instalable en un iPhone físico.

### Crear el archivo para instalar o publicar

1. Ejecutar `bun run open:ios` o abrir `ios/App/App.xcodeproj` en Xcode.
2. En **Signing & Capabilities**, elegir el equipo de Apple Developer y conservar el identificador `com.cfamusicas.app`, o cambiarlo también en `capacitor.config.json` antes de sincronizar.
3. Conectar el iPhone o elegir **Any iOS Device**.
4. Usar **Product → Archive → Distribute App** para crear la distribución firmada.

La firma y el archivo `.ipa` requieren una Mac, Xcode y, para dispositivos o App Store, una cuenta de Apple Developer. No se incluyen certificados ni contraseñas en el repositorio.

## Actualizar ambas apps después de un cambio nativo

Los cambios normales de diseño llegan mediante la web publicada. Si se modifica la configuración nativa o los complementos de Capacitor:

```sh
bun run sync:apps
```

Después hay que compilar y distribuir nuevamente cada app.

## Pruebas

```sh
bun run test -- --maxWorkers=2
```

Las pruebas de sincronización comprueban la dirección web compartida, la preparación de iOS y la actualización periódica de las listas. No modifican la base de datos.
