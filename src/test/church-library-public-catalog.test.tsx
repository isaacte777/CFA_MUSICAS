import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useChurchLibrary } from "@/lib/church-library";
import type { LibrarySong } from "@/lib/library-data";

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
  useAdminAuth: () => ({
    multiTenantReady: false,
    isAdmin: false,
    isChurchAdmin: false,
    isSuperAdmin: false,
    activeChurchId: null,
  }),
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
    tenantFunctions.listGlobalSongs.mockReset().mockResolvedValue([sharedSong]);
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
});
