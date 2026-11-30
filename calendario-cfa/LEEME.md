# Calendario CFA editable – instrucciones para tu IA

## Qué es
Un componente de React (`CalendarioCFA.tsx`) que muestra el calendario de servicio (convocados, voces, canciones por sección) igual a la planilla original. Todos los textos se editan haciendo clic. Se pueden agregar y quitar músicos, voces, canciones y secciones. Tiene botón Imprimir y Restablecer.

## Requisitos
- React 18+ con TypeScript (o renombrar a `.jsx` quitando los tipos).
- Tailwind CSS v3.3+ o v4 (usa clases arbitrarias como `bg-[oklch(...)]`, `grid-cols-[2fr_1fr]`).
- Usa la clase `text-destructive` en los botones ✕: si tu proyecto no la tiene, cámbiala por `text-red-600`. Igual con `bg-background` → `bg-white`.
- Sin dependencias extra.

## Cómo agregarlo
1. Copiar `CalendarioCFA.tsx` en tu carpeta de componentes (ej. `src/components/`).
2. Importarlo y usarlo en la página que quieras:
   ```tsx
   import CalendarioCFA from "@/components/CalendarioCFA";
   export default function Pagina() { return <CalendarioCFA />; }
   ```
3. Next.js (App Router): agregar `"use client";` en la primera línea del archivo, porque usa `useState`, `localStorage` y `window.print`.

## Datos
- Los datos iniciales están en la constante `INICIAL` al inicio del archivo: cambiar ahí el título, fecha, músicos, voces y canciones por defecto.
- Los cambios se guardan en el `localStorage` del navegador (clave `cfa-calendario`). Son solo de ese navegador. Para compartir entre usuarios, reemplazar la función `up()` y el `useEffect` por lecturas/escrituras a una base de datos o API.
- Estructura: `musicos: {rol, nombre}[]`, `voces: string[]`, `filas: {tipo: "seccion"|"cancion", texto, voces}[]`.

## Diseño responsive
- Escritorio (≥768px): una tabla con las dos columnas lado a lado, como la planilla original.
- Móvil (<768px): se apila; arriba Convocados + Voces y abajo la lista de canciones. Letra más chica en pantallas muy angostas (<640px).
- Al imprimir se ocultan los botones (clase `no-print`).

## Logo
El logo "✝ CFA" es texto aproximado. Para usar el logo real, reemplazar el bloque con `CFA` por `<img src="/logo-cfa.png" alt="CFA" className="h-12" />`.
