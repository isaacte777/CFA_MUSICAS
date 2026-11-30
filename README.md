# 🎵 CFA Músicas · Calendario de Ministerio

Página web para el equipo de música de **CFA Artes Caacupé**: organizá las listas de canciones y el equipo de cada **sábado y domingo** de todo el mes — o de los **12 meses del año** — y dejá que los músicos entren a verlas. Los administradores pueden editar todo.

## ✨ Características

- **📅 Calendario mensual** con todos los sábados y domingos de cada semana, por separado
- **📋 Lista del mes**: vista rápida de todos los servicios con sus canciones y equipo
- **🗓️ Año completo**: los 12 meses con sus sábados y domingos y estado de cada lista
- **🎼 Planilla de servicio** (igual a la imagen): columna de instrumentos/roles + voces, y columna de secciones (INICIO, ALABANZAS, ADORACIONES, DIEZMOS Y OFRENDAS, FINAL) con canciones, artista y quién dirige
- **🔐 Modo administrador**: agregar/quitar roles, voces, secciones y canciones; duplicar una lista a otro día; vaciar o guardar
- **📤 Exportar / 📥 Importar** respaldos en JSON (para compartir entre líderes o cambiar de dispositivo)
- **🖨️ Imprimir / PDF** de cualquier planilla
- **💾 Persistencia local** en el navegador (localStorage) — sin servidor necesario

## 🚀 Cómo usar

### Opción 1 — Servidor local
```bash
# Con Python
python3 -m http.server 3000

# o con Node
npx serve .
```
Abrí <http://localhost:3000>

### Opción 2 — GitHub Pages
Subí el repo y activá GitHub Pages desde la rama principal (`/` raíz). No hay build: es HTML/CSS/JS puro.

## 🔑 Acceso de administrador

1. Click en **🔐 Administrar** (arriba a la derecha)
2. Contraseña inicial: `cfa2026`
3. Podés cambiarla en **⚙️ Ajustes**

En modo edición, todos los campos de la planilla se vuelven editables en línea.

## 📁 Estructura

```
index.html        # Vista principal (SPA)
css/styles.css    # Estilos (diseño tipo planilla CFA)
js/seed.js        # Datos de ejemplo (incluye la planilla del 22 de Noviembre 2026)
js/app.js         # Lógica: calendario, listas, edición, persistencia
```

## 🗃️ Modelo de datos

```jsonc
{
  "settings": { "church": "CFA ARTES CAACUPÉ", "adminPassword": "cfa2026" },
  "services": {
    "2026-11-22": {
      "roles":    [{ "name": "Teclado", "person": "Track" }, ...],
      "voces":    ["Rubén", "Cecia", "Luz"],
      "sections": [
        {
          "title": "ALABANZAS",
          "songs": [{ "name": "En ti", "source": "Cfa Music", "lead": "Cecia" }]
        }
      ]
    }
  }
}
```

## 📱 Nota

Los datos viven en **cada navegador**. Para que todo el equipo vea las mismas listas desde sus celulares, exportá el JSON desde Ajustes y compartilo (o en el futuro conectamos una base de datos en la nube).
