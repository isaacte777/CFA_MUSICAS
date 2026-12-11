# Visor de tablaturas (formato Songsterr)

Módulo que lee el JSON de tablaturas, lo valida, lo normaliza y lo deja listo para
dibujar la rejilla y para sincronizar audio. Es código isomorfo (sin `node:*`), así
que funciona igual en Vite, en el build de `gh-pages` y en las apps Capacitor.

## Arquitectura

```
src/lib/tab/
  types.ts        Tipos del JSON crudo y del modelo normalizado
  pitch.ts        MIDI <-> nombre de nota, frecuencia, tonalidades, spn
  rhythm.ts       Fracciones -> negras, compases, TempoTimeline, reloj
  percussion.ts   Mapa GM de batería (36 -> BD, 38 -> SD, 42 -> HH...)
  normalize.ts    parseSongsterr / parseSongsterrJson / getTrack / summarizeScore
  demo.ts         Documento Songsterr de demostración (3 pistas, 4 compases)
  index.ts        Barrel público: import { ... } from '@/lib/tab'

src/components/tab/
  TabViewer.tsx      Contenedor: cabecera, selector de pista, salto de compás
  TabMeasure.tsx     Un compás: número, métrica, tonalidad, BPM y rejilla
  TabGrid.tsx        Cuerdas x pulsos (trastes, PM, tie, bend, slide) y batería
  note-format.ts     Técnicas cortas (b1, ↗, ⌒) y títulos accesibles
  tab-viewer.css     Tema oscuro de alto contraste (tokens propios)

src/routes/tablatura.tsx  Ruta /tablatura: carga JSON por archivo o ?url=
src/test/tab-parser.test.ts   Parser (fixture + Hossana real)
src/test/tab-viewer.test.tsx  Render del visor (demo + Hossana real)
```

## Visor

La ruta `/tablatura` abre el visor con una canción de demostración y permite:

- **Cargar un JSON** con el botón «Cargar JSON» (archivo local, sin subirlo a ningún
  servidor).
- **Enlazar un JSON remoto** con `?url=`: `/tablatura?url=/tabs/hossana.json`.
- **Cambiar de pista** con la fila de botones (guitarra, bajo, batería, piano, voz).
- **Saltar de compás** con las flechas, el selector numérico o pulsando el número
  del compás; el compás activo se resalta.

`TabViewer` es un componente puro: recibe un `NormalizedScore` y no sabe de dónde
salió. Se puede montar en cualquier otra pantalla:

```tsx
import { TabViewer } from '@/components/tab/TabViewer';
import { parseSongsterrJson } from '@/lib/tab';

<TabViewer score={parseSongsterrJson(texto)} />;
```

Cada compás muestra en la cabecera la métrica, la tonalidad, el BPM y la clave
solo cuando cambian respecto al compás anterior, igual que una partitura. Los
trastes se alinean por cuerda (arriba la más aguda) y cada columna es un pulso.
Las pistas de percusión se dibujan como filas de instrumentos GM (`BD`, `SD`,
`HH`…) con un punto en cada golpe.

## Modelo normalizado

`parseSongsterr` devuelve `NormalizedScore`:

| Campo                                               | Contenido                                                             |
| --------------------------------------------------- | --------------------------------------------------------------------- |
| `songId`, `revisionId`, `title`, `artist`, `author` | Cabecera                                                              |
| `tempoBpm`                                          | BPM nominal de la cabecera (72 en Hossana)                            |
| `tempoMap`                                          | Segmentos reales `{ startBeats, startSeconds, bpm }` (146 en Hossana) |
| `durationSeconds`                                   | Duración total calculada                                              |
| `measureCount`, `keySignature`                      | Resumen global                                                        |
| `tracks[]`                                          | Pistas normalizadas                                                   |
| `trackSummaries[]`                                  | Datos ligeros para el selector                                        |
| `warnings[]`                                        | Problemas no fatales, con `code`                                      |
| `metadataOnly`                                      | `true` si el JSON no traía `partsData`                                |

Cada `NormalizedTrack` incluye `kind` (`guitar`, `bass`, `drums`, `piano`,
`vocal`, `other`), `tuningNames` (aguda -> grave) y `measures[]`.

Cada `NormalizedMeasure` incluye `number`, `signature`, `keySignature.display`,
`startSeconds`, `durationSeconds`, `bpm` y `voices[].beats[]`.

Cada `NormalizedBeat` incluye `durationBeats` (negras), `startSeconds`,
`durationSeconds`, `beam`, `palmMute`, `dots`, `isRest` y `notes[]`.

Cada `NormalizedNote` incluye `string`, `fret`, `midi`, `noteName`, `frequency`,
`tie`, `dead`, `legato` (hp), `slide`, `bend` y, en batería, `drum.short`.

## Uso

### 1. Cargar desde `fetch`

```ts
import { parseSongsterrJson, getTrack } from "@/lib/tab";

const response = await fetch("/tabs/hossana.json");
const score = parseSongsterrJson(await response.text());

console.log(score.title, score.measureCount, score.durationSeconds);
const guitar = getTrack(score, "Lead Guitar");
```

### 2. Cargar desde un `<input type="file">`

```ts
const file = input.files?.[0];
if (file) {
  const score = parseSongsterrJson(await file.text());
}
```

### 3. Leer una nota concreta

```ts
const lead = getTrack(score, "Lead Guitar");
const note = lead?.measures[20]?.voices[0]?.beats[0]?.notes[0];

note?.noteName; // "B3"
note?.frequency; // 246.94
note?.midi; // 59
```

### 4. Recorrer un compás para pintar la rejilla

```ts
const measure = lead?.measures[20];
const rows = Array.from({ length: lead.stringCount }, (_, string) => string);

for (const voice of measure?.voices ?? []) {
  for (const beat of voice.beats) {
    for (const note of beat.notes) {
      const row = rows.indexOf(note.string ?? -1);
      console.log(`cuerda ${row} -> traste ${note.fret} (${note.noteName})`);
    }
    if (beat.palmMute) console.log("PM");
    if (beat.isRest) console.log("silencio");
  }
}
```

### 5. Sincronizar audio o metrónomo

```ts
import { TempoTimeline } from "@/lib/tab";

// segundo -> posición musical, respetando los cambios de tempo
const timeline = new TempoTimeline(score.tempoMap);
const beats = timeline.beatsAt(12.5);
```

El mapa ya viene resuelto:

```ts
score.tempoMap;
// [{ startBeats: 0, startSeconds: 0, bpm: 146 }]
```

Cada pulso trae `startSeconds` absoluto, así que un reproductor solo necesita
comparar `audio.currentTime` con esos valores.

### 6. JSON sin compases (solo metadatos)

El archivo `songsterr_585250_rev9719153.json` no contiene `partsData`. El parser
no falla: devuelve `metadataOnly: true`, las pistas con `measures: []` y un aviso
`metadata-only`. Para las notas hay que usar el JSON de partes
(`songsterr_585250_all_parts.json`).

### 7. Errores

```ts
import { TabParseError } from "@/lib/tab";

try {
  parseSongsterr(payload);
} catch (error) {
  if (error instanceof TabParseError) {
    console.warn(error.code, error.path, error.message);
  }
}
```

Códigos: `invalid-input`, `unknown-shape`, `missing-song-id`, `invalid-json`.

## Detalles del formato que el normalizador resuelve

- **`duration` ya incluye los puntillos.** Un `[3,16]` con `dots: 1` es una
  corchea con puntillo (0.75 negras) y sumar el puntillo otra vez rompería el
  compás. `dots` queda solo como dato de notación.
- **`signature` y `keySignature` no vienen en todos los compases.** Se arrastra
  el último valor, que es como se lee una partitura.
- **Tempo real.** `song.tempo.tempo.bpm` (72) es la cabecera; el tempo que suena
  está en `data.automations.tempo` (146 en el compás 0). El parser construye un
  mapa de segmentos con segundos absolutos y aplica cada BPM desde su compás.
- **Cuerdas.** `string: 0` es la más aguda. `tuning: [64,59,55,50,45,40]` se
  escribe `E4 B3 G3 D3 A2 E2`; la nota es `tuning[string] + fret`.
- **`spn`** (`[paso, alteración, octava]`, con C=0 y B=6) se usa para conservar
  la ortografía de la tonalidad; si falta, se deriva del MIDI.
- **Batería.** En las pistas de percusión `fret` es la nota MIDI GM (36 bombo,
  38 caja, 42 charles cerrado...) y `string` es la línea del pentagrama.
- **Bends.** `bend.tone` se normaliza a semitonos (`tone / 100`) y se conservan
  los puntos `position`/`tone` del JSON.
- **Duplicados de tempo.** Se deduplican por posición absoluta al fusionar las
  automatizaciones de todas las pistas.

## Importar en el editor de canciones

En **Calendario → canción → Letra → Tablatura de batería** hay un botón
**Importar batería desde JSON**. Toma el archivo `.json` de Songsterr (el que trae
`partsData`), elige la pista de batería con más notas y escribe la tablatura en
el campo de texto, que se guarda junto con la letra (bloque `[[BATERIA]]`) y se
dibuja como pentagrama en la vista **Batería**. Funciona igual en el editor del
calendario y en el formulario del repertorio.
El BPM detectado también se conserva y permite que el cursor vertical de la
partitura siga la reproducción del video de YouTube.

Para conservar y consultar todas las pistas, abre **Cargar tablaturas (JSON)** y
sube el JSON completo con `partsData`. El archivo se guarda en el bucket público
`drum-sheets`; la URL queda junto a la canción en el bloque `[[SONGSTERR_TAB]]`.
En las listas aparece un botón de guitarra que abre el visor multipista. El bucket
debe aceptar `application/json` y archivos de hasta 25 MB. El JSON que solo tiene
metadatos, como `songsterr_585250_rev9719153.json`, no contiene notas y se rechaza;
usa el archivo completo `songsterr_585250_all_parts.json`.

```ts
import { songsterrJsonToDrumTab } from "@/lib/tab/drum-ascii";

const { tab, summary, measureCount, noteCount, bpm } = songsterrJsonToDrumTab(json);
```

Reglas de conversión (`src/lib/tab/drum-ascii.ts`):

- Cada compás se escribe en rejilla de semicorcheas, corcheas o negras según sus
  notas, para que la tablatura no quede innecesariamente larga.
- Se agrupan hasta 4 compases por línea y cada grupo se separa con una línea en
  blanco, así el pentagrama respeta los cambios de compás.
- Se respeta el compás real (`4/4`, `3/4`, `6/8`, `2/4`). Los compases con otra
  medida se escriben en semicorcheas sin encabezado, para no perder notas.
- `fret` (MIDI GM) se traduce a las filas `CC`, `HH`, `RC`, `T1`, `T2`, `SD`,
  `FT`, `BD` y `HF`; el charles abierto se marca con `o`.
- Se ajusta el ancho de línea automáticamente hasta que quepa en los 20 000
  caracteres que admite `song.lyrics`; si ni así entra, se cancela con error.

Errores con mensaje accionable (`DrumTabImportError`):

- `metadata-only`: el JSON solo trae la ficha (como
  `songsterr_585250_rev9719153.json`); hay que cargar el de partes.
- `no-drum-track`: el archivo no tiene pista de batería (se listan las que sí
  existen).
- `no-notes`: la pista de batería está vacía.
- `too-long`: la tablatura no cabe en el campo de letras.

## Verificación

```sh
npx vitest run src/test/tab-parser.test.ts src/test/tab-drum-import.test.ts src/test/tab-viewer.test.tsx
npx tsc --noEmit
```

`tab-parser.test.ts` incluye un fixture con tempo, ligadura, bend, palm mute y
batería, más una validación contra el archivo real de Hossana: 7 pistas, 200
compases, 146 BPM, `B minor`, 5:27 y **cero avisos de desajuste rítmico**.

`tab-viewer.test.tsx` renderiza el visor con la demo (compases 4/4, 3/4 y 2/4,
palm mute, bend, ligadura, slide, nota muerta y batería), comprueba la navegación
y monta la canción real: 200 compases y más de 500 trastes en pantalla.

Resumen real que produce `summarizeScore`:

```
Hossana — Marco Barrientos (585250 rev 9719153)
72 BPM · 200 compases · 5:27 · B minor
0 Lead Guitar (retranscribed) · guitar · 839 notas · E4 B3 G3 D3 A2 E2
1 Rhythm Guitar (retranscribed) · guitar · 2340 notas · E4 B3 G3 D3 A2 E2
2 Electric Bass (finger) (retranscribed) · bass · 971 notas · G2 D2 A1 E1
3 Drums (retranscribed) · drums · 1900 notas
4 Vocals (retranscribed) · vocal · 537 notas · E4 B3 G3 D3 A2 E2
5 Piano (Upper Staff) (retranscribed) · piano · 1601 notas · E4 B3 G3 D3 A2 E2
6 Piano (Lower Staff) (retranscribed) · piano · 258 notas · B3 F#3 D3 A2 E2 B1
```
