# Puente local Playback · CFA Músicas

Panel web → WebSocket autenticado → Node.js/node-midi (RtMidi) → puerto del sistema → Network MIDI / RTP-MIDI → Playback en iPhone/iPad.

El panel **Consola DM3** usa una conexión independiente. El puente habla con Mixing Station Desktop por WebSocket local. Mixing Station se conecta a la Yamaha por su red de control. El audio permanece en la consola. En la pestaña **Playback MIDI**, la confirmación acredita el envío al puerto del ordenador. No hay lectura del estado del reproductor.

## Consola DM3 · primer ensayo

1. Sin hardware, entra en **Playback → Consola DM3**. El ensayo local permite practicar faders, paneo, mute, procesamiento, favoritos y escenas temporales. Desliza horizontalmente para ver más canales. Arrastra el fader o usa los botones de 1 dB. Pulsa el nombre de un canal para editarlo. El ensayo no genera audio ni se aplica al conectar.
2. Para controlar la mesa, conecta el puerto **NETWORK** de la DM3 al router. Usa la misma red de control en la computadora y en los móviles. Abre **Mixing Station Desktop** en la computadora del puente. Selecciona la DM3 por su IP de **For Mixer Control** y comprueba la sesión en la aplicación. Comprueba el modelo y el modo de conexión allí, ya que la web también puede recibir datos de una sesión sin hardware.
3. Activa **HTTP REST** en la configuración global de Mixing Station y elige el puerto 8090. Para otro puerto, cambia también `mixingStation.port` en config.json. Revisa en la computadora la documentación y los parámetros en `http://127.0.0.1:8090/`. Mantén esta API accesible solo desde la computadora del puente, con las reglas del cortafuegos correspondientes. El puente usa la API local sin credenciales de Mixing Station. Si la sesión solo permite lectura o requiere contraseña para escribir, los cambios no se podrán aplicar.
4. Con Node.js 20 o posterior, abre una terminal en la carpeta descomprimida. Ejecuta `npm install --omit=optional` para solo consola o `npm install` para incluir MIDI. Configura el certificado, la dirección y el origen según **HTTPS del sitio → WSS local** más abajo. Ejecuta `npm start`. La consola funciona incluso si falta MIDI. El sitio de producción de CFA ya figura en allowedOrigins.
5. En **Conectar** escribe la dirección WSS del puente y el código de **console-pairing.json** cuya propiedad `id` es `null`. Es privado y permite administrar la mesa. El archivo pairing.txt es exclusivamente para MIDI. Nunca publiques ninguno. Al cambiar de mezcla la consola vuelve a solo lectura.
6. Antes de un servicio, prueba con un canal sin señal y sin salida al público. Comprueba que nombre, fader, mute y medidores coincidan. Mueve el fader en la DM3 y observa el panel. Cuando lo hayas comprobado, habilita cambios y prueba un movimiento pequeño en sentido inverso. Comprueba el nivel en la mesa y vuelve a bloquear. Los parámetros sin datos quedan desactivados. Al perder la conexión hay que reconectar manualmente.

### Monitores personales

Con acceso de administración, selecciona cada envío y anota el ID que se muestra bajo los canales. El ID interno puede diferir del número impreso en la consola. Confirma la salida física de cada monitor y su modo de envío con el técnico. Edita `mixingStation.monitorMixIds` en config.json con los ID confirmados y reinicia el puente. La lista está vacía inicialmente. No incluyas salidas destinadas al público. Cambiar de mesa o de sesión requiere revisar esas asignaciones.

El puente genera un código distinto por ID en console-pairing.json. Entrega al músico solo su código y la dirección WSS. Tras entrar con el PIN de músico, podrá abrir **Mi monitor** y emparejar un único envío. El puente valida cada escritura. Los códigos de monitor no dan acceso a LR, otros envíos, procesamiento de canal ni MIDI. Para revocar un monitor, quita su ID y reinicia. Para renovar todos los códigos de consola, detén el puente, retira el archivo privado y vuelve a iniciar.

### Compatibilidad

El puente usa la [API de escritorio de Mixing Station](https://mixingstation.app/docs/use-cases/apis/) con los parámetros de la familia 3.2. La mesa activa determina los canales, mezclas y parámetros disponibles. Se leen nombres, niveles, paneo, activación, medición y los grupos compatibles de procesamiento que publique el explorador de datos. El procesamiento por canal puede afectar a todas las mezclas. Para recuperar escenas físicas, editar el ruteo o gestionar otras funciones propias de la mesa, usa Mixing Station o la DM3. Consulta las [limitaciones de la DM3](https://mixingstation.app/docs/mixers/yamaha/dm/).

## Inicio rápido para Playback MIDI

1. Instala **Node.js 20+** en la PC/Mac de la misma red que el iPhone/iPad.
2. Descomprime el paquete y, dentro de la carpeta del puente, ejecuta:
   ```sh
   npm install
   npm start
   ```
   `midi` usa un módulo nativo: en Mac puede necesitar Xcode Command Line Tools; Windows puede necesitar Python y Visual Studio Build Tools C++; Linux requiere ALSA y herramientas de compilación. Si falla, el puente declara **MIDI no disponible** y no confirma envíos ficticios.
3. El código de emparejamiento se genera en **pairing.txt**, excluido del repositorio. Introdúcelo en el panel. No publiques este archivo. El código solo permanece en memoria del panel hasta cerrar/recargar la página.
4. Configura la salida MIDI, la dirección segura y el origen permitido como se explica abajo; reinicia con `npm start`.

## Network MIDI / rtpMIDI

**Mac:** Configuración de Audio MIDI → Ventana → Mostrar estudio MIDI → Red. Crea/activa una sesión, abre Playback en iPhone/iPad y conecta su dispositivo desde el directorio de la sesión. Mantén ambos en la misma red sin aislamiento de clientes.

**Windows:** instala rtpMIDI de Tobias Erichsen, crea y activa una sesión, busca el iPhone/iPad y pulsa Connect. No se puede crear un puerto virtual RtMidi de Windows con `openVirtualPort`; usa la salida existente de la sesión rtpMIDI.

En `config.json` configura, por ejemplo:
```json
"midi": { "outputPortName": "Session 1", "virtualPort": false }
```
Usa el **nombre exacto** que el puente imprime al arrancar. Así envía directamente a la sesión de red, sin un router adicional. En Mac/Linux también puedes usar `virtualPort: true`; el puerto virtual creado es una **salida** y debe conectarse explícitamente mediante un router MIDI a la sesión de red. Crear el puerto no enlaza automáticamente el iPhone.

Referencia de conexiones de red de MultiTracks: https://helpcenter.multitracks.com/en/articles/5354284-midi-out-series-2-connect-playback-and-propresenter-via-a-midi-network (el artículo muestra MIDI Out; aquí la ruta de los mensajes va en sentido contrario).

## HTTPS del sitio → WSS local

El sitio publicado/preview usa HTTPS y los navegadores pueden bloquear `ws://`. Usa **WSS con certificado confiable** en los dispositivos desde los que abrirás la web, y permite el acceso a la red local cuando el navegador lo pida. Nunca desactives la seguridad del navegador.

Para ensayar en el ordenador local, puedes generar un certificado con `mkcert` (instálalo desde https://github.com/FiloSottile/mkcert):
```sh
mkcert -install
mkcert -cert-file bridge-cert.pem -key-file bridge-key.pem localhost 127.0.0.1 192.168.1.50
```
Sustituye la IP por la IP real del ordenador. En otra PC/iPad, instala y confía la **CA pública** generada por mkcert; nunca copies su clave privada. Para uso estable, usa certificados administrados por tu red. El certificado debe incluir el nombre/IP usado en la dirección del panel.

Mac/Linux:
```sh
BRIDGE_TLS_CERT=bridge-cert.pem BRIDGE_TLS_KEY=bridge-key.pem BRIDGE_HOST=0.0.0.0 npm start
```
PowerShell:
```powershell
$env:BRIDGE_TLS_CERT="bridge-cert.pem"
$env:BRIDGE_TLS_KEY="bridge-key.pem"
$env:BRIDGE_HOST="0.0.0.0"
npm start
```

Añade a `allowedOrigins` de config.json el **origen exacto** del sitio (protocolo + dominio + puerto, sin ruta y sin `/` final). Los orígenes de localhost y del preview actual están incluidos; agrega el dominio publicado al publicar. No se permiten comodines. El puente no depende de las cuentas Cloud del sitio.

En el panel: `wss://192.168.1.50:8787` y el código de `pairing.txt` → **Conectar**. Abre previamente `https://192.168.1.50:8788/status` para comprobar que el certificado es confiable (401 sin código es correcto). El cortafuegos debe permitir TCP 8787/8788 y la sesión UDP de Network MIDI/rtpMIDI, solo en la red privada. No abras puertos hacia Internet.

Sin TLS el puente solo permite escuchar en loopback (`127.0.0.1`), útil con un sitio **HTTP local** y `ws://127.0.0.1:8787`. No es una solución para una web HTTPS.

## MIDI Learn

1. En Playback habilita **MIDI In** y abre **MIDI Learn**, si tu versión/plan permite estas funciones; selecciona la acción de Play, Pause, Anterior, Siguiente, Fade Out o sección.
2. En el panel abre **Mapeo MIDI**: canal 1–16, tipo Nota/CC/CC Toggle/Program Change, número 0–127 y velocidad/valor 0–127. Internamente el canal usa 0–15.
3. Pulsa el control. La asignación actual viaja al puente con el comando: **no hace falta duplicarla en config.json**. El navegador conserva los mapeos y la dirección del puente (no el código).
4. Repite para cada acción. Para aprender una nota usa velocidad > 0; velocidad 0 es Note Off. Cada nota con velocidad positiva se libera con Note Off a los 100 ms. CC Toggle alterna el valor elegido y 0; su estado se reinicia cuando se reabre el puerto.
5. Usa **Modo prueba** para enviar una nota concreta. Un monitor MIDI verifica la salida y Playback confirma la acción. No hay garantía de tiempos o ejecución remota: prueba el recorrido completo antes del servicio.

## Diagnóstico y protección

- Estados separados: WebSocket emparejado y salida MIDI lista. Botones deshabilitados sin ambos.
- HTTP `/status` requiere `Authorization: Bearer <código>`; devuelve puertos, disponibilidad MIDI y clientes autenticados. No incluye el código.
- WebSocket exige origen permitido, primer mensaje `auth`, código válido y emparejamiento en 5 segundos. Mensajes ≤4 KiB, validación de tipos/canales/valores, hasta 30 comandos/segundo por cliente.
- Confirmación solo después de `sendMessage`; errores nunca se confirman como éxito. IDs duplicados se rechazan.
- Heartbeat y reapertura MIDI cada 5 segundos. Navegador reconecta con espera progresiva de 1 a 15 segundos; **no reenvía comandos pendientes** para evitar dobles acciones.
- Logs de conexiones, errores y bytes MIDI, sin el código. Ctrl+C cierra servidores/puerto.
- Variables opcionales: `BRIDGE_HOST`, `BRIDGE_WS_PORT`, `BRIDGE_HTTP_PORT`, `BRIDGE_ALLOWED_ORIGINS` (separados por coma), `BRIDGE_TOKEN` (≥24 caracteres), `BRIDGE_TLS_CERT`, `BRIDGE_TLS_KEY`.
- Cambios en config.json requieren reiniciar. Mantén pairing.txt, certificados privados y .env fuera de Git.

## Pruebas

```sh
npm test
```
Las pruebas comprueban bytes Note On/Off, CC, toggle, Program Change, validación, emparejamiento, HTTP y WebSocket usando una salida MIDI de prueba. El MIDI nativo/RTP-MIDI y Playback real deben verificarse con hardware local.
