import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { WebSocket, WebSocketServer } from "ws";
import { createBridge } from "../server.js";

async function fixture(t, profile) {
  const origin = "https://cfa-musicas.pages.dev";
  const api = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await once(api, "listening");
  const writes = [];
  let upstream;
  api.on("connection", (socket) => {
    upstream = socket;
    const push = (path, body) => socket.send(JSON.stringify({ path, body }));
    socket.on("message", (raw) => {
      const { path, body } = JSON.parse(raw.toString());
      if (path === "/app/state") push(path, { topState: "connected" });
      if (path === "/console/information")
        push(path, {
          channelTypes: [
            { offset: 0, count: 2, type: 0, shortName: "CH" },
            { offset: 2, count: 1, type: 4, shortName: "LR" },
          ],
        });
      if (path === "/console/mixTargets")
        push(path, {
          targets: [
            { isChannel: true, id: 8, name: "Monitor A" },
            { isChannel: true, id: 9, name: "Monitor B" },
          ],
        });
      if (path === "/console/data/paths")
        push(path, {
          child: {
            ch: {
              child: {
                0: { child: { eq: { name: "EQ", child: { gain: { name: "Ganancia" } } } } },
              },
            },
          },
        });
      if (path === "/console/data/definitions2/ch.0.eq.gain")
        push(path, { value: { type: "float", min: -15, max: 15, delta: 0.5 } });
      if (path === "/console/data/subscribe") {
        const key = body.path.replace("*", "0");
        push("/console/data/get/" + key, {
          format: body.format,
          value: key.endsWith("name")
            ? "Piano"
            : key.endsWith("on")
              ? true
              : key.endsWith("pan")
                ? 0.5
                : -10,
        });
      }
      if (path === "/console/metering2/subscribe")
        push("/console/metering2/0", { v: [[-15, -8], [-18], [-10]] });
      if (path.startsWith("/console/data/set/")) {
        writes.push({ path, body });
        push(path.replace("/set/", "/get/"), body);
      }
    });
  });
  const bridge = createBridge({
    config: {
      allowedOrigins: [origin],
      host: "127.0.0.1",
      httpPort: 0,
      websocketPort: 0,
      mixingStation: { port: api.address().port },
      midi: {},
    },
    token: "midi",
    mixerCodes: [
      { id: null, code: "desk" },
      { id: 8, code: "monitor" },
    ],
    log: () => {},
  });
  const { websocketPort } = await bridge.start();
  const client = new WebSocket("ws://127.0.0.1:" + websocketPort, { origin });
  t.after(async () => {
    client.terminate();
    await bridge.close();
    for (const c of api.clients) c.terminate();
    await new Promise((r) => api.close(r));
  });
  const messages = [];
  client.on("message", (raw) => messages.push(JSON.parse(raw.toString())));
  const send = (data) => client.send(JSON.stringify(data));
  async function read(type) {
    for (let i = 0; i < 150; i++) {
      const index = messages.findIndex((m) => m.type === type);
      if (index !== -1) return messages.splice(index, 1)[0];
      await new Promise((r) => setTimeout(r, 10));
    }
    assert.fail("No llegó " + type + ": " + JSON.stringify(messages));
  }
  await once(client, "open");
  send({ type: "consoleAuth", token: profile });
  return { client, send, read, writes, drop: () => upstream.close() };
}

test("solo lectura inicial, medidores y escritura con lectura de retorno sin MIDI", async (t) => {
  const { read, send, writes, drop, client } = await fixture(t, "desk");
  const layout = await read("layout");
  assert.equal(layout.channels.length, 3);
  assert.equal(layout.mix, -1);
  const update = await read("update");
  assert.deepEqual(update.meters[0], [-15, -8]);
  assert.equal(update.values["ch.0.cfg.name"], "Piano");
  const change = { type: "set", key: "ch.0.levelData.-1.lvl", value: -9 };
  send(change);
  await read("error");
  assert.equal(writes.length, 0);
  send({ type: "arm", value: true });
  await read("armed");
  send(change);
  assert.equal((await read("update")).values[change.key], -9);
  assert.equal(writes[0].path, "/console/data/set/ch.0.levelData.-1.lvl/val");
  send({ type: "inspect", id: 0 });
  assert.equal((await read("parameter")).param.key, "ch.0.eq.gain");
  await read("update");
  send({ type: "set", key: "ch.0.eq.gain", value: 30 });
  await read("error");
  send({ type: "set", key: "ch.0.eq.gain", value: 3 });
  await read("update");
  send({ type: "mix", id: 8 });
  await read("layout");
  await read("update");
  send({ ...change, key: "ch.0.levelData.8.lvl" });
  await read("error");
  assert.equal(writes.length, 2);
  const closed = once(client, "close");
  drop();
  assert.equal((await closed)[0], 4010);
});
test("el código del músico solo controla los envíos de la mezcla asignada", async (t) => {
  const { send, read, writes } = await fixture(t, "monitor");
  const layout = await read("layout");
  assert.equal(layout.admin, false);
  assert.equal(layout.channels.length, 2);
  assert.deepEqual(
    layout.mixes.map((m) => m.id),
    [8],
  );
  await read("update");
  send({ type: "arm", value: true });
  await read("armed");
  for (const msg of [
    { type: "mix", id: -1 },
    { type: "mix", id: 9 },
    { type: "inspect", id: 0 },
    { type: "set", key: "ch.0.levelData.-1.lvl", value: 0 },
    { type: "set", key: "ch.0.levelData.8.pan", value: 2 },
    { type: "set", key: "ch.1.levelData.8.on", value: false },
  ]) {
    send(msg);
    await read("error");
  }
  send({ type: "set", key: "ch.0.levelData.8.on", value: false });
  await read("update");
  assert.deepEqual(writes, [
    { path: "/console/data/set/ch.0.levelData.8.on/norm", body: { format: "norm", value: false } },
  ]);
});
test("el código MIDI no abre una sesión de consola", async (t) => {
  const { client } = await fixture(t, "midi");
  assert.equal((await once(client, "close"))[0], 4001);
});
