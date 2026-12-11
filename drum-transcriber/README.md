# Analizador de batería desde audio (Python + Demucs + Librosa)

Servicio HTTP independiente para **CFA Músicas** que separa la pista de batería desde un enlace de YouTube (`yt-dlp`) o un archivo MP3/WAV subido, detecta tempo/compás y golpes por banda espectral (`BD`, `SD`, `HH`, `RC`, `CC`), y devuelve la tablatura lista para renderizar en el pentagrama de la app.

## Despliegue rápido en la nube (sin instalar librerías en tu PC)

### Opción recomendada: Hugging Face Spaces (Docker, gratis 16 GB RAM CPU)
1. Crea un Space nuevo en [huggingface.co/new-space](https://huggingface.co/new-space) eligiendo **SDK: Docker** y visibilidad **Public** (o Private).
2. Sube el contenido de esta carpeta (`Dockerfile`, `requirements.txt`, `app.py`, `transcriber.py`) a ese Space.
3. *(Opcional recomendado)* En **Settings → Variables and secrets** del Space, agrega:
   - `TRANSCRIBER_API_KEY`: una clave secreta elegida por ti para proteger el endpoint.
   - `ALLOWED_ORIGINS`: dominios adicionales separados por coma si usas un dominio personalizado (por defecto ya incluye `https://cfa-musicas.pages.dev` y `https://isaacte777.github.io`).
4. Cuando el Space quede en estado **Running**, copia su URL directa (ej. `https://tu-usuario-cfa-drums.hf.space`) y pégala en **Editar canción → Sacar del audio** dentro de CFA Músicas.

### Alternativa: Railway / Render / VPS con Docker
Despliega esta carpeta usando el `Dockerfile` incluido. Expone el puerto `${PORT:-7860}`:
- `GET /health` → verifica que el servidor está activo.
- `POST /transcribe` → recibe `multipart/form-data` con `youtube_url` o `file` (`mp3`/`wav`/`m4a`/`ogg`), además de `lyrics` y `time_signature` opcionales.

> **Nota sobre YouTube en la nube:** algunas IPs de nube pueden ser bloqueadas ocasionalmente por YouTube; por eso la app permite también **subir directamente el archivo MP3/WAV** como respaldo inmediato.
