# Convocados: sincronizar las funciones de cada persona

El directorio usa etiquetas musicales editables y no cambia permisos, nombres existentes ni listas guardadas. Si la base todavía no tiene el campo compartido, las funciones se guardan únicamente en el navegador, separadas por iglesia e ID de persona. No se asigna ninguna función a partir de inferencias o de la demo.

Para habilitar la sincronización, pedir a Lovable que agregue a `public.church_roster_people` una columna `repertoire_functions` de tipo `text[]`, no nula y con un arreglo vacío como valor inicial y predeterminado. Mantener la RLS de la tabla: los miembros de la iglesia pueden leer, solo sus administradores pueden editar. No tocar las demás tablas ni listas. Validar que el nuevo campo admita hasta 24 etiquetas no vacías de hasta 160 caracteres, y actualizar la caché de esquema de PostgREST. No agregar valores de ejemplo.

La web detecta el campo y lo usa al guardar, sin volver a desplegar. Antes de habilitarlo, si ya se cargaron funciones en algún navegador, exportar un respaldo desde **Repertorio → Respaldo → Exportar**. Después de habilitarlo, importar ese respaldo en la misma iglesia para sincronizar las funciones asignadas. Los respaldos antiguos sin estas etiquetas no las sobrescriben.
