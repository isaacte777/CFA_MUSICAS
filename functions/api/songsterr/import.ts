const SUPABASE_URL = "https://wsdsbvenudpgfibgyteb.supabase.co";
const SONGSTERR_HOSTS = new Set(["songsterr.com", "www.songsterr.com"]);
const ALLOWED_ORIGINS = new Set([
  "https://cfa-musicas.pages.dev",
  "https://isaacte777.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);
const MAX_REQUEST_BYTES = 8_000;
const MAX_PAGE_BYTES = 2_000_000;
const MAX_PART_BYTES = 12_000_000;
const MAX_BUNDLE_BYTES = 25_000_000;
const MAX_TRACKS = 32;

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonResponse(body: unknown, status: number, origin: string | null): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    Vary: "Origin",
  });
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, apikey");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

async function responseError(response: Response): Promise<{ message: string; code?: string }> {
  const body = await response.text();
  try {
    const parsed: unknown = JSON.parse(body);
    if (isRecord(parsed)) {
      const message =
        typeof parsed["message"] === "string"
          ? parsed["message"]
          : typeof parsed["error_description"] === "string"
            ? parsed["error_description"]
            : "";
      return {
        message: message || `HTTP ${response.status}`,
        ...(typeof parsed["code"] === "string" ? { code: parsed["code"] } : {}),
      };
    }
  } catch {
    return { message: body.slice(0, 300) || `HTTP ${response.status}` };
  }
  return { message: body.slice(0, 300) || `HTTP ${response.status}` };
}

async function checkRpc(
  name: string,
  apiKey: string,
  authorization: string,
): Promise<boolean | null> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: apiKey,
      Authorization: authorization,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  if (!response.ok) {
    const error = await responseError(response);
    if (error.code === "PGRST202" || error.code === "42883") return null;
    throw new Error(`No se pudo verificar el rol (${name}): ${error.message}`);
  }
  return (await response.json()) === true;
}

async function isAuthorizedAdmin(apiKey: string, authorization: string): Promise<boolean> {
  const userResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: apiKey, Authorization: authorization },
  });
  if (!userResponse.ok) return false;

  const user: unknown = await userResponse.json();
  if (!isRecord(user) || typeof user["id"] !== "string") return false;
  const userId = encodeURIComponent(user["id"]);

  const legacyAdmin = await checkRpc("claim_admin_access", apiKey, authorization);
  if (legacyAdmin === null) throw new Error("No se pudo verificar tu rol de administrador.");
  if (legacyAdmin) return true;

  const superAdmin = await checkRpc("claim_super_admin_access", apiKey, authorization);
  if (superAdmin === null) return false;
  if (superAdmin) return true;

  const membershipsResponse = await fetch(
    `${SUPABASE_URL}/rest/v1/church_memberships?select=id&user_id=eq.${userId}&role=eq.church_admin&limit=1`,
    { headers: { apikey: apiKey, Authorization: authorization } },
  );
  if (!membershipsResponse.ok) {
    const error = await responseError(membershipsResponse);
    if (error.code === "PGRST205" || error.code === "42P01") {
      return false;
    }
    throw new Error(`No se pudo verificar la administración de la iglesia: ${error.message}`);
  }
  const memberships: unknown = await membershipsResponse.json();
  return Array.isArray(memberships) && memberships.length > 0;
}

function parseSongsterrUrl(value: unknown): URL | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !SONGSTERR_HOSTS.has(url.hostname) ||
      !/^\/a\/wsa\/[^/]+\/r\d+\/?$/.test(url.pathname)
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function parseSongState(html: string): { current: JsonRecord; tempo: unknown } {
  const stateTag = /<script\b[^>]*\bid=["']state["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (!stateTag?.[1]) throw new Error("La página de Songsterr no incluyó los datos de la canción.");
  let state: unknown;
  try {
    state = JSON.parse(stateTag[1]);
  } catch {
    throw new Error("No se pudieron interpretar los datos de la página de Songsterr.");
  }
  if (!isRecord(state) || !isRecord(state["meta"]) || !isRecord(state["meta"]["current"])) {
    throw new Error("La página de Songsterr no devolvió una canción válida.");
  }
  return { current: state["meta"]["current"], tempo: state["tempo"] ?? null };
}

export async function onRequest({ request }: { request: Request }): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse({ error: "Origen no permitido." }, 403, null);
  }
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: jsonResponse({}, 200, origin).headers });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Método no permitido." }, 405, origin);
  }

  const contentLength = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return jsonResponse({ error: "La solicitud supera el tamaño permitido." }, 413, origin);
  }

  const authorization = request.headers.get("Authorization") ?? "";
  const apiKey = request.headers.get("apikey") ?? "";
  if (!authorization.startsWith("Bearer ") || !apiKey) {
    return jsonResponse(
      { error: "Inicia sesión como administrador para importar una canción." },
      401,
      origin,
    );
  }

  let body: unknown;
  try {
    const bodyText = await request.text();
    if (new TextEncoder().encode(bodyText).byteLength > MAX_REQUEST_BYTES) {
      return jsonResponse({ error: "La solicitud supera el tamaño permitido." }, 413, origin);
    }
    body = JSON.parse(bodyText);
  } catch {
    return jsonResponse({ error: "El cuerpo debe ser JSON válido." }, 400, origin);
  }
  const songsterrUrl = isRecord(body) ? parseSongsterrUrl(body["url"]) : null;
  if (!songsterrUrl) {
    return jsonResponse(
      { error: "Pega el enlace de una canción de Songsterr con número de revisión." },
      400,
      origin,
    );
  }

  try {
    if (!(await isAuthorizedAdmin(apiKey, authorization))) {
      return jsonResponse(
        { error: "Solo un administrador puede importar tablaturas." },
        403,
        origin,
      );
    }

    const pageResponse = await fetch(songsterrUrl, {
      headers: { Accept: "text/html" },
      redirect: "follow",
      signal: request.signal,
    });
    if (!pageResponse.ok) {
      return jsonResponse(
        { error: `Songsterr no pudo abrir la página (HTTP ${pageResponse.status}).` },
        502,
        origin,
      );
    }
    const finalUrl = new URL(pageResponse.url || songsterrUrl.href);
    if (!SONGSTERR_HOSTS.has(finalUrl.hostname)) {
      return jsonResponse({ error: "Songsterr redirigió a un dominio inesperado." }, 502, origin);
    }
    const pageLength = Number(pageResponse.headers.get("Content-Length"));
    if (Number.isFinite(pageLength) && pageLength > MAX_PAGE_BYTES) {
      return jsonResponse(
        { error: "La página de Songsterr supera el tamaño permitido." },
        413,
        origin,
      );
    }
    const pageHtml = await pageResponse.text();
    if (new TextEncoder().encode(pageHtml).byteLength > MAX_PAGE_BYTES) {
      return jsonResponse(
        { error: "La página de Songsterr supera el tamaño permitido." },
        413,
        origin,
      );
    }

    const { current, tempo } = parseSongState(pageHtml);
    const songId = current["songId"];
    const revisionId = current["revisionId"];
    const imageToken = current["image"];
    const tracks = current["tracks"];
    if (
      typeof songId !== "number" ||
      !Number.isSafeInteger(songId) ||
      typeof revisionId !== "number" ||
      !Number.isSafeInteger(revisionId) ||
      typeof imageToken !== "string" ||
      !/^[A-Za-z0-9._-]+$/.test(imageToken) ||
      !Array.isArray(tracks) ||
      tracks.length === 0 ||
      tracks.length > MAX_TRACKS
    ) {
      return jsonResponse(
        { error: "La página no contiene un paquete válido de pistas." },
        422,
        origin,
      );
    }

    const validatedTracks = tracks.flatMap((rawTrack) => {
      if (!isRecord(rawTrack)) return [];
      const partId = rawTrack["partId"];
      if (typeof partId !== "number" || !Number.isSafeInteger(partId) || partId < 0) return [];
      return [{ track: rawTrack, partId }];
    });
    if (
      validatedTracks.length !== tracks.length ||
      new Set(validatedTracks.map(({ partId }) => partId)).size !== validatedTracks.length
    ) {
      return jsonResponse(
        { error: "Songsterr devolvió identificadores de pista inválidos." },
        422,
        origin,
      );
    }

    const partResults: Array<JsonRecord> = [];
    for (const [index, { track, partId }] of validatedTracks.entries()) {
      const url = `https://dqsljvtekg760.cloudfront.net/${songId}/${revisionId}/${imageToken}/${partId}.json`;
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: request.signal,
      });
      if (!response.ok) {
        const name =
          typeof track["name"] === "string" && track["name"]
            ? track["name"]
            : typeof track["instrument"] === "string"
              ? track["instrument"]
              : `Pista ${index + 1}`;
        throw new Error(`No se pudo cargar ${name} (HTTP ${response.status}).`);
      }
      const partLength = Number(response.headers.get("Content-Length"));
      if (Number.isFinite(partLength) && partLength > MAX_PART_BYTES) {
        throw new Error(`La pista ${index + 1} supera el tamaño permitido.`);
      }
      const text = await response.text();
      if (new TextEncoder().encode(text).byteLength > MAX_PART_BYTES) {
        throw new Error(`La pista ${index + 1} supera el tamaño permitido.`);
      }
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`La pista ${index + 1} devolvió JSON inválido.`);
      }
      partResults.push({
        partId,
        trackName: track["name"] ?? null,
        instrument: track["instrument"] ?? null,
        hash: track["hash"] ?? null,
        url,
        ok: true,
        status: response.status,
        data,
      });
    }

    const bundle = {
      songId,
      revisionId,
      title: current["title"] ?? "",
      artist: current["artist"] ?? "",
      tempo,
      tracksMeta: tracks,
      partsData: partResults,
    };
    const bundleText = JSON.stringify(bundle);
    if (new TextEncoder().encode(bundleText).byteLength > MAX_BUNDLE_BYTES) {
      return jsonResponse(
        { error: "El archivo multipista supera el límite de 25 MB." },
        413,
        origin,
      );
    }
    return jsonResponse(bundle, 200, origin);
  } catch (cause) {
    const message =
      cause instanceof Error ? cause.message : "No se pudo importar la canción de Songsterr.";
    console.error("Songsterr import failed:", message);
    return jsonResponse({ error: message }, 502, origin);
  }
}
