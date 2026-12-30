import { markRosterFunctionsCopied, planRosterFunctionCopy, readPendingRosterFunctions, readRosterFunctions, rosterFunctions, writeRosterFunctions } from '@/lib/roster-functions';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useMemo, useState } from 'react';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { isServicePublished, type Song } from '@/lib/cfa-data';
import { saveService } from '@/lib/services.functions';
import { indexSongOccurrences, updateSongOccurrence, type SongOccurrence } from '@/lib/repertorio-song-sources';
import { servicesOptions } from '@/lib/services-query';
import { indexRepertoireSections } from '@/lib/repertorio-sections';
import {
  saveLocalRosterEntry,
  addSong,
  importLibraryBackup,
  mergeSavedServiceSongs,
  mergeServiceSongs,
  parseLibraryBackup,
  readSavedSongs,
  removePerson,
  removeRole,
  removeSong,
  serializeLibraryBackup,
  songKey,
  updateSong,
  updateSavedSongCopy,
  useLibrary,
  type LibraryEntry,
  type LibrarySong,
} from '@/lib/library-data';
import {
  deleteChurchRosterEntry,
  deleteGlobalSong,
  importChurchRoster,
  importGlobalSongs,
  listChurchRoster,
  listGlobalSongs,
  saveChurchRosterEntry,
  saveGlobalSong,
  saveCreativeSongLyrics,
  submitCreativeGlobalSong,
} from '@/lib/tenant.functions';

const rosterNameKey = (name: string) => name.trim().toLocaleLowerCase('es');

function enrichGlobalSongsWithLocalDetails(sharedSongs: LibrarySong[], localSongs: LibrarySong[]) {
  const localByKey = new Map(localSongs.map(song => [songKey(song), song]));
  return sharedSongs.map(shared => {
    const local = localByKey.get(songKey(shared));
    if (!local) return shared;
    return {
      ...shared,
      lead: shared.lead.trim() ? shared.lead : local.lead,
      note: shared.note.trim() ? shared.note : local.note,
      link: shared.link.trim() ? shared.link : local.link,
      lyrics: shared.lyrics.trim() ? shared.lyrics : local.lyrics,
    };
  });
}

export function useChurchLibrary(serviceYear = new Date().getFullYear()) {
  const auth = useAdminAuth();
  const localLibrary = useLibrary();
  const queryClient = useQueryClient();
  const getSongs = useServerFn(listGlobalSongs);
  const getRoster = useServerFn(listChurchRoster);
  const saveSongRemote = useServerFn(saveGlobalSong);
  const saveCreativeLyrics = useServerFn(saveCreativeSongLyrics);
  const submitCreative = useServerFn(submitCreativeGlobalSong);
  const deleteSongRemote = useServerFn(deleteGlobalSong);
  const saveRosterRemote = useServerFn(saveChurchRosterEntry);
  const deleteRosterRemote = useServerFn(deleteChurchRosterEntry);
  const importSongsRemote = useServerFn(importGlobalSongs);
  const importRosterRemote = useServerFn(importChurchRoster);

  const songsQuery = useQuery({
    queryKey: ['global-songs'],
    queryFn: () => getSongs(),
  });
  const churchId = auth.multiTenantReady ? auth.activeChurchId : null;
  const currentYear = new Date().getFullYear();
  const saveList = useServerFn(saveService);
  const [copiesRevision, setCopiesRevision] = useState(0);
  const canManageLists = !auth.loading && (auth.multiTenantReady ? auth.isChurchAdmin && Boolean(churchId) : auth.isAdmin);
  const listManagementScope = canManageLists ? `${churchId ?? 'legacy'}:${auth.email}` : null;
  const copies = useMemo(() => {
    if (!canManageLists || !churchId || !auth.email) return [];
    return readSavedSongs(churchId, auth.email);
  }, [canManageLists, churchId, auth.email, copiesRevision]);
  const copyMap = useMemo(() => new Map(copies.map(song => [songKey(song), song])), [copies]);
  const years = new Set([serviceYear, currentYear]);
  // The calendar starts in 2026. Keep past services available after the year changes.
  for (let year = 2026; year < currentYear; year++) years.add(year);
  const serviceLists = useQueries({
    queries: [...years].map(year => ({
      ...servicesOptions(year, churchId, auth.isAdmin),
      enabled: !auth.loading,
      ...(year !== serviceYear && year !== currentYear ? { refetchInterval: false as const } : {}),
    })),
    combine: queries => ({
      rows: queries.flatMap(query => query.data ?? []),
      error: queries.find(query => query.error)?.error ?? null,
      loading: queries.some(query => query.isLoading),
    }),
  });
  const rosterQuery = useQuery({
    queryKey: ['church-roster', auth.activeChurchId],
    queryFn: () => getRoster({ data: { churchId: auth.activeChurchId! } }),
    enabled: auth.multiTenantReady && Boolean(auth.activeChurchId),
    refetchInterval: 20_000,
  });
  const catalogSongs = useMemo(() => {
    if (songsQuery.data) return auth.isAdmin ? enrichGlobalSongsWithLocalDetails(songsQuery.data, localLibrary.songs) : songsQuery.data;
    return auth.multiTenantReady || !auth.isAdmin ? [] : localLibrary.songs;
  }, [songsQuery.data, localLibrary.songs, auth.multiTenantReady, auth.isAdmin]);
  const visibleLists = useMemo(
    () => serviceLists.rows.filter(row => (!auth.loading && auth.isAdmin) || isServicePublished(row.content)),
    [serviceLists.rows, auth.loading, auth.isAdmin],
  );
  const songOccurrences = useMemo(() => indexSongOccurrences(canManageLists ? visibleLists : []), [visibleLists, canManageLists]);
  const repertoireSectionIndex = useMemo(() => indexRepertoireSections(visibleLists), [visibleLists]);
  const songs = useMemo(() => {
    const merged = mergeSavedServiceSongs(songsQuery.data ?? catalogSongs, visibleLists);
    const fromLists = songsQuery.data ? enrichGlobalSongsWithLocalDetails(merged, catalogSongs) : merged;
    if (auth.loading || !auth.isAdmin) return fromLists;
    // Device history can supply missing details, but never override the server.
    if (auth.multiTenantReady) {
      if (!auth.isChurchAdmin || !churchId || !auth.email) return fromLists;
      return mergeServiceSongs(fromLists, copies, -1);
    }
    return mergeServiceSongs(fromLists, localLibrary.songs.filter(song => song.updatedAt > 0), -1);
  }, [songsQuery.data, catalogSongs, visibleLists, auth.loading, auth.isAdmin, auth.multiTenantReady, auth.isChurchAdmin, churchId, auth.email, localLibrary.songs, copies]);
  const [rosterRevision, setRosterRevision] = useState(0);
  const supportsSharedFunctions = rosterQuery.data?.supportsSharedFunctions === true;
  const deviceFunctions = useMemo(() => {
    if (!churchId || supportsSharedFunctions || auth.loading) return new Map<string, string[]>();
    return readRosterFunctions(churchId);
  }, [churchId, supportsSharedFunctions, auth.loading, rosterRevision]);
  const people = auth.multiTenantReady ? (rosterQuery.data?.people ?? []).map(person => ({
    ...person, functions: supportsSharedFunctions ? person.functions ?? [] : deviceFunctions.get(person.id) ?? [],
  })) : localLibrary.people;
  const roles = auth.multiTenantReady ? rosterQuery.data?.roles ?? [] : localLibrary.roles;
  const copyPlan = useMemo(() => {
    if (!churchId || !auth.isChurchAdmin || auth.loading || !supportsSharedFunctions) return null;
    return planRosterFunctionCopy(rosterQuery.data?.people ?? [], readPendingRosterFunctions(churchId));
  }, [churchId, auth.isChurchAdmin, auth.loading, supportsSharedFunctions, rosterQuery.data, rosterRevision]);
  const songsError = (auth.multiTenantReady ? songsQuery.error : null) ?? serviceLists.error;
  const error = songsError ?? rosterQuery.error ?? null;
  const songsLoading = songsQuery.isLoading || serviceLists.loading;
  const editableSongIds = new Set(
    !auth.loading && (auth.multiTenantReady ? auth.isSuperAdmin || auth.canEditCreativeLyrics : auth.isAdmin)
      ? catalogSongs.map(song => song.id)
      : [],
  );

  async function saveSong(input: Omit<LibrarySong, 'id' | 'updatedAt'>, id?: string) {
    if (!auth.multiTenantReady) {
      if (id) updateSong(id, input);
      else addSong(input);
      return;
    }
    if(auth.canEditCreativeLyrics&&!auth.isSuperAdmin){
      if(id)throw new Error('Usá la edición de letras y acordes para canciones existentes.');
      await submitCreative({data:input});return;
    }
    if (!auth.isSuperAdmin) throw new Error('Solo el Owner puede modificar el catálogo global.');
    await saveSongRemote({ data: { ...input, ...(id ? { id } : {}) } });
    await queryClient.invalidateQueries({ queryKey: ['global-songs'] });
  }

  function catalogEditor(song: LibrarySong | undefined, clearFilter?: () => void) {
    // Songs found only in a service have no editable catalog row.
    if (!song || !editableSongIds.has(song.id)) return;
    if(auth.canEditCreativeLyrics&&!auth.isSuperAdmin)return {
      scope:'Equipo creativo · Solo letra y acordes',
      lyricsOnly:true,
      async save(input: Omit<LibrarySong, 'id' | 'updatedAt'>) {
        await saveCreativeLyrics({data:{id:song.id,lyrics:input.lyrics,updatedAt:song.updatedAt}});
        await queryClient.invalidateQueries({queryKey:['global-songs']});
      },
    };
    return {
      scope: auth.multiTenantReady ? 'Catálogo global' : 'Repertorio local',
      async save(input: Omit<LibrarySong, 'id' | 'updatedAt'>) {
        if (input.name !== song.name || input.source !== song.source || input.lead !== song.lead) clearFilter?.();
        await saveSong(input, song.id);
      },
    };
  }

  async function updateListSong(occurrence: SongOccurrence, replacement: Song | null) {
    if (!canManageLists) throw new Error('No tenés permiso para editar las listas de esta iglesia.');
    if (typeof navigator !== 'undefined' && !navigator.onLine) throw new Error('Conectate a internet para guardar la lista.');
    const row = visibleLists.find(item => item.date === occurrence.date);
    const content = updateSongOccurrence(row, occurrence, replacement);
    await saveList({ data: { date: occurrence.date, originalDate: occurrence.date, expectedUpdatedAt: occurrence.version, churchId, content } });
    if (churchId && auth.email) {
      try { updateSavedSongCopy(churchId, auth.email, songKey(occurrence.song), null); } catch { /* the list has already been saved */ }
      setCopiesRevision(value => value + 1);
    }
    await queryClient.invalidateQueries({ queryKey: ['services'] });
  }

  function updatePersonalSong(key: string, replacement: Song | null) {
    if (!canManageLists || !churchId || !auth.email || !copyMap.has(key) || songOccurrences.has(key)) {
      throw new Error('La copia ya no está disponible. Volvé al repertorio y abrila de nuevo.');
    }
    updateSavedSongCopy(churchId, auth.email, key, replacement);
    setCopiesRevision(value => value + 1);
  }

  async function deleteSong(id: string) {
    if (!auth.multiTenantReady) {
      removeSong(id);
      return;
    }
    if (!auth.isSuperAdmin) throw new Error('Solo el Owner puede modificar el catálogo global.');
    await deleteSongRemote({ data: { id } });
    await queryClient.invalidateQueries({ queryKey: ['global-songs'] });
  }

  async function syncLocalSongsToGlobal(): Promise<{ imported: number; localHasDetails: boolean; matchedSongs: number }> {
    if (!auth.multiTenantReady || !auth.isSuperAdmin) {
      throw new Error('Solo el Owner puede completar el catálogo global.');
    }
    if (!songsQuery.data) {
      throw new Error('No se pudo leer el catálogo compartido antes de sincronizar. Intenta nuevamente.');
    }

    const fields = ['lead', 'note', 'link', 'lyrics'] as const;
    const displayFields = ['note', 'link', 'lyrics'] as const;
    const localByKey = new Map(localLibrary.songs.map(song => [songKey(song), song]));
    const matchingSongs = songsQuery.data.flatMap(shared => {
      const local = localByKey.get(songKey(shared));
      return local ? [{ shared, local }] : [];
    });
    const localHasDetails = matchingSongs.some(({ local }) => displayFields.some(field => local[field].trim()));
    const songsToSync = matchingSongs.flatMap(({ shared, local }) => {
      const hasMissingDetails = fields.some(field => !shared[field].trim() && local[field].trim());
      if (!hasMissingDetails) return [];
      return [{
        name: shared.name,
        source: shared.source,
        lead: shared.lead.trim() ? shared.lead : local.lead,
        note: shared.note.trim() ? shared.note : local.note,
        link: shared.link.trim() ? shared.link : local.link,
        lyrics: shared.lyrics.trim() ? shared.lyrics : local.lyrics,
        ...(shared.category ? { category: shared.category } : {}),
      }];
    });
    if (!songsToSync.length) return { imported: 0, localHasDetails, matchedSongs: matchingSongs.length };

    const { imported } = await importSongsRemote({ data: { songs: songsToSync } });
    await queryClient.invalidateQueries({ queryKey: ['global-songs'] });
    return { imported, localHasDetails, matchedSongs: matchingSongs.length };
  }

  async function saveRosterEntry(kind: 'person' | 'role', name: string, id?: string, functions?: string[]) {
    if (auth.loading) throw new Error('Todavía se está verificando tu acceso.');
    if (!auth.multiTenantReady) {
      if (!auth.isAdmin) throw new Error('Solo el administrador puede gestionar convocados.');
      saveLocalRosterEntry(kind, name, id, functions);
      return;
    }
    if (!auth.isChurchAdmin || !churchId) throw new Error('Solo el administrador de la iglesia activa puede gestionar convocados.');
    const list = kind === 'person' ? people : roles;
    const previous = list.find(entry => entry.id === id);
    if (id && !previous) throw new Error('Este registro ya no está disponible.');
    if (list.some(entry => entry.id !== id && rosterNameKey(entry.name) === rosterNameKey(name))) throw new Error('Ese nombre ya existe.');
    const shared = kind === 'person' && supportsSharedFunctions && functions !== undefined;
    let savedId = id;
    if (!id || previous?.name !== name || shared) {
      const saved = await saveRosterRemote({ data: {
        churchId, kind, name, ...(id ? { id } : {}),
        ...(shared ? { functions: rosterFunctions(functions) } : {}),
      } });
      savedId = saved.id;
      await queryClient.invalidateQueries({ queryKey: ['church-roster', churchId] });
      await queryClient.invalidateQueries({ queryKey: ['owner-musician-accounts'] });
    }
    if (kind === 'person' && !supportsSharedFunctions && functions !== undefined) {
      if (!savedId) throw new Error('No se encontró el registro para guardar sus funciones.');
      writeRosterFunctions(churchId, savedId, functions);
      setRosterRevision(value => value + 1);
    }
  }

  async function copyDeviceRosterFunctions() {
    if (auth.loading || !auth.isChurchAdmin || !churchId || !supportsSharedFunctions) {
      throw new Error('Solo el administrador de la iglesia activa puede copiar estas funciones.');
    }
    const scope = churchId;
    const current = await getRoster({ data: { churchId: scope } });
    if (!current.supportsSharedFunctions) throw new Error('El guardado compartido todavía no está disponible.');
    const plan = planRosterFunctionCopy(current.people, readPendingRosterFunctions(scope));
    const confirmed = [...plan.matches];
    let copied = 0;
    let skipped = plan.conflicts;
    let failed = 0;
    for (const { id, name, functions } of plan.ready) {
      try {
        const saved = await saveRosterRemote({ data: { churchId: scope, kind: 'person', id, name, functions, copyLocalFunctions: true } });
        if (saved.id) { copied += 1; confirmed.push(id); }
        else skipped += 1;
      } catch { failed += 1; }
    }
    markRosterFunctionsCopied(scope, confirmed);
    setRosterRevision(value => value + 1);
    await queryClient.invalidateQueries({ queryKey: ['church-roster', scope] });
    return { copied, matched: plan.matches.length, skipped, failed };
  }

  async function deleteRosterEntry(kind: 'person' | 'role', id: string) {
    if (!auth.multiTenantReady) {
      if (kind === 'person') removePerson(id);
      else removeRole(id);
      return;
    }
    if (!auth.isChurchAdmin || !auth.activeChurchId) throw new Error('Solo el administrador de la iglesia activa puede gestionar convocados.');
    await deleteRosterRemote({ data: { churchId: auth.activeChurchId, kind, id } });
    if (kind === 'person' && !supportsSharedFunctions) {
      try { writeRosterFunctions(auth.activeChurchId, id, []); } catch { /* An orphaned entry cannot match a different server ID. */ }
      setRosterRevision(value => value + 1);
    }
    await queryClient.invalidateQueries({ queryKey: ['church-roster', auth.activeChurchId] });
    await queryClient.invalidateQueries({ queryKey: ['owner-musician-accounts'] });
  }

  function exportBackup() {
    const backedUpPeople = auth.multiTenantReady && !supportsSharedFunctions ? people.map(entry => {
      if (deviceFunctions.has(entry.id)) return entry;
      const { functions: _unassigned, ...rest } = entry;
      return rest;
    }) : people;
    return serializeLibraryBackup({ songs: catalogSongs, people: backedUpPeople, roles });
  }

  async function importBackup(raw: string): Promise<{ songs: number; people: number; roles: number }> {
    const restored = parseLibraryBackup(raw);
    if (!auth.multiTenantReady) return importLibraryBackup(raw);

    let importedSongs = 0;
    let importedPeople = 0;
    let importedRoles = 0;
    if (auth.isSuperAdmin) {
      const current = new Map((songsQuery.data ?? await getSongs()).map(song => [songKey(song), song]));
      const songs = restored.songs.map(({ name, source, lead, note, link, lyrics, category }) => {
        const existing = current.get(songKey({ name, source }));
        const nextCategory = category ?? existing?.category;
        return { name, source, lead, note, link, lyrics: lyrics || (nextCategory ? existing?.lyrics ?? '' : ''), ...(nextCategory ? { category: nextCategory } : {}) };
      });
      const { imported } = await importSongsRemote({ data: { songs } });
      importedSongs = imported;
    }
    if (auth.isChurchAdmin && auth.activeChurchId) {
      await importRosterRemote({
        data: {
          churchId: auth.activeChurchId,
          people: restored.people.map((entry: LibraryEntry) => ({ name: entry.name })),
          roles: restored.roles.map((entry: LibraryEntry) => ({ name: entry.name })),
        },
      });
      const withFunctions = restored.people.filter(entry => entry.functions !== undefined);
      if (withFunctions.length) {
        const scope = auth.activeChurchId;
        const roster = await getRoster({ data: { churchId: scope } });
        const byName = new Map(roster.people.map(person => [rosterNameKey(person.name), person]));
        for (const entry of withFunctions) {
          const person = byName.get(rosterNameKey(entry.name));
          if (!person) continue;
          if (roster.supportsSharedFunctions) {
            await saveRosterRemote({ data: { churchId: scope, kind: 'person', id: person.id, name: person.name, functions: entry.functions } });
          } else {
            writeRosterFunctions(scope, person.id, entry.functions ?? []);
          }
        }
        setRosterRevision(value => value + 1);
      }
      importedPeople = restored.people.length;
      importedRoles = restored.roles.length;
    }
    if (!auth.isSuperAdmin && !auth.isChurchAdmin) {
      throw new Error('Tu rol no permite importar canciones ni convocados.');
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['global-songs'] }),
      queryClient.invalidateQueries({ queryKey: ['church-roster', auth.activeChurchId] }),
      queryClient.invalidateQueries({ queryKey: ['owner-musician-accounts'] }),
    ]);
    return { songs: importedSongs, people: importedPeople, roles: importedRoles };
  }

  return {
    songs,
    catalogSongs,
    repertoireSectionIndex,
    songOccurrences,
    personalSongCopies: copyMap,
    listManagementScope,
    updateListSong,
    updatePersonalSong,
    people,
    roles,
    supportsSharedFunctions,
    deviceRosterCopyCount: (copyPlan?.ready.length ?? 0) + (copyPlan?.matches.length ?? 0),
    deviceRosterCopyConflictCount: copyPlan?.conflicts ?? 0,
    copyDeviceRosterFunctions,
    rosterLoading: auth.multiTenantReady && Boolean(churchId && rosterQuery.isLoading),
    isLoading: songsLoading || (auth.multiTenantReady && Boolean(auth.activeChurchId && rosterQuery.isLoading)),
    songsLoading,
    songsError,
    error,
    saveSong,
    catalogEditor,
    deleteSong,
    syncLocalSongsToGlobal,
    saveRosterEntry,
    deleteRosterEntry,
    exportBackup,
    importBackup,
  };
}
