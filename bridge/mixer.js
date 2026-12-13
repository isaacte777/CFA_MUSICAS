import { WebSocket } from "ws";

// Mixing Station Desktop HTTP REST/WebSocket API (3.2).
// The browser can only select advertised controls, never an endpoint or host.
const getPrefix = "/console/data/get/";
const defPrefix = "/console/data/definitions2/";
const formats = { lvl: "val", pan: "norm", on: "norm" };
const processor =
  /^(eq|peq|geq|filter|hpf|lpf|gate|dyn|dynamics|comp|compressor|limiter|delay|fx|insert|expander|deesser)\d*$/i;

function collectControls(node, path, label, map) {
  if (!node || path.length > 160 || map.size >= 180) return;
  const children = Object.entries(node.child ?? {});
  if (!children.length) map.set(path, label);
  for (const [part, child] of children) {
    if (/^[\w-]+$/.test(part))
      collectControls(child, path + "." + part, label + " / " + (child.name || part), map);
  }
}

export function mixerSession({ port, monitorId, send, close }) {
  const api = new WebSocket("ws://127.0.0.1:" + port + "/", {
    handshakeTimeout: 5000,
    maxPayload: 32 * 1024 * 1024,
  });
  const admin = monitorId === null;
  let stopped = false,
    armed = false,
    state = false,
    channels,
    mixes,
    mix,
    tree,
    selected;
  const values = new Map(),
    definitions = new Map(),
    paths = new Map();
  const awaitingReadback = new Map();
  let dirty = {},
    lastHeartbeat = Date.now(),
    syncStarted = Date.now(),
    lastMeter = 0,
    meters;
  const request = (path, body = null) => {
    if (!stopped && api.readyState === WebSocket.OPEN)
      api.send(JSON.stringify({ path, method: body ? "POST" : "GET", body }));
  };
  const fail = (message) => {
    if (!stopped) {
      send({ type: "fault", message });
      close();
      dispose();
    }
  };
  const flush = setInterval(() => {
    for (const start of awaitingReadback.values()) {
      if (Date.now() - start > 3000) {
        awaitingReadback.clear();
        armed = false;
        send({
          type: "locked",
          message:
            "Sin lectura de retorno. Comprueba el parámetro en la consola antes de continuar.",
        });
        break;
      }
    }
    if (Date.now() - lastHeartbeat > 9500)
      return fail("Sin respuesta de Mixing Station. Revisa la conexión.");
    if (syncStarted && Date.now() - syncStarted > 10000)
      return fail(
        "No se recibieron niveles de la mesa. Comprueba la sesión y la versión de Mixing Station.",
      );
    if (lastMeter && Date.now() - lastMeter > 1500) {
      meters = {};
      lastMeter = 0;
    }
    if (Object.keys(dirty).length || meters) {
      send({ type: "update", mix, values: dirty, meters });
      dirty = {};
      meters = undefined;
    }
  }, 75);
  const heartbeat = setInterval(() => request("/app/state"), 3000);
  function dispose() {
    if (stopped) return;
    stopped = true;
    clearInterval(flush);
    clearInterval(heartbeat);
    api.close();
  }
  function watch(path, format = "val", remove = false) {
    request("/console/data/" + (remove ? "unsubscribe" : "subscribe"), { path, format });
  }
  function selectMix(id) {
    if (!mixes?.some((m) => m.id === id)) throw Error("Mezcla no permitida.");
    if (mix !== undefined)
      for (const [key, format] of Object.entries(formats))
        watch("ch.*.levelData." + mix + "." + key, format, true);
    mix = id;
    armed = false;
    awaitingReadback.clear();
    syncStarted = Date.now();
    for (const key of values.keys()) if (key.includes(".levelData.")) values.delete(key);
    dirty = Object.fromEntries(values);
    send({ type: "layout", channels, mixes, mix, admin });
    for (const [key, format] of Object.entries(formats))
      watch("ch.*.levelData." + mix + "." + key, format);
  }
  function initialize() {
    if (!state || !channels || !mixes || mix !== undefined) return;
    if (!channels.length || !mixes.length)
      return fail("La sesión no ofrece canales o la mezcla asignada no existe.");
    selectMix(mixes[0].id);
    watch("ch.*.cfg.name");
    request("/console/metering2/subscribe", {
      id: 0,
      interval: 100,
      binary: false,
      params: channels.map((c) => ({ type: 0, index: c.id })),
    });
    if (admin) request("/console/data/paths");
  }
  function inspect(id) {
    if (!admin || !channels?.some((c) => c.id === id)) throw Error("Canal no permitido.");
    for (const path of paths.keys()) {
      watch(path, "val", true);
      values.delete(path);
      delete dirty[path];
    }
    selected = id;
    definitions.clear();
    paths.clear();
    const root = tree?.child?.ch?.child;
    const channel = root?.[id] ?? root?.["*"];
    for (const [name, child] of Object.entries(channel?.child ?? {})) {
      if (processor.test(name))
        collectControls(child, "ch." + id + "." + name, child.name || name, paths);
    }
    send({ type: "parameters", id, available: paths.size });
    for (const path of paths.keys()) request(defPrefix + path);
  }
  function field(path) {
    const match = /^ch\.(\d+)\.levelData\.(-?\d+)\.(lvl|on|pan)$/.exec(path);
    if (!match || Number(match[2]) !== mix || !channels.some((c) => c.id === Number(match[1])))
      return;
    return match[3];
  }
  function update(path, value) {
    const name = /^ch\.(\d+)\.cfg\.name$/.exec(path);
    if (name && channels.some((c) => c.id === Number(name[1])) && typeof value === "string")
      value = value.slice(0, 64);
    else if (field(path) === "on" && [true, false, 1, 0].includes(value)) value = Boolean(value);
    else if (!(
      (field(path) || definitions.has(path)) &&
      (Number.isFinite(value) || typeof value === "boolean")
    ))
      return;
    values.set(path, value);
    awaitingReadback.delete(path);
    if (field(path) === "lvl" && Number.isFinite(value)) syncStarted = 0;
    dirty[path] = value;
  }
  function receive({ path, body, error }) {
    if (stopped || typeof path !== "string") return;
    if (error) {
      if (path.startsWith("/console/data/set/")) {
        awaitingReadback.clear();
        armed = false;
        send({
          type: "locked",
          message: "Mixing Station rechazó el cambio. Revisa los permisos de escritura.",
        });
      } else if (["/app/state", "/console/information", "/console/mixTargets"].includes(path))
        fail("La API de Mixing Station no permite acceder a la sesión.");
      return;
    }
    if (path === "/app/state") {
      lastHeartbeat = Date.now();
      if (body?.topState !== "connected")
        return fail("Abre una sesión de mezcla en Mixing Station y vuelve a conectar.");
      send({ type: "heartbeat" });
      if (!state) {
        state = true;
        request("/console/information");
        request("/console/mixTargets");
      }
    } else if (path === "/console/onConfigChanged") {
      fail("Cambió la configuración de la mesa. Reconecta para sincronizar.");
    } else if (path === "/console/information") {
      channels = [];
      for (const group of body.channelTypes) {
        const input = [0, 1].includes(group.type);
        if (!admin && !input) continue;
        if (!Number.isInteger(group.offset) || !Number.isInteger(group.count) || group.count > 128)
          continue;
        for (let n = 0; n < group.count && channels.length < 128; n++) {
          channels.push({
            id: group.offset + n,
            group: group.shortName || "CH",
            number: n + 1,
            input,
          });
        }
      }
      initialize();
    } else if (path === "/console/mixTargets") {
      mixes = body.targets
        .map((t) => ({
          ...t,
          id: typeof t.id === "string" && /^\d+$/.test(t.id) ? Number(t.id) : t.id,
        }))
        .filter(
          (t) =>
            t.isChannel && Number.isInteger(t.id) && t.id >= 0 && (admin || t.id === monitorId),
        )
        .map((t) => ({ id: t.id, name: t.name || "Mix " + t.id, channel: t.channelIndex }));
      if (admin) mixes.unshift({ id: -1, name: "Principal LR" });
      initialize();
    } else if (path === "/console/data/paths") {
      tree = body;
      if (selected !== undefined) inspect(selected);
    } else if (path.startsWith(defPrefix)) {
      const key = path.slice(defPrefix.length),
        def = body?.value;
      if (!paths.has(key) || !def) return;
      const { type, min, max, unit, delta, enums } = def;
      if (
        type !== "boolean" &&
        !(type === "enum" && Array.isArray(enums)) &&
        !(Number.isFinite(min) && Number.isFinite(max) && max > min)
      )
        return;
      const param = { key, label: paths.get(key), type, min, max, unit, delta, enums };
      definitions.set(key, param);
      send({ type: "parameter", id: selected, param });
      watch(key);
    } else if (path.startsWith(getPrefix)) {
      const key = path.slice(getPrefix.length).split("/")[0];
      update(key, body?.value);
    } else if (path === "/console/metering2/0" && Array.isArray(body?.v)) {
      lastMeter = Date.now();
      meters = Object.fromEntries(
        channels.map((c, i) => [c.id, body.v[i]?.filter(Number.isFinite).slice(0, 2) ?? []]),
      );
    }
  }
  api.on("open", () => request("/app/state"));
  api.on("message", (raw) => {
    try {
      receive(JSON.parse(String(raw)));
    } catch {
      fail("Formato de datos de Mixing Station incompatible.");
    }
  });
  api.on("error", () =>
    fail("No se pudo abrir la API local. Revisa HTTP REST y su puerto en Mixing Station."),
  );
  api.on("close", () => fail("Mixing Station cerró la conexión."));
  return {
    dispose,
    command({ type, id, key, value }) {
      if (stopped || mix === undefined) throw Error("Espera a que termine la conexión.");
      if (type === "mix") return selectMix(id);
      if (type === "inspect") return inspect(id);
      if (type === "arm") {
        if (value === true && syncStarted) throw Error("Espera a recibir los niveles de la mesa.");
        armed = value === true;
        send({ type: "armed", armed });
        return;
      }
      if (type !== "set" || !armed || typeof key !== "string" || !values.has(key))
        throw Error("Control bloqueado o sin sincronizar.");
      const f = field(key),
        def = definitions.get(key);
      const numeric = Number.isFinite(value);
      const valid =
        f === "on"
          ? typeof value === "boolean"
          : f === "pan"
            ? numeric && value >= 0 && value <= 1
            : f === "lvl"
              ? numeric && value >= -90 && value <= 10
              : admin &&
                def &&
                (def.type === "boolean"
                  ? typeof value === "boolean"
                  : def.type === "enum"
                    ? def.enums.some((e) => e.id === value)
                    : numeric && value >= def.min && value <= def.max);
      if (!valid) throw Error("Parámetro o valor no permitido.");
      const format = formats[f] || "val";
      if (!awaitingReadback.has(key)) awaitingReadback.set(key, Date.now());
      request("/console/data/set/" + key + "/" + format, { format, value });
      // Only a readback or a subscription update can change the displayed value.
      request(getPrefix + key + "/" + format);
    },
  };
}
