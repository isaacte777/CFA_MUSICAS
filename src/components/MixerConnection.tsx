import { useEffect, useRef, useState } from "react";
import {
  Cable,
  Check,
  Download,
  Headphones,
  Radio,
  Save,
  Search,
  SlidersHorizontal,
  SlidersVertical,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { loadProfiles, mixerAddress, profileKey, type MixerProfile } from "@/lib/mixer-connection";

const modes = [
  { id: "full", title: "Completo", Icon: SlidersVertical },
  { id: "monitor", title: "Monitor personal", Icon: Headphones },
  { id: "custom", title: "Personalizado", Icon: SlidersHorizontal },
] as const;

export function MixerConnection({
  initial,
  monitorOnly,
  close,
  start,
}: {
  initial: MixerProfile;
  monitorOnly: boolean;
  close: () => void;
  start: (profile: MixerProfile, token?: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [profile, setProfile] = useState(initial);
  const [saved, setSaved] = useState(() => loadProfiles(monitorOnly));
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { name, address, access, inputs } = profile;
  const personal = monitorOnly || access === "monitor";
  const matches = saved.filter((p) =>
    (p.name + " " + p.address).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const sameName = (p: MixerProfile) => p.name.toLowerCase() === name.trim().toLowerCase();
  const customEmpty = access === "custom" && !inputs.length;
  useEffect(() => {
    const element = dialog.current!;
    if (element.showModal) element.showModal();
    else element.setAttribute("open", "");
    return () => element.close?.();
  }, []);

  function update(changes: Partial<MixerProfile>) {
    setProfile({ ...profile, ...changes });
    if ("address" in changes || "access" in changes) setToken("");
    setError("");
    setNotice("");
  }

  function persist(list: MixerProfile[], message: string) {
    try {
      localStorage.setItem(profileKey(monitorOnly), JSON.stringify(list));
      setSaved(list);
      setNotice(message);
      setError("");
    } catch {
      setError("No se pudo guardar el cambio en este dispositivo.");
    }
  }

  function apply(action: "save" | "connect" | "offline") {
    if (customEmpty) return setError("Selecciona al menos una entrada.");
    if (action !== "offline" && !mixerAddress(address))
      return setError(
        "Revisa la dirección del puente. Prueba con un nombre como sonido.local o una IP.",
      );
    const clean = {
      name: name.trim() || "Yamaha DM3",
      address: address.trim(),
      access,
      inputs: access === "custom" ? inputs : [],
    };
    if (action === "save") {
      if (!name.trim()) return setError("Escribe un nombre para guardar la consola.");
      persist(
        [clean, ...saved.filter((p) => !sameName(p))],
        "Consola guardada en este dispositivo sin el código.",
      );
    } else if (action === "connect") {
      if (token.trim().length < 24) return setError("Ingresa el código completo del puente.");
      start(clean, token.trim());
    } else start(clean);
  }

  return (
    <dialog ref={dialog} className="mx-connect" aria-labelledby="mx-connect-title" onCancel={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!searching) apply("connect");
        }}
      >
        <div className="mx-connect-heading">
          <h3 id="mx-connect-title">Conectar consola</h3>
          <button type="button" aria-label="Cerrar conexión" onClick={close}>
            <X />
          </button>
        </div>
        <div className="mx-connect-body">
          {!searching && (
            <>
              <div className="mx-connect-name">
                <label htmlFor="mx-profile">Nombre</label>
                <input
                  id="mx-profile"
                  value={name}
                  maxLength={32}
                  placeholder="Ej. Auditorio"
                  onChange={(e) => update({ name: e.target.value })}
                />
              </div>
              <strong className="mx-model">Yamaha DM3</strong>
              <fieldset>
                <legend>Modo de acceso</legend>
                <div className="mx-choices mx-access">
                  {modes.map(({ id, title, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={id === access}
                      disabled={monitorOnly && id !== "monitor"}
                      onClick={() => update({ access: id })}
                    >
                      <Icon />
                      {title}
                      {id === access && <Check className="mx-check" />}
                    </button>
                  ))}
                </div>
                {personal && (
                  <p>
                    Solo tu mezcla asignada. Pide al técnico la dirección del puente y tu código de
                    monitor.
                  </p>
                )}
                {access === "custom" && (
                  <>
                    <p>
                      Elige las entradas de tu vista personalizada. Los permisos dependen del
                      código.
                    </p>
                    <div className="mx-choices mx-inputs">
                      {Array.from({ length: 16 }, (_, i) => i + 1).map((n) => (
                        <button
                          key={n}
                          type="button"
                          aria-label={"Entrada " + n}
                          aria-pressed={inputs.includes(n)}
                          onClick={() =>
                            update({
                              inputs: inputs.includes(n)
                                ? inputs.filter((x) => x !== n)
                                : [...inputs, n],
                            })
                          }
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </fieldset>
            </>
          )}
          <fieldset>
            <legend>Modo de conexión</legend>
            <div className="mx-choices">
              <button
                type="button"
                aria-pressed={!searching}
                onClick={() => {
                  setSearching(false);
                  setError("");
                  setNotice("");
                }}
              >
                <Cable />
                Directa
              </button>
              <button
                type="button"
                aria-pressed={searching}
                onClick={() => {
                  setSearching(true);
                  setError("");
                  setNotice("");
                  setToken("");
                  setQuery("");
                }}
              >
                <Search />
                Buscar
              </button>
            </div>
          </fieldset>
          {searching ? (
            <>
              <label>
                Consolas guardadas en este dispositivo
                <input
                  type="search"
                  value={query}
                  placeholder="Buscar por nombre o IP"
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              {!matches.length && (
                <p>
                  {saved.length
                    ? "Sin coincidencias."
                    : "Guarda una consola desde Directa para encontrarla aquí."}
                </p>
              )}
              {matches.map((p) => (
                <div key={p.name} className="mx-saved">
                  <button
                    type="button"
                    onClick={() => {
                      update(p);
                      setSearching(false);
                    }}
                  >
                    <strong>{p.name}</strong>
                    <small>
                      {p.address} · {modes.find((m) => m.id === p.access)?.title}
                    </small>
                  </button>
                  <button
                    type="button"
                    aria-label={"Eliminar " + p.name}
                    onClick={() =>
                      persist(
                        saved.filter((s) => s !== p),
                        "Consola eliminada.",
                      )
                    }
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </>
          ) : (
            <>
              <label>
                IP o nombre del puente
                <input
                  value={address}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="sonido.local"
                  onChange={(e) => update({ address: e.target.value })}
                />
              </label>
              <label>
                Código de {personal ? "monitor" : "consola"}
                <input
                  type="password"
                  autoComplete="off"
                  value={token}
                  placeholder="El código no se guarda"
                  onChange={(e) => {
                    setToken(e.target.value);
                    setError("");
                  }}
                />
              </label>
              <div className="mx-connect-options">
                <button type="button" onClick={() => apply("save")}>
                  <Save />
                  {saved.some(sameName) ? "Actualizar" : "Guardar"}
                </button>
                {!monitorOnly && (
                  <details>
                    <summary>Configurar puente</summary>
                    <p>
                      En la computadora de sonido, conecta Mixing Station a la DM3, activa HTTP REST
                      en el puerto 8090 e inicia el puente 1.2. Usa la dirección de esa computadora
                      y el código de console-pairing.json. El puerto predeterminado del puente es
                      8787.
                    </p>
                    <a
                      href={import.meta.env.BASE_URL + "downloads/cfa-playback-bridge.zip"}
                      download
                    >
                      <Download /> Descargar puente y guía
                    </a>
                  </details>
                )}
              </div>
            </>
          )}
        </div>
        <div className="mx-connect-footer">
          {error ? <p role="alert">{error}</p> : notice && <p role="status">{notice}</p>}
          {searching ? (
            <button
              type="button"
              onClick={() => {
                setSearching(false);
                setNotice("");
                setError("");
              }}
            >
              Volver a conexión directa
            </button>
          ) : (
            <>
              <button type="button" onClick={() => apply("offline")}>
                <WifiOff />
                Sin conexión
              </button>
              <button type="submit">
                <Radio />
                Conectar a la mesa
              </button>
            </>
          )}
        </div>
      </form>
    </dialog>
  );
}
