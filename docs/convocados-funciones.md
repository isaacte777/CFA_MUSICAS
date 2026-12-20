# Convocados: sincronizar las funciones de cada persona

El directorio usa etiquetas musicales editables y no cambia permisos, nombres existentes ni listas guardadas. Si la base todavía no tiene el campo compartido, las funciones se guardan únicamente en el navegador, separadas por iglesia e ID de persona. No se asigna ninguna función a partir de inferencias o de la demo.

Para habilitar la sincronización, agregar desde Supabase SQL Editor la columna `repertoire_functions` a `public.church_roster_people`, de tipo `text[]`, no nula y con un arreglo vacío como valor inicial y predeterminado. Mantener la RLS de la tabla: los miembros de la iglesia pueden leer, solo sus administradores pueden editar. No tocar las demás tablas ni listas.

En el navegador donde se asignaron las funciones, recargar **Repertorio → Convocados** con la misma iglesia activa. **Copiar funciones → Copiar ahora** transfiere las etiquetas locales de personas que todavía no tienen funciones compartidas, usando sus IDs de la iglesia. Si alguien ya tiene funciones distintas en la nube, se conservan. No se tocan canciones, permisos, nombres ni listas. La copia local original se conserva.

Como respaldo, se puede exportar desde **Repertorio → Respaldo → Exportar** antes de habilitar la columna. Las copias exitosas pueden verse en otra sesión con acceso a la misma iglesia al volver a abrir Convocados.
