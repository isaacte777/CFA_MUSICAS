import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { createElement, useState, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ScheduleEditor } from "@/components/ScheduleEditor";
import { useChurchLibrary } from "@/lib/church-library";
import { Route as IndexRoute } from "@/routes/index";
import { RepertorioContent } from "@/routes/repertorio";
import { dateKey, weekendDays } from "@/lib/cfa-data";
import { serviceWeekend } from "@/hooks/use-service-weekend";
import type { Service, Song } from "@/lib/cfa-data";
import { importLibraryBackup, readSavedSongs, serializeLibraryBackup, type LibrarySong } from "@/lib/library-data";

const authState = vi.hoisted(() => ({
  multiTenantReady: false,
  isAdmin: false,
  isChurchAdmin: false,
  isSuperAdmin: false,
  activeChurchId: null as string | null,
  email: "",
  churches: [] as Array<{ id: string; name: string; role: "church_admin" | "musician" }>,
  loading: false,
  setActiveChurch: vi.fn(),
  refresh: vi.fn(),
}));
const tenantFunctions = vi.hoisted(() => ({
  cancelChurchInvitation: vi.fn(),
  createChurch: vi.fn(),
  createChurchInvitation: vi.fn(),
  deleteChurchRosterEntry: vi.fn(),
  listChurchInvitations: vi.fn(),
  listChurchMembers: vi.fn(),
  listGlobalSongs: vi.fn(),
  listPublicCfaPraiseTeam: vi.fn(async () => []),
  listChurchRoster: vi.fn(),
  removeChurchMember: vi.fn(),
  renameChurch: vi.fn(),
  saveGlobalSong: vi.fn(),
  deleteGlobalSong: vi.fn(),
  saveChurchRosterEntry: vi.fn(),
  importGlobalSongs: vi.fn(),
  importChurchRoster: vi.fn(),
}));
const servicesFunctions = vi.hoisted(() => ({
  listServices: vi.fn(),
  listAuthenticatedServices: vi.fn(),
  listChurchServices: vi.fn(),
  saveService: vi.fn(),
  deleteService: vi.fn(),
  hidePastServices: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/components/AdminAuthProvider", () => ({
  useAdminAuth: () => authState,
}));
vi.mock("@/lib/tenant.functions", () => tenantFunctions);
vi.mock("@/lib/services.functions", () => servicesFunctions);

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
      email: "",
      churches: [],
      loading: false,
    });
    importLibraryBackup(serializeLibraryBackup({ songs: [], people: [], roles: [] }));
    tenantFunctions.listGlobalSongs.mockReset().mockResolvedValue([sharedSong]);
    tenantFunctions.importGlobalSongs.mockReset().mockResolvedValue({ imported: 1 });
    tenantFunctions.listChurchRoster.mockReset().mockResolvedValue({ people: [], roles: [] });
    servicesFunctions.listServices.mockReset().mockResolvedValue([]);
    servicesFunctions.listAuthenticatedServices.mockReset().mockResolvedValue([]);
    servicesFunctions.listChurchServices.mockReset().mockResolvedValue([]);
  });

  it("uses the shared song catalog when the viewer is not signed in", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client, children });
    const { result } = renderHook(() => useChurchLibrary(), { wrapper });

    await waitFor(() => expect(result.current.songs).toEqual([sharedSong]));
    expect(result.current.catalogEditor(sharedSong)).toBeUndefined();
    expect(tenantFunctions.listGlobalSongs).toHaveBeenCalledOnce();
    client.clear();
  });

  it("finds published songs by the full list label and fills catalog gaps without duplicates", async () => {
    const song = { ...sharedSong, name: "Navidad es Jesús", source: "Rojo ft Marcos Witt", note: "E (Mi)" };
    const link = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    tenantFunctions.listGlobalSongs.mockResolvedValue([{ ...song, link, lyrics: "", note: "" }]);
    const extra = { ...song, name: "Nació en Belén", source: "Cfa Music", link };
    const row = (songs: Song[], publishSchedule = true, isExample = false) => ({
      date: "2026-12-20", updatedAt: "2026-12-15T10:00:00Z", isExample,
      content: { roles: [], voces: [], publishSchedule, sections: [{ title: "Inicio", songs }] },
    });
    servicesFunctions.listServices.mockResolvedValue([
      row([song, extra, { ...extra, lyrics: "" }]),
      row([{ ...song, name: "Privada" }], false),
      row([{ ...song, name: "Ejemplo" }], true, true),
    ]);
    const client = new QueryClient();
    render(<QueryClientProvider client={client}><RepertorioContent /></QueryClientProvider>);
    await screen.findByRole("heading", { name: extra.name });
    expect(document.querySelectorAll(".song-card")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Buscar canción"), { target: { value: "Navidad es Jesús (Rojo ft Marcos Witt)" } });
    expect(screen.getAllByRole("heading", { name: song.name })).toHaveLength(1);
    expect(screen.getByRole("link", { name: link })).toHaveAttribute("href", link);
    expect(screen.getByText(/E \(Mi\)/)).toBeInTheDocument();
    expect(document.querySelector(".song-card-lyrics")?.textContent).toBe(song.lyrics);
    expect(client.getQueryData(["global-songs"])).toMatchObject([{ lyrics: "", note: "" }]);
    client.clear();
  });

  it("edits the visible catalog entry by ID after navigating and keeps it selected after a rename", async () => {
    Object.assign(authState, { multiTenantReady: true, isAdmin: true, isSuperAdmin: true });
    const second = { ...sharedSong, name: "Segunda", id: "second" };
    const catalog = [sharedSong, second];
    tenantFunctions.listGlobalSongs.mockResolvedValue(catalog);
    tenantFunctions.saveGlobalSong.mockImplementationOnce(async ({ data }) => {
      tenantFunctions.listGlobalSongs.mockResolvedValue([{ ...second, ...data }, sharedSong]);
    });
    const client = new QueryClient();
    client.setQueryData(["services", new Date().getFullYear()], []);
    render(<QueryClientProvider client={client}><RepertorioContent /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Ver letra de Admirable" }));
    fireEvent.click(screen.getByRole("button", { name: "Siguiente canción" }));
    fireEvent.click(screen.getByRole("button", { name: "Editar canción Segunda" }));
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "A primera" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await screen.findByRole("button", { name: "Editar canción A primera" });
    expect(tenantFunctions.saveGlobalSong).toHaveBeenCalledWith({
      data: expect.objectContaining({ id: second.id, name: "A primera", lyrics: second.lyrics }),
    });
    expect(screen.getByRole("button", { name: "Canción anterior" })).toBeDisabled();
    client.clear();
  });

  it("edits only the selected service row and keeps the original version on a failed save", async () => {
    const churchId = "4a537243-9e03-45e8-9835-7dbdbe956fe1";
    Object.assign(authState, { multiTenantReady: true, isAdmin: true, isChurchAdmin: true, activeChurchId: churchId, email: "admin@example.com" });
    const { year, month } = serviceWeekend(new Date()).period;
    const date = dateKey(weekendDays(year, month).find(day => day.getDay() === 0)!);
    const first = { name: "Mismo título", source: "", lead: "", note: "", lyrics: "Primera letra" };
    const second = { ...first, lyrics: "Otra versión" };
    const content = {
      publishSchedule: true, roles: [], voces: [],
      sections: [
        { title: "Inicio", songs: [first, { ...first, name: "" }] },
        { title: "Final", songs: [second] },
      ],
    };
    const updatedAt = "2026-12-15T12:00:00Z";
    const rows = [{ date, content, updatedAt }];
    servicesFunctions.listChurchServices.mockResolvedValue(rows);
    servicesFunctions.saveService.mockReset().mockRejectedValueOnce(new Error("La lista cambió."));
    const client = new QueryClient();
    client.setQueryData(["services", churchId, year, "admin"], rows);
    const Component = IndexRoute.options.component!;
    render(<QueryClientProvider client={client}><Component /></QueryClientProvider>);
    await waitFor(() => expect(document.querySelector(".cal-cell .cal-loaded-label")).toBeInTheDocument());
    fireEvent.click(document.querySelector(".cal-cell .cal-loaded-label")!);
    fireEvent.click(screen.getAllByRole("button", { name: "Ver letra de Mismo título" })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Siguiente canción" }));
    fireEvent.click(screen.getByRole("button", { name: "Editar canción Mismo título" }));
    expect(screen.getByLabelText("Letra y acordes")).toHaveValue("Otra versión");
    fireEvent.change(screen.getByLabelText("Letra y acordes"), { target: { value: "Letra corregida" } });
    const newer = structuredClone(content);
    newer.sections[0]!.songs[0]!.name = "Cambio externo";
    client.setQueryData(["services", churchId, year, "admin"], [{ date, content: newer, updatedAt: "2026-12-15T12:01:00Z" }]);
    await screen.findByRole("button", { name: "Ver letra de Cambio externo" });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("La lista cambió.");
    expect(readSavedSongs(churchId, authState.email)).toEqual([]);
    const { data } = servicesFunctions.saveService.mock.calls[0]![0];
    expect(data).toMatchObject({ churchId, date, originalDate: date, expectedUpdatedAt: updatedAt });
    expect(data.content.sections[0]).toEqual(content.sections[0]);
    expect(data.content.sections[1].songs[0].lyrics).toBe("Letra corregida");
    expect(screen.getByLabelText("Letra y acordes")).toHaveValue("Letra corregida");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByText("Otra versión")).toBeInTheDocument();
    client.clear();
  });

  it("opens church management in the main content area from the Iglesias button", async () => {
    const activeChurchId = "4a537243-9e03-45e8-9835-7dbdbe956fe1";
    const year = new Date().getFullYear();
    authState.multiTenantReady = true;
    authState.activeChurchId = activeChurchId;
    authState.email = "musician@example.com";
    authState.churches = [{ id: activeChurchId, name: "CFA Artes", role: "musician" }];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["services", activeChurchId, year], []);
    client.setQueryData(["global-songs"], []);
    const Component = IndexRoute.options.component;
    if (!Component) throw new Error("Calendar component missing");

    render(
      <QueryClientProvider client={client}>
        <Component />
      </QueryClientProvider>,
    );

    const manageChurches = await screen.findByRole("button", { name: "Administrar iglesias" });
    fireEvent.click(manageChurches);

    const heading = await screen.findByRole("heading", { name: "Iglesias" });
    expect(screen.getByRole("main")).toContainElement(heading);
    expect(manageChurches).toHaveAttribute("aria-pressed", "true");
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

  it("lets the picker add an accented song from an active-church saved service", async () => {
    const activeChurchId = "4a537243-9e03-45e8-9835-7dbdbe956fe1";
    const songName = "Solo tú de un corazón";
    const serviceSong: Song = { ...sharedSong, name: songName };
    const service: Service = {
      roles: [],
      voces: [],
      sections: [{ title: "ADORACIÓN", songs: [serviceSong] }],
    };
    authState.multiTenantReady = true;
    authState.isAdmin = true;
    authState.isChurchAdmin = true;
    authState.activeChurchId = activeChurchId;
    tenantFunctions.listGlobalSongs.mockResolvedValue([]);
    servicesFunctions.listChurchServices.mockResolvedValue([{
      date: `${new Date().getFullYear()}-12-19`,
      content: service,
      updatedAt: `${new Date().getFullYear()}-12-19T20:00:00Z`,
    }]);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onChange = vi.fn();
    const value: Service = { roles: [], voces: [], sections: [{ title: "ADORACIÓN", songs: [] }] };
    render(
      <QueryClientProvider client={client}>
        <ScheduleEditor value={value} onChange={onChange} />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("tab", { name: "ADORACIÓN" }));
    fireEvent.click(await screen.findByRole("button", { name: "Buscar en repertorio" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Buscar en el repertorio" }), {
      target: { value: "solo tu de un corazon (CFA Music)" },
    });
    fireEvent.click(await screen.findByRole("button", { name: `Ver letra de ${songName}` }));
    expect(screen.queryByRole("button", { name: /Editar canción/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar letra" }));
    fireEvent.click(await screen.findByRole("button", { name: `Agregar ${songName} a la lista` }));

    expect(onChange).toHaveBeenCalledWith({
      roles: [],
      voces: [],
      sections: [{
        title: "ADORACIÓN",
        songs: [{
          name: songName,
          source: sharedSong.source,
          lead: sharedSong.lead,
          note: sharedSong.note,
          link: sharedSong.link,
          lyrics: sharedSong.lyrics,
        }],
      }],
    });
    expect(servicesFunctions.listChurchServices).toHaveBeenCalled();
    expect(tenantFunctions.listGlobalSongs).toHaveBeenCalled();
    client.clear();
  });

  it("suggests and loads an existing song when its title is typed without accents", async () => {
    const songName = "Solo tú de un corazón";
    const existingSong: LibrarySong = {
      ...sharedSong,
      name: songName,
      note: "D (Re)",
      link: "https://youtu.be/example",
      lyrics: "Letra y acordes existentes",
    };
    tenantFunctions.listGlobalSongs.mockResolvedValue([existingSong]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onChange = vi.fn();
    const value: Service = {
      roles: [],
      voces: [],
      sections: [{
        title: "ADORACIÓN",
        songs: [{ name: "", source: "", lead: "", note: "", link: "", lyrics: "" }],
      }],
    };
    function StatefulEditor() {
      const [currentValue, setCurrentValue] = useState(value);
      return <ScheduleEditor value={currentValue} onChange={next => {
        onChange(next);
        setCurrentValue(next);
      }} />;
    }

    render(
      <QueryClientProvider client={client}>
        <StatefulEditor />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("tab", { name: "ADORACIÓN" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Canción" }), {
      target: { value: "solo tu de un corazon" },
    });
    fireEvent.click(await screen.findByRole("option", { name: /Solo tú de un corazón/ }));

    expect(onChange).toHaveBeenCalledWith({
      roles: [],
      voces: [],
      sections: [{
        title: "ADORACIÓN",
        songs: [{
          name: songName,
          source: existingSong.source,
          lead: existingSong.lead,
          note: existingSong.note,
          link: existingSong.link,
          lyrics: existingSong.lyrics,
        }],
      }],
    });
    client.clear();
  });

  it("can reuse a matching song already elsewhere in the service draft", async () => {
    const songName = "Solo tú de un corazón";
    const existingSong: Song = { ...sharedSong, name: songName, link: "https://youtu.be/example" };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onChange = vi.fn();
    const value: Service = {
      roles: [],
      voces: [],
      sections: [{
        title: "ADORACIÓN",
        songs: [
          existingSong,
          { name: "", source: "", lead: "", note: "", link: "", lyrics: "" },
        ],
      }],
    };
    function StatefulEditor() {
      const [currentValue, setCurrentValue] = useState(value);
      return <ScheduleEditor value={currentValue} onChange={next => {
        onChange(next);
        setCurrentValue(next);
      }} />;
    }

    render(
      <QueryClientProvider client={client}>
        <StatefulEditor />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("tab", { name: "ADORACIÓN" }));
    fireEvent.change(screen.getAllByRole("textbox", { name: "Canción" })[1]!, {
      target: { value: "solo tu" },
    });
    fireEvent.click(await screen.findByRole("option", { name: /Solo tú de un corazón/ }));

    expect(onChange).toHaveBeenLastCalledWith({
      roles: [],
      voces: [],
      sections: [{
        title: "ADORACIÓN",
        songs: [
          existingSong,
          {
            name: existingSong.name,
            source: existingSong.source,
            lead: existingSong.lead,
            note: existingSong.note,
            link: existingSong.link,
            lyrics: existingSong.lyrics,
          },
        ],
      }],
    });
    client.clear();
  });

  it("manages a list-only song with the selected date/version, without editing the global catalog", async () => {
    const song = { ...sharedSong, name: "Canción de la planilla" };
    const other = { ...song, name: "Otra canción" };
    const initial: Service = { roles: [{name:"Guitarra",person:"Ana"}], voces: ["Ana"], publishSchedule: false,
      sections: [{ title: "Alabanza", songs: [song, other] }, { title: "Adoración", songs: [song] }] };
    const churchId = "12345678-1234-1234-1234-123456789abc";
    const row = { date: "2026-12-20", updatedAt: "2026-12-19T14:00:00Z", isExample: false, content: initial };
    Object.assign(authState, { isAdmin: true, isChurchAdmin: true, multiTenantReady: true, activeChurchId: churchId, email: "a@example.test" });
    servicesFunctions.listChurchServices.mockResolvedValue([row]);
    servicesFunctions.saveService.mockReset().mockImplementation(async ({ data }) => {
      servicesFunctions.listChurchServices.mockResolvedValue([{ ...row, content: data.content }]);
      return { date: row.date };
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><RepertorioContent inline /></QueryClientProvider>);
    const manage = await screen.findByRole("button", { name: "Gestionar Canción de la planilla" });
    fireEvent.click(manage);
    expect(screen.getByRole("dialog", {name:"Gestionar canción"})).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button",{name:/Quitar:.*Adoración/}));
    expect(servicesFunctions.saveService).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button",{name:"Sí, quitar"}));
    await screen.findByText("Canción quitada de la lista seleccionada.");
    expect(servicesFunctions.saveService).toHaveBeenCalledExactlyOnceWith({ data: {
      churchId, date: row.date, originalDate: row.date, expectedUpdatedAt: row.updatedAt,
      content: { ...initial, sections: [initial.sections[0], { title: "Adoración", songs: [] }] },
    } });
    expect(await screen.findByRole("button",{name:"Gestionar Canción de la planilla"})).toBeInTheDocument();
    client.clear();
  });

  it("does not offer list management to an owner without administration of that church", async () => {
    Object.assign(authState, { isAdmin: true, isSuperAdmin:true, isChurchAdmin:false, multiTenantReady:true, activeChurchId:"church" });
    servicesFunctions.listChurchServices.mockResolvedValue([{
      date: "2026-12-20", updatedAt: "2026-12-19T14:00:00Z", isExample: false,
      content: { roles:[], voces:[], sections:[{title:"Alabanza",songs:[{...sharedSong,name:"Solo en una lista"}]}] },
    }]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><RepertorioContent inline /></QueryClientProvider>);
    await screen.findByRole("button",{name:"Ver letra de Solo en una lista"});
    expect(screen.queryByRole("button",{name:"Gestionar Solo en una lista"})).toBeNull();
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

    expect(syncResult).toEqual({ imported: 1, localHasDetails: true, matchedSongs: 1 });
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

  it("does not upload when no local songs match the catalog", async () => {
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
      matchedSongs: 0,
    });
    expect(tenantFunctions.importGlobalSongs).not.toHaveBeenCalled();
    client.clear();
  });

  it("does not restore locally cached songs that are absent from the super-admin catalog", async () => {
    const retainedLocalSong = { ...sharedSong, id: "local-song" };
    const deletedLocalSong = { ...sharedSong, id: "deleted-song", name: "Canción eliminada" };
    importLibraryBackup(serializeLibraryBackup({
      songs: [retainedLocalSong, deletedLocalSong],
      people: [],
      roles: [],
    }));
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

    await waitFor(() => expect(result.current.songs).toHaveLength(1));
    await expect(result.current.syncLocalSongsToGlobal()).resolves.toEqual({
      imported: 1,
      localHasDetails: true,
      matchedSongs: 1,
    });
    expect(tenantFunctions.importGlobalSongs).toHaveBeenCalledWith({
      data: {
        songs: [{
          name: sharedSong.name,
          source: sharedSong.source,
          lead: sharedSong.lead,
          note: sharedSong.note,
          link: sharedSong.link,
          lyrics: sharedSong.lyrics,
        }],
      },
    });
    expect(tenantFunctions.importGlobalSongs.mock.calls[0]?.[0].data.songs)
      .not.toContainEqual(expect.objectContaining({ name: deletedLocalSong.name }));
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
