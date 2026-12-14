import { useCallback, useEffect, useRef, useState } from "react";
import type { Desk, Parameter, Value } from "@/lib/mixer";
import { mixerAddress } from "@/lib/mixer-connection";

type Message =
  | ({ type: "layout" } & Pick<Desk, "channels" | "mixes" | "mix" | "admin">)
  | { type: "update"; mix: number; values: Desk["values"]; meters?: Desk["meters"] }
  | { type: "armed"; armed: boolean }
  | { type: "parameters"; id: number }
  | { type: "parameter"; id: number; param: Parameter }
  | { type: "fault" | "locked" | "error"; message: string };

export function useMixer(monitorOnly: boolean) {
  const [desk, setDesk] = useState<Desk | null>(null);
  const [error, setError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const ws = useRef<WebSocket | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inspected = useRef<number | null>(null);
  const stop = useCallback(() => {
    clearTimeout(timer.current);
    const socket = ws.current;
    ws.current = null;
    socket?.close();
    inspected.current = null;
  }, []);
  useEffect(() => stop, [stop]);
  function disconnect(reason = "") {
    stop();
    setDesk(null);
    setConnecting(false);
    setError(reason);
  }
  function connect(address: string, token: string, personal = false) {
    disconnect();
    const restricted = monitorOnly || personal;
    try {
      const url = mixerAddress(address);
      if (!url) throw Error();
      if (token.trim().length < 24) {
        setError("Usa el código de console-pairing.json.");
        return;
      }
      const socket = new WebSocket(url);
      ws.current = socket;
      setConnecting(true);
      const watchdog = () => {
        clearTimeout(timer.current);
        timer.current = setTimeout(
          () => disconnect("Sin datos del puente. Vuelve a conectar."),
          12000,
        );
      };
      watchdog();
      socket.onopen = () => {
        if (ws.current === socket)
          socket.send(
            JSON.stringify({ type: "consoleAuth", token: token.trim(), monitorOnly: restricted }),
          );
      };
      socket.onclose = (event) => {
        if (ws.current !== socket) return;
        disconnect(
          event.code === 4001
            ? "Código de consola rechazado. Revisa el código y la versión del puente."
            : "Puente desconectado. Comprueba la red, el certificado y el puerto.",
        );
      };
      socket.onmessage = (event) => {
        if (ws.current !== socket) return;
        let msg: Message;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (!msg || typeof msg !== "object") return;
        watchdog();
        if (msg.type === "fault") {
          disconnect(msg.message);
          return;
        }
        if (msg.type === "error" || msg.type === "locked") setError(msg.message);
        if (msg.type === "layout") {
          if (restricted && msg.admin) {
            disconnect("Se requiere un código de monitor.");
            return;
          }
          setConnecting(false);
          setDesk({ ...msg, values: {}, meters: {}, params: [], armed: false });
          return;
        }
        setDesk((old) => {
          if (!old) return old;
          if (msg.type === "armed") return { ...old, armed: msg.armed };
          if (msg.type === "locked") return { ...old, armed: false };
          if (msg.type === "parameters" && inspected.current === msg.id)
            return { ...old, params: [] };
          if (msg.type === "parameter" && inspected.current === msg.id)
            return {
              ...old,
              params: [...old.params.filter((p) => p.key !== msg.param.key), msg.param],
            };
          if (msg.type === "update" && old.mix === msg.mix)
            return {
              ...old,
              values: { ...old.values, ...msg.values },
              meters: msg.meters ?? old.meters,
            };
          return old;
        });
      };
    } catch {
      disconnect("Dirección inválida. Usa wss://equipo:8787 con un certificado confiable.");
    }
  }
  const send = useCallback((data: object) => {
    if (ws.current?.readyState !== WebSocket.OPEN) return;
    setError("");
    ws.current.send(JSON.stringify(data));
  }, []);
  const arm = useCallback((value: boolean) => send({ type: "arm", value }), [send]);
  const inspect = useCallback(
    (id: number) => {
      inspected.current = id;
      setDesk((old) =>
        old
          ? {
              ...old,
              params: [],
              values: Object.fromEntries(
                Object.entries(old.values).filter(
                  ([key]) => key.includes(".levelData.") || key.endsWith(".cfg.name"),
                ),
              ),
            }
          : null,
      );
      send({ type: "inspect", id });
    },
    [send],
  );
  return {
    inspect,
    desk,
    error,
    connecting,
    connect,
    disconnect,
    arm,
    selectMix: (id: number) => {
      inspected.current = null;
      setDesk((old) => (old ? { ...old, armed: false } : null));
      send({ type: "mix", id });
    },
    write: (key: string, value: Value) => {
      if (desk?.armed) send({ type: "set", key, value });
    },
  };
}
