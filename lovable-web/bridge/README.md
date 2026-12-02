# Puente local Playback y Yamaha DM3 · CFA Músicas

Panel web → WebSocket autenticado → Node.js/node-midi (RtMidi) → puerto del sistema → Network MIDI / RTP-MIDI → Playback en iPhone/iPad.

No reproduce audio ni lee el estado real de Playback. Playback usa MIDI; Yamaha DM3 usa un adaptador OSC independiente. La confirmación de envío acredita bytes entregados al ordenador, no recepción por Playback o la consola.

## Yamaha DM3 (control OSC)

Implementación basada en [DM3 Series OSC Specifications v1.0.0](https://docs3.mxevenement.com/PIEC24-11351.pdf): OSC UDP **49900**, entradas **1–16** y salida **ST 1**, con nivel, pan/balance y encendido/apagado. No usa Dante ni MIDI. Solo, escenas, medidores y lectura de cambios hechos en la consola no están implementados.

1. Conecta el puerto **NETWORK** de la DM3 y el ordenador del puente a la misma red privada. En la DM3, SETUP → NETWORK → **For Mixer Control**, configura una IP estática y máscara correctas. Usa esa IP, no la IP Dante.
2. En `config.json` del ordenador modifica `console`:
   ```json
   "console": { "model": "yamaha-dm3", "enabled": true, "host": "192.168.1.100" }
   ```
   La IP es solo un ejemplo: reemplázala por la de tu consola. Se aceptan IP privadas IPv4. El destino no puede cambiarse desde un mensaje web. Reinicia el puente. Permite salida UDP 49900 en el cortafuegos, sin exponerla a Internet.
3. Configura WSS y orígenes exactos como se indica abajo. En la página, Consola digital → Conexión de consola, introduce la dirección del **ordenador del puente**, no la DM3, y el código de `pairing.txt`.
4. Confirma **Habilitar envío de cambios a la DM3**. Conectar no envía niveles, ni escenas, ni encendido. El ensayo desconecta el puente y nunca envía comandos.
5. Un fader envía el valor absoluto al soltarlo; pan usa −63…63; silenciar envía On=0 y activar On=1. Nivel se envía como entero en centésimas de dB (−12 dB → −1200, 0 dB → 0, +10 dB → 1000); el extremo inferior envía −32768 (−∞).
6. **Verifica físicamente la DM3 antes del servicio.** “OSC enviado” solo confirma el envío UDP desde el ordenador: no verifica que la consola esté encendida, que haya recibido el mensaje o que haya cambiado el audio. Los números son los últimos valores enviados, no lecturas de la DM3.

Los clientes emparejados al **mismo puente** comparten los últimos comandos enviados, sin reenviarlos al conectarse. Cambios físicos en la consola no se sincronizan. No hay colas offline ni repetición automática; después de una desconexión vuelve a conectar y habilitar envío. El estado se pierde al reiniciar el puente. Esto tampoco actualiza por sí solo las aplicaciones nativas ya instaladas: sigue siendo necesaria la publicación permanente y su recompilación.

## Inicio rápido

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
