import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useChurchLibrary } from "@/lib/church-library";
import { importLibraryBackup, serializeLibraryBackup, type LibrarySong } from "@/lib/library-data";

const authState = vi.hoisted(() => ({
  multiTenantReady: false,
  isAdmin: false,
  isChurchAdmin: false,
  isSuperAdmin: false,
  activeChurchId: null as string | null,
}));
const tenantFunctions = vi.hoisted(() => ({
  listGlobalSongs: vi.fn(),
  listChurchRoster: vi.fn(),
  saveGlobalSong: vi.fn(),
  deleteGlobalSong: vi.fn(),
  saveChurchRosterEntry: vi.fn(),
  deleteChurchRosterEntry: vi.fn(),
  importGlobalSongs: vi.fn(),
  importChurchRoster: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/components/AdminAuthProvider", () => ({
  useAdminAuth: () => authState,
}));
vi.mock("@/lib/tenant.functions", () => tenantFunctions);

const sharedSong: LibrarySong = {
  id: "shared-song",
  name: "Admirable",
  source: "CFA Music",
  lead: "Gustavo",
  note: "C (Do)",
  link: "",
  lyrics: "Tono: C\nF\nÉl vio mi condición",
  updatedAt: 1,
};

describe("Public shared repertoire", () => {
  beforeEach(() => {
    localStorage.clear();
    Object.assign(authState, {
      multiTenantReady: false,
      isAdmin: false,
      isChurchAdmin: false,
      isSuperAdmin: false,
      activeChurchId: null,
    });
    importLibraryBackup(serializeLibraryBackup({ songs: [], people: [], roles: [] }));
    tenantFunctions.listGlobalSongs.mockReset().mockResolvedValue([sharedSong]);
    tenantFunctions.importGlobalSongs.mockReset().mockResolvedValue({ imported: 1 });
  });

  it("uses the shared song catalog when the viewer is not signed in", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client, children });
    const { result } = renderHook(() => useChurchLibrary(), { wrapper });

    await waitFor(() => expect(result.current.songs).toEqual([sharedSong]));
    expect(tenantFunctions.listGlobalSongs).toHaveBeenCalledOnce();
    client.clear();
  });

  it("keeps local lyrics, key and link when the shared catalog has only song identities", async () => {
    const localSong = { ...sharedSong, id: "local-song" };
    importLibraryBackup(serializeLibraryBackup({ songs: [localSong], people: [], roles: [] }));
    tenantFunctions.listGlobalSongs.mockResolvedValue([
      { ...sharedSong, lead: "", note: "", link: "", lyrics: "" },
    ]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client, children });
    const { result } = renderHook(() => useChurchLibrary(), { wrapper });

    await waitFor(() =>
      expect(result.current.songs[0]).toMatchObject({
        id: sharedSong.id,
        lead: sharedSong.lead,
        note: sharedSong.note,
        link: sharedSong.link,
        lyrics: sharedSong.lyrics,
      }),
    );
    client.clear();
  });

  it("lets a super admin fill missing shared song details from this device", async () => {
    const localSong = { ...sharedSong, id: "local-song" };
    importLibraryBackup(serializeLibraryBackup({ songs: [localSong], people: [], roles: [] }));
    tenantFunctions.listGlobalSongs.mockResolvedValue([
      { ...sharedSong, lead: "", note: "", link: "", lyrics: "" },
    ]);
    authState.multiTenantReady = true;
    authState.isAdmin = true;
    authState.isSuperAdmin = true;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client, children });
    const { result } = renderHook(() => useChurchLibrary(), { wrapper });

    await waitFor(() => expect(result.current.songs[0]?.lyrics).toBe(localSong.lyrics));
    const syncResult = await result.current.syncLocalSongsToGlobal();

    expect(syncResult).toEqual({ imported: 1, localHasDetails: true });
    expect(tenantFunctions.importGlobalSongs).toHaveBeenCalledWith({
      data: {
        songs: [
          {
            name: sharedSong.name,
            source: sharedSong.source,
            lead: sharedSong.lead,
            note: sharedSong.note,
            link: sharedSong.link,
            lyrics: sharedSong.lyrics,
          },
        ],
      },
    });
    client.clear();
  });

  it("reports when this device has no local details to upload", async () => {
    authState.multiTenantReady = true;
    authState.isSuperAdmin = true;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client, children });
    const { result } = renderHook(() => useChurchLibrary(), { wrapper });

    await waitFor(() => expect(result.current.songs).toHaveLength(1));
    await expect(result.current.syncLocalSongsToGlobal()).resolves.toEqual({
      imported: 0,
      localHasDetails: false,
    });
    expect(tenantFunctions.importGlobalSongs).not.toHaveBeenCalled();
    client.clear();
  });

  it("does not sync local data when the shared catalog could not be read", async () => {
    authState.multiTenantReady = true;
    authState.isSuperAdmin = true;
    tenantFunctions.listGlobalSongs.mockRejectedValue(new Error("Catalog unavailable"));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client, children });
    const { result } = renderHook(() => useChurchLibrary(), { wrapper });

    await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
    await expect(result.current.syncLocalSongsToGlobal()).rejects.toThrow(
      "No se pudo leer el catálogo compartido antes de sincronizar. Intenta nuevamente.",
    );
    expect(tenantFunctions.importGlobalSongs).not.toHaveBeenCalled();
    client.clear();
  });
});
