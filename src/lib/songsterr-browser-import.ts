export function parseSongsterrPageUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Pega un enlace válido de Songsterr.");
  }
  if (
    url.protocol !== "https:" ||
    !["songsterr.com", "www.songsterr.com"].includes(url.hostname) ||
    !/^\/a\/wsa\/[^/]+(?:\/r\d+)?\/?$/.test(url.pathname)
  ) {
    throw new Error("Pega el enlace de una canción de Songsterr.");
  }
  return url;
}

export const SONGSTERR_EXPORT_SCRIPT = String.raw`(async () => {
  const stateElement = document.getElementById("state");
  if (!stateElement?.textContent) throw new Error("No se encontraron los datos de la canción en esta página.");

  const state = JSON.parse(stateElement.textContent);
  const current = state?.meta?.current;
  const tracks = current?.tracks;
  const image = current?.image;
  if (
    !Number.isSafeInteger(current?.songId) ||
    !Number.isSafeInteger(current?.revisionId) ||
    typeof image !== "string" ||
    !/^[A-Za-z0-9._-]+$/.test(image) ||
    !Array.isArray(tracks) ||
    tracks.length === 0 ||
    tracks.length > 32
  ) {
    throw new Error("La página no contiene una canción con pistas válidas.");
  }

  const partsData = await Promise.all(tracks.map(async (track, index) => {
    const partId = track?.partId;
    if (!Number.isSafeInteger(partId) || partId < 0) {
      throw new Error("Songsterr devolvió una pista sin identificador válido.");
    }

    const url = "https://dqsljvtekg760.cloudfront.net/" +
      current.songId + "/" + current.revisionId + "/" + image + "/" + partId + ".json";
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) {
      throw new Error("No se pudo cargar la pista " + (index + 1) + " (HTTP " + response.status + ").");
    }

    return {
      partId,
      trackName: track.name ?? null,
      instrument: track.instrument ?? null,
      hash: track.hash ?? null,
      url,
      ok: true,
      status: response.status,
      data: await response.json(),
    };
  }));

  const bundle = {
    songId: current.songId,
    revisionId: current.revisionId,
    title: current.title ?? "",
    artist: current.artist ?? "",
    tempo: state.tempo ?? null,
    tracksMeta: tracks,
    partsData,
  };
  const json = JSON.stringify(bundle);
  if (new Blob([json]).size > 25 * 1024 * 1024) {
    throw new Error("El paquete multipista supera el límite de 25 MB.");
  }

  try {
    await navigator.clipboard.writeText(json);
    window.alert("JSON copiado. Regresa a CFA Músicas y pulsa «Importar JSON copiado».");
  } catch {
    const fileName = "songsterr_" + current.songId + "_all_parts.json";
    const fileUrl = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2)], {
      type: "application/json",
    }));
    const link = document.createElement("a");
    link.href = fileUrl;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
    window.alert("No se pudo copiar al portapapeles. Se descargó " + fileName + "; súbelo en CFA Músicas.");
  }
})().catch((error) => {
  window.alert(error instanceof Error ? error.message : "No se pudieron exportar las pistas.");
})`;
