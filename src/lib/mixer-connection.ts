export type MixerProfile = {
  name: string;
  address: string;
  access: "full" | "monitor" | "custom";
  inputs: number[];
};

export function mixerAddress(address: string) {
  const raw = address.trim();
  if (!raw || /[\s\\?#@]/.test(raw)) return null;
  try {
    const explicit = raw.includes("://");
    const url = new URL(explicit ? raw : "wss://" + raw);
    if (url.protocol !== "wss:" && !(location.protocol === "http:" && url.protocol === "ws:"))
      return null;
    if (!url.hostname || url.pathname !== "/" || url.username || url.password) return null;
    if (!explicit && !raw.replace(/\/$/, "").match(/:\d+$/)) url.port = "8787";
    return url.href;
  } catch {
    return null;
  }
}

export function profileKey(monitorOnly: boolean) {
  return "cfa.dm3.profiles.v1." + (monitorOnly ? "monitor" : "console");
}

export function loadProfiles(monitorOnly: boolean): MixerProfile[] {
  try {
    const list = JSON.parse(localStorage.getItem(profileKey(monitorOnly)) ?? "[]");
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (p) =>
          p &&
          typeof p.name === "string" &&
          p.name.trim() &&
          p.name.length <= 32 &&
          typeof p.address === "string" &&
          mixerAddress(p.address) &&
          (p.access === "monitor" || (!monitorOnly && ["full", "custom"].includes(p.access))) &&
          Array.isArray(p.inputs) &&
          p.inputs.length <= 16 &&
          p.inputs.every((n: number) => Number.isInteger(n) && n >= 1 && n <= 16),
      )
      .map(({ name, address, access, inputs }) => ({ name, address, access, inputs }));
  } catch {
    return [];
  }
}
