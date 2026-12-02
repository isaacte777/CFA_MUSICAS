# Puente local de control Playback — CFA Músicas

Traduce eventos WebSocket desde el panel web de **CFA Músicas** (`/playback`) a
mensajes MIDI reales que se envían por un puerto MIDI virtual hacia la app
**Playback** ([Secuencias.com](http://Secuencias.com) / MultiTracks) en un
iPhone o iPad.

## Arquitectura

```
 Panel web (/playback)  --WebSocket-->  Puente local (Node.js)  --MIDI-->  iPhone/iPad
  navegador                                  bridge/server.js        puerto virtual
                                                             ↓ enlazado por
                                                            Network MIDI / RTP-MIDI
                                                                ↓
                                                          app Playback
```

El navegador **no** habla directamente con la app iOS: el puente local es el
único que traduce eventos web a mensajes MIDI.

## Requisitos

- **PC o Mac** en la misma red Wi-Fi que el iPhone/iPad, con Node.js ≥ 18.
- La librería `midi` (node-midi) compila un binding nativo (RtMidi). En
  **macOS** y **Windows** suele instalar sin fricción. En **Linux** puede
  requerir herramientas de build (`gcc`, `python3`).
- En el iPhone/iPad: la app **Playback** con soporte MIDI (Network MIDI /
  RTP-MIDI). En macOS, `rtpMIDI` o la sesión Network MIDI del sistema.

## Pasos de puesta en marcha

### 1. Levantar el puente local

```bash
cd bridge
npm install
npm start
```

Al arrancar imprime los puertos MIDI disponibles y el estado del puente:

```
  WebSocket : ws://localhost:8787
  Estado    : http://localhost:8788/status
  MIDI      : puerto "CFA Playback Bridge" (virtual)
  ✓ Puerto MIDI listo. Abre el panel web y prueba un botón.
```

- **WebSocket**: `ws://localhost:8787` (el panel web se conecta aquí).
- **HTTP de estado**: `http://localhost:8788/status` (para depurar).

> Si el binding nativo no carga, el puente sigue corriendo pero no envía MIDI.
> Revisa los logs: piden instalar build tools o reinstalar `midi`.

### 2. Enlazar el puerto virtual con Network MIDI / rtpMIDI

El puente crea un **puerto MIDI virtual** llamado `CFA Playback Bridge`. Lo
enlazas a la red para que llegue al iPhone/iPad:

**macOS:**
1. Abre **rtpMIDI** (o usa la sesión Network MIDI del sistema).
2. Busca el puerto virtual `CFA Playback Bridge` en la lista de dispositivos.
3. Añadirlo a una **sesión RTP-MIDI**.
4. En el iPhone/iPad, en Playback, conéctate a esa misma sesión Network MIDI.

**Windows:**
1. Abre **rtpMIDI** (o un cliente Network MIDI similar).
2. Añade el puerto virtual `CFA Playback Bridge` a la sesión de red.
3. En el iPhone/iPad, conéctate a esa sesión.

> El iPhone/iPad y la PC/Mac deben estar en la **misma red Wi-Fi**.

### 3. Abrir el panel web y verificar la conexión

1. En la PC/Mac del puente, abre el panel web: `/playback` en el sitio local
   (desarrollo) o desde otra máquina de la red.
2. El indicador debe mostrar **Conectado al puente**.
3. Si muestra **Desconectado**:
   - Revisa que el puente esté corriendo (`npm start`).
   - Verifica que la URL del puente apunte bien: en producción (GitHub Pages)
     no se puede alcanzar `localhost`; configura `VITE_PLAYBACK_BRIDGE` con la
     IP/DNS del puente, o accede desde una máquina de la misma red.

### 4. Mapear los botones con MIDI Learn en Playback

1. En **Playback** (iPhone/iPad), activa el modo **MIDI Learn**.
2. En el panel web, abre **Mapeo MIDI** y ajusta, por cada botón, el
   **canal**, **nota/CC** y **velocidad** que Playback debe recibir.
3. Pulsa el botón en el panel: Playback capta la señal y la asigna.
4. El mapeo se guarda en el navegador (localStorage). El mapeo real que
   **envía** el puente está en `bridge/config.json` — edita ese archivo para
   que coincida con lo que ajustó Playback.

**Controles disponibles:**

| Botón         | Control ID    |
| ------------- | ------------- |
| Play          | `play`        |
| Pausa         | `pause`       |
| Anterior      | `previous`    |
| Siguiente     | `next`        |
| Fade Out      | `fadeOut`     |
| Sección 1–4   | `section1..4` |

### 5. Modo prueba (opcional)

Activa **Modo prueba** en el panel para enviar una nota MIDI manual (canal,
nota, velocidad). Úsalo para verificar que el puente y el puerto virtual
están enlazados antes de mapear los botones reales.

## Configuración (`bridge/config.json`)

```json
{
  "websocketPort": 8787,
  "httpPort": 8788,
  "midi": {
    "outputPortName": "CFA Playback Bridge",
    "virtualPort": true
  },
  "assignments": { "play": { "channel": 0, "kind": "note", "number": 72, "velocity": 100 }, ... }
}
```

- `virtualPort: true` → crea un puerto virtual (lo gestiona rtpMIDI/Network MIDI).
- `virtualPort: false` → abre un puerto existente por nombre (para sesiones
  Network MIDI directas).
- `assignments` → el mapeo MIDI real que envía cada control. Edita aquí para
  que coincida con el mapeo hecho en Playback.

Las variables de entorno `BRIDGE_WS_PORT`, `BRIDGE_HTTP_PORT` permiten
cambiarlos sin tocar el archivo.

## Depuración

- **Logs del puente**: console.log claro de cada conexión, trigger y envío MIDI.
- **Endpoint de estado**: `http://localhost:8788/status` muestra `midiReady`,
  los puertos disponibles y el número de clientes.
- **Listar puertos MIDI**: el puente imprime los puertos disponibles al arrancar.

## Notas de seguridad

El puente es **local**: escucha en `localhost` por defecto y no está protegido
con autenticación. Sólo lo exponga a la red si la confianza lo justifica; para
uso en ensayo/vivo en la red de la iglesia es suficiente.
