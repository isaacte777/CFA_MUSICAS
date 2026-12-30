import { setActivitySong } from '@/lib/musician-activity';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject, type TouchEvent as ReactTouchEvent } from 'react';
import { createPortal } from 'react-dom';
import { useOnline } from '@/hooks/use-online';
import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Guitar,
  Minus,
  Music2,
  Maximize2,
  Minimize2,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  ScrollText,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import { songLink, youtubeId, type Song } from '@/lib/cfa-data';
import { songKey } from '@/lib/library-data';
import { fetchSongsterrTabScore } from '@/lib/songsterr-tab-storage';
import { splitSongDrumDetails } from '@/lib/drum-tablature';
import { normalizeDrumVideoUrl } from '@/lib/drum-video';
import { scoreToAsciiDrumTab } from '@/lib/tab/drum-ascii';
import { Button } from '@/components/ui/button';
import { originalKey, transposeChord } from '@/lib/song-transposition';
import { karaokeSheet, type karaokePosition } from '@/lib/karaoke';
import { capoFrets, capoLabel, capoTransposition, musicianKeys, scrollPosition } from '@/lib/musician-viewer';
import { SongLine } from '@/components/SongLine';
import { HarmonicDegrees, HarmonicReading, allDegreeNumbers } from '@/components/HarmonicDegrees';
import { KaraokeBar } from '@/components/KaraokeBar';
import { SongVideoPanel, type YouTubePlaybackState } from '@/components/SongVideoPanel';
import { SongForm, LyricsOnlyForm, type SongEditor } from '@/components/SongForm';
import { useBackPanel } from '@/lib/use-back-panel';
import { APP_BACK_EVENT } from '@/lib/app-back-navigation';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { instruments, isInstrument, type Instrument } from '@/lib/instrument-chords';
import { DrumStaffNotation } from '@/components/DrumStaffNotation';
import { DrumSheetPagesViewer } from '@/components/DrumSheetPagesViewer';
import { parseDrumTabToMeasures } from '@/lib/drum-notation';
import { computeDrumNotationPlayheadAtTime } from '@/lib/drum-playhead';
import { usePrivateDrumPdf } from '@/hooks/use-private-drum-pdf';
import { buildDrumLyricsView } from '@/lib/drum-tablature';
import '@/song-transposition.css';
import '@/components/musician-tools.css';
import '@/components/chord-diagram.css';
import '@/components/lyrics-desktop.css';
import '@/components/lyrics-motion.css';
import '@/components/lyrics-mobile.css';
import '@/components/drum-video-focus.css';
import { LyricsReadingActions, LyricsToolCard, LyricsToolOptions, LyricsToolStep, LyricsToolsEdge, LyricsToolsPanel } from '@/components/LyricsMobileTools';
import { useLyricsMotion } from './use-lyrics-motion';
import { useSongChangeMotion } from './use-song-change-motion';

const desktopQuery = '(min-width: 960px)';
function desktopSnapshot() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.(desktopQuery).matches);
}
function subscribeToDesktop(change: () => void) {
  const media = window.matchMedia?.(desktopQuery);
  media?.addEventListener?.('change', change);
  return () => media?.removeEventListener?.('change', change);
}
function sectionName(text: string) {
  const label = text.trim().match(/^\[([^\]]+)\](?:\s|$)/)?.[1]?.trim() || '';
  return /^[A-G](?:[#b])?(?:m|maj|sus|add|dim|aug|\d)*$/.test(label) ? '' : label;
}


type SongViewerSettings = {
  semitones: number;
  capo: number;
  fontSize: number;
  speed: number;
  instrument: Instrument;
  romanChords?: boolean;
};

const SONG_SETTINGS_PREFIX = 'cfa-musician-song-settings-v1:';
const DEFAULT_SONG_SETTINGS: SongViewerSettings = {
  semitones: 0,
  capo: 0,
  fontSize: 2,
  speed: 24,
  instrument: 'guitar',
};

function songSettingsStorageKey(song: Song) {
  return `${SONG_SETTINGS_PREFIX}${encodeURIComponent(songKey(song))}`;
}

function readSongSettings(song: Song): { settings: SongViewerSettings; error: string } {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(songSettingsStorageKey(song));
  } catch {
    return { settings: { ...DEFAULT_SONG_SETTINGS }, error: 'No se pudieron leer los ajustes guardados de esta canción.' };
  }
  if (!raw) return { settings: { ...DEFAULT_SONG_SETTINGS }, error: '' };

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { settings: { ...DEFAULT_SONG_SETTINGS }, error: 'Los ajustes guardados de esta canción no se pudieron interpretar.' };
  }
  if (!value || typeof value !== 'object') {
    return { settings: { ...DEFAULT_SONG_SETTINGS }, error: 'Los ajustes guardados de esta canción no tienen un formato válido.' };
  }

  const saved = value as Record<string, unknown>;
  const semitones = saved['semitones'];
  const capo = saved['capo'];
  const fontSize = saved['fontSize'];
  const speed = saved['speed'];
  return {
    settings: {
      semitones: typeof semitones === 'number' && Number.isSafeInteger(semitones) ? semitones : 0,
      capo: typeof capo === 'number' && capoFrets.includes(capo) ? capo : 0,
      fontSize: typeof fontSize === 'number' && Number.isInteger(fontSize) && fontSize >= 1 && fontSize <= 5 ? fontSize : 2,
      speed: typeof speed === 'number' && Number.isInteger(speed) && speed >= 12 && speed <= 60 && (speed - 12) % 2 === 0 ? speed : 24,
      romanChords: saved['romanChords'] === true,
      instrument: typeof saved['instrument'] === 'string' && isInstrument(saved['instrument']) ? saved['instrument'] : 'guitar',
    },
    error: '',
  };
}

type ViewerSong = Song & { id?: string };
type EditAccess = { getEditor?: (index: number) => SongEditor | undefined };

/** "Letra" button for a song row; opens a window with the title, artist, lyrics and YouTube video. */
export function SongLyricsButton({ song, songs, songIndex, buttonText, buttonClassName, ...access }: EditAccess & {
  song: ViewerSong; songs?: ViewerSong[]; songIndex?: number; buttonText?: string; buttonClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [retained, setRetained] = useState(false);
  const motionSource = useRef<HTMLButtonElement>(null);
  const entryTap = useRef<{ id: number; x: number; y: number; time: number } | null>(null);
  const lastTouchOpen = useRef(-Infinity);
  useLayoutEffect(() => { if (open) setRetained(true); }, [open]);
  const lyricsBack = useBackPanel(open, setOpen, !access.getEditor);
  if (!song.name) return null;
  const playlist = songs?.length ? songs : [song];
  const matchedIndex = playlist.indexOf(song);
  const fallbackIndex = playlist.findIndex(item => songKey(item) === songKey(song));
  const initialIndex = songIndex ?? (matchedIndex >= 0 ? matchedIndex : Math.max(fallbackIndex, 0));
  return <>
    <Button ref={motionSource} variant="source" size="source" type="button" className={`song-lyrics ${buttonText ? 'song-lyrics-labeled' : 'song-go'}${buttonClassName ? ' ' + buttonClassName : ''}`}
      aria-label={buttonText ? `${buttonText}: ${song.name}` : `Ver letra de ${song.name}`} title="Ver letra"
      onPointerDown={e => {
        if (e.pointerType === 'touch' && e.isPrimary) entryTap.current = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp };
      }}
      onPointerCancel={() => { entryTap.current = null; }}
      onPointerUp={e => {
        const tap = entryTap.current;
        entryTap.current = null;
        // A completed touch tap can follow a swipe dismissal before a browser emits clicks again.
        if (!tap || tap.id !== e.pointerId || e.pointerType !== 'touch' || e.timeStamp - tap.time > 500 ||
          Math.hypot(tap.x - e.clientX, tap.y - e.clientY) > 10) return;
        e.stopPropagation();
        lastTouchOpen.current = e.timeStamp;
        lyricsBack.show();
      }}
      onClick={e => {
        e.stopPropagation();
        if (e.detail === 0 || e.timeStamp - lastTouchOpen.current > 450) lyricsBack.show();
      }}><ScrollText className="icon" />{buttonText && <span>{buttonText}</span>}</Button>
    {(open || retained) && createPortal(<LyricsWindow {...access} song={song} songs={playlist} initialIndex={initialIndex} onClose={lyricsBack.hide} open={open} motionSource={motionSource} onMotionExited={() => setRetained(false)} />, document.body)}
  </>;
}

function LyricsWindow({ song: initialSong, songs, initialIndex, onClose, getEditor, open, motionSource, onMotionExited }: EditAccess & {
  song: ViewerSong; songs: ViewerSong[]; initialIndex: number; onClose: () => void;
  open: boolean; motionSource: RefObject<HTMLButtonElement | null>; onMotionExited: () => void;
}) {
  const online = useOnline();
  const desktop = useSyncExternalStore(subscribeToDesktop, desktopSnapshot, () => false);
  const [rehearsal, setRehearsal] = useState(false);
  const rehearsalAnchor = useRef<{ node: HTMLElement; offset: number } | null>(null);
  const expandedReading = desktop && rehearsal;
  // Catalog edits can change the sort order. Service songs keep their position in the list.
  const [selection, setSelection] = useState(() => {
    const index = songs[initialIndex] ? initialIndex : 0;
    return { index, id: songs[index]?.id };
  });
  const songIndex = useMemo(() => selection.id ? songs.findIndex(item => item.id === selection.id) : selection.index, [songs, selection]);
  const song = songs[songIndex] ?? initialSong;
  useEffect(()=>{if(!open)return;setActivitySong([song.name,song.source].filter(Boolean).join(' · '));return()=>setActivitySong('');},[open,song.name,song.source]);
  const editor = useMemo(() => getEditor?.(songIndex), [getEditor, songIndex]);
  const [edit, setEdit] = useState<{ song: Song; editor: SongEditor } | null>(null);
  const pencil = useRef<HTMLButtonElement>(null);
  const [initialSettings] = useState(() => readSongSettings(song));
  const [settingsBySong, setSettingsBySong] = useState<Record<string, SongViewerSettings>>(() => ({
    [songKey(song)]: initialSettings.settings,
  }));
  const [settingsError, setSettingsError] = useState(initialSettings.error);
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsClosing = useRef(false);
  const toolsBack = useBackPanel(toolsOpen, next => {
    toolsClosing.current = false;
    setToolsOpen(next);
  }, !getEditor);
  function hideTools() {
    // history.back() can commit on another frame. Repeated taps or Back key
    // repeats must not pop the viewer while the drawer is still closing.
    if (!toolsOpen || toolsClosing.current) return;
    toolsClosing.current = true;
    toolsBack.hide();
  }
  const toolsEdge = useRef<HTMLButtonElement>(null);
  const toolsClose = useRef<HTMLButtonElement>(null);
  const lastToolsOpen = useRef(false);
  const isToolsOpen = !desktop && open && toolsOpen;
  useLayoutEffect(() => {
    if (isToolsOpen) toolsClose.current?.focus({ preventScroll: true });
    else if (lastToolsOpen.current && open) toolsEdge.current?.focus({ preventScroll: true });
    lastToolsOpen.current = isToolsOpen;
  }, [isToolsOpen, open]);
  const toolsState = useRef({ open: isToolsOpen, close: hideTools });
  toolsState.current = { open: isToolsOpen, close: hideTools };
  useEffect(() => {
    if (desktop && toolsOpen) toolsState.current.close();
  }, [desktop, toolsOpen]);
  const [videoMode, setVideoMode] = useState<'normal' | 'expanded' | 'fullscreen'>('normal');
  const videoModeRef = useRef(videoMode);
  videoModeRef.current = videoMode;
  const fullscreenReturn = useRef<'normal' | 'expanded'>('normal');
  function closeVideoMode() {
    setVideoMode(videoModeRef.current === 'fullscreen' ? fullscreenReturn.current : 'normal');
  }
  const [drumStyle, setDrumStyle] = useState<'staff' | 'tab'>('staff');
  const [songsterrDrumTab, setSongsterrDrumTab] = useState('');
  const [songsterrDrumBpm, setSongsterrDrumBpm] = useState<number | null>(null);
  const [songsterrDrumLoading, setSongsterrDrumLoading] = useState(false);
  const [songsterrDrumError, setSongsterrDrumError] = useState('');
  const [youtubePlayback, setYoutubePlayback] = useState<YouTubePlaybackState>({ playing: false, currentTime: 0 });
  const [playing, setPlaying] = useState(false);
  const [followVideo, setFollowVideo] = useState(true);
  const clock = useRef<YouTubePlaybackState>({ playing: false, currentTime: 0 });
  const [position, setPosition] = useState<ReturnType<typeof karaokePosition>>(null);
  const readingScroll = useRef<Record<string, number>>({});
  const restoreReadingScroll = useRef<number | null>(null);
  const [degreeSettings, setDegreeSettings] = useState<Record<string, {selected: number[]; reading: boolean}>>({});
  const [selectedChord, setSelectedChord] = useState<string | null>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const motionOverlay = useRef<HTMLDivElement>(null);
  const songTitleRef = useRef<HTMLDivElement>(null);
  const songChangeLayer = useRef<HTMLDivElement>(null);
  const prepareSongChange = useSongChangeMotion({ root: ref, title: songTitleRef, score: textRef, layer: songChangeLayer, songIndex, enabled: open && !edit && !isToolsOpen });
  const motion = useLyricsMotion({ open, enabled: !edit, source: motionSource, overlay: motionOverlay, modal: ref, onClose, onExited: onMotionExited });
  const isOpen = useRef(open);
  isOpen.current = open;
  function finishEdit() {
    setEdit(null);
    requestAnimationFrame(() => pencil.current?.focus());
  }
  const close = useRef(onClose);
  close.current = () => {
    if (!edit) onClose();
    else if (!ref.current?.querySelector('form[aria-busy="true"]')) finishEdit();
  };
  useEffect(() => {
    if (edit && !editor) setEdit(null);
  }, [edit, editor]);
  const swipeStart = useRef<{ x: number; y: number; at: number } | null>(null);
  const songKeys = useRef<((direction: -1 | 1) => boolean) | null>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    // Capture phase: this window sits above the song sheet, so its keys must not reach the sheet's own dialog.
    function keydown(event: KeyboardEvent) {
      if (!isOpen.current) return;
      if (document.querySelector('[data-musician-instrument-menu]')) return;
      if (event.key === 'Escape') {
        if (ref.current?.querySelector('[data-chord-popover]')) return;
        event.preventDefault(); event.stopPropagation();
        if (document.fullscreenElement) { void document.exitFullscreen?.().catch(() => undefined); return; }
        if (videoModeRef.current !== 'normal') closeVideoMode();
        else if (toolsState.current.open) toolsState.current.close();
        else close.current();
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          toolsState.current.open || videoModeRef.current !== 'normal' || ref.current?.querySelector('[data-chord-popover]') ||
          (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role=slider], [role=combobox]'))) return;
        if (songKeys.current?.(event.key === 'ArrowLeft' ? -1 : 1)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key !== 'Tab') return;
      event.stopPropagation();
      const elements = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],iframe,input:not(:disabled),textarea:not(:disabled),select:not(:disabled)') ?? []).filter(e => !e.closest('[inert], [hidden]') && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden');
      const first = elements[0], last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    function appBack(event: Event) {
      if (!isOpen.current || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      if (document.fullscreenElement) { void document.exitFullscreen?.().catch(() => undefined); return; }
      if (videoModeRef.current !== 'normal') closeVideoMode();
      else if (toolsState.current.open) toolsState.current.close();
      else close.current();
    }
    document.addEventListener('keydown', keydown, true);
    window.addEventListener(APP_BACK_EVENT, appBack, true);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', keydown, true);
      window.removeEventListener(APP_BACK_EVENT, appBack, true);
      const source = motionSource.current;
      (source?.isConnected ? source : previous)?.focus({ preventScroll: true });
    };
  }, [motionSource]);

  const activeSettingsKey = songKey(song);
  const settings = settingsBySong[activeSettingsKey] ?? DEFAULT_SONG_SETTINGS;
  const { semitones, capo, fontSize, speed, instrument } = settings;
  const { chordLyrics, drumTab, drumPdf, songsterrTabUrl, drumBpm, drumVideoUrl } = splitSongDrumDetails(song.lyrics ?? '');
  const lyrics = chordLyrics.replace(/^\n+|\n+$/g, '');
  const isDrums = instrument === 'drums';
  const primaryLink = songLink(song), primaryVideo = youtubeId(song);
  const coverLink = normalizeDrumVideoUrl(drumVideoUrl ?? '');
  const coverVideo = coverLink ? youtubeId({ ...song, link: coverLink }) : null;
  const [showOriginal, setShowOriginal] = useState(false);
  const usingCover = Boolean(isDrums && coverVideo && !showOriginal);
  const link = usingCover ? coverLink : primaryLink;
  const video = usingCover ? coverVideo : primaryVideo;
  const videoFocused = isDrums && Boolean(video) && videoMode !== 'normal';
  useEffect(() => { setShowOriginal(false); setVideoMode('normal'); }, [songIndex, instrument]);
  useEffect(() => { if (!video) setVideoMode('normal'); }, [video]);

  const sheet = useMemo(() => karaokeSheet(lyrics), [lyrics]);
  const { lines } = sheet;
  const sections = useMemo(() => lines.flatMap((line, index) => {
    const label = !line.chords.length && sectionName(line.text);
    return label ? [{ index, label }] : [];
  }), [lines]);
  const hasChords = lines.some(line => line.chords.length > 0);
  const canFollow = Boolean(online && video && !isDrums && (sheet.phrases.length || sheet.authored.length));
  const degreePreference = degreeSettings[activeSettingsKey] ?? { selected: allDegreeNumbers, reading: false };
  const key = useMemo(() => originalKey(sheet.clean, song.note), [sheet.clean, song.note]);
  const harmonicReading = !isDrums && Boolean(key) && degreePreference.reading;
  const karaoke = playing && canFollow && followVideo && !harmonicReading;
  const visibleDrumTab = drumTab.trim() ? drumTab : songsterrDrumTab;
  const drumView = isDrums ? buildDrumLyricsView(lyrics, visibleDrumTab) : null;
  const drumPdfLinks = usePrivateDrumPdf(drumPdf, isDrums);
  const waitingForSongsterrDrum = isDrums && !drumTab.trim() && Boolean(songsterrTabUrl) && !songsterrDrumError && (!songsterrDrumTab || songsterrDrumLoading);
  const hasReadingContent = isDrums ? Boolean(drumView?.blocks.length || drumPdfLinks || songsterrTabUrl) : Boolean(lyrics);
  const preferFlats = key?.includes('b') ?? lyrics.includes('b');
  const guitarInstrument = instrument === 'guitar' || instrument === 'electric';
  const activeCapo = guitarInstrument ? capo : 0;
  const chordShift = capoTransposition(semitones, activeCapo);
  const currentKey = key ? transposeChord(key, semitones, preferFlats) : '';
  const playingKey = key ? transposeChord(key, chordShift, preferFlats) : '';
  const canShowDegrees = !isDrums && Boolean(currentKey);
  function toggleDegree(number: number) {
    const selected = degreePreference.selected.includes(number) ? degreePreference.selected.filter(n => n !== number) : [...degreePreference.selected, number].sort((a,b) => a-b);
    setDegreeSettings(previous => ({ ...previous, [activeSettingsKey]: { ...degreePreference, selected } }));
  }
  function toggleHarmonicReading() {
    setPlaying(false);
    setSelectedChord(null);
    setDegreeSettings(previous => ({ ...previous, [activeSettingsKey]: { ...degreePreference, reading: !degreePreference.reading } }));
    if (harmonicReading) restoreReadingScroll.current = readingScroll.current[activeSettingsKey] ?? 0;
    else { readingScroll.current[activeSettingsKey] = textRef.current?.scrollTop ?? 0; restoreReadingScroll.current = 0; }
    if (!desktop && toolsOpen) hideTools();
  }
  useLayoutEffect(() => {
    if (restoreReadingScroll.current !== null && textRef.current) {
      textRef.current.scrollTop = restoreReadingScroll.current;
      restoreReadingScroll.current = null;
    }
  }, [harmonicReading]);
  const degreeTools = canShowDegrees && <HarmonicDegrees key={activeSettingsKey} soundingKey={currentKey} playingKey={playingKey} capo={activeCapo}
    selected={degreePreference.selected} onSelect={toggleDegree} inReading={harmonicReading} onToggleReading={toggleHarmonicReading} />;
  const chordNotation = canShowDegrees && hasChords && <div className="harmonic-notation-control">
    <span>Cifrado</span>
    <div role="group" aria-label="Cifrado sobre la letra" className="harmonic-notation-options">
      <button type="button" aria-pressed={!settings.romanChords} onClick={() => { setSelectedChord(null); saveSettings({ romanChords: false }); }}>Acordes</button>
      <button type="button" aria-pressed={Boolean(settings.romanChords)} onClick={() => { setSelectedChord(null); saveSettings({ romanChords: true }); }}>Romanos</button>
    </div>
  </div>;
  const speedLabel = speed <= 24 ? 'Suave' : speed <= 40 ? 'Media' : 'Rápida';

  useEffect(() => { setSelectedChord(null); }, [semitones, capo, instrument]);
  useEffect(() => {
    setSongsterrDrumTab('');
    setSongsterrDrumBpm(null);
    setSongsterrDrumError('');
    if (!isDrums || !songsterrTabUrl || drumTab.trim()) {
      setSongsterrDrumLoading(false);
      return;
    }

    const controller = new AbortController();
    setSongsterrDrumLoading(true);
    void fetchSongsterrTabScore(songsterrTabUrl, controller.signal)
      .then(score => {
        const drumScore = scoreToAsciiDrumTab(score);
        setSongsterrDrumTab(drumScore.tab);
        setSongsterrDrumBpm(drumScore.bpm);
      })
      .catch(cause => {
        if (!controller.signal.aborted) {
          setSongsterrDrumError(cause instanceof Error ? cause.message : 'No se pudo cargar la partitura de batería.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setSongsterrDrumLoading(false);
      });
    return () => controller.abort();
  }, [drumTab, isDrums, songsterrTabUrl]);
  useEffect(() => {
    setPlaying(false);
    setSelectedChord(null);
    clock.current = { playing: false, currentTime: 0 };
    setYoutubePlayback(clock.current);
    if (textRef.current) textRef.current.scrollTop = 0;
  }, [songIndex, video, online, usingCover]);

  useEffect(() => {
    if (!karaoke) setPosition(null);
  }, [karaoke]);

  useEffect(() => {
    const area = textRef.current;
    const row = area?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!karaoke || !area || !row) return;
    const top = row.getBoundingClientRect().top - area.getBoundingClientRect().top + area.scrollTop;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    area.scrollTo?.({ top: Math.max(0, top - (area.clientHeight - row.offsetHeight) * 0.38), behavior: reduced ? 'instant' : 'smooth' });
    const sheetElement = row.closest('.chord-sheet');
    if (sheetElement) sheetElement.scrollLeft = 0;
  }, [karaoke, position?.line, fontSize, toolsOpen, expandedReading]);

  useEffect(() => {
    const word = textRef.current?.querySelector('mark');
    const sheetElement = word?.closest('.chord-sheet');
    if (!word || !sheetElement) return;
    const bounds = sheetElement.getBoundingClientRect(), target = word.getBoundingClientRect();
    if (target.right > bounds.right || target.left < bounds.left) {
      sheetElement.scrollLeft += target.left - bounds.left - bounds.width * 0.25;
    }
  }, [position]);

  function saveSettings(patch: Partial<SongViewerSettings>) {
    const updated = { ...settings, ...patch };
    setSettingsBySong(current => ({ ...current, [activeSettingsKey]: updated }));
    try {
      window.localStorage.setItem(songSettingsStorageKey(song), JSON.stringify(updated));
      setSettingsError('');
    } catch {
      setSettingsError('No se pudieron guardar los ajustes de esta canción en este dispositivo.');
    }
  }

  function selectSong(index: number) {
    const nextSong = songs[index];
    if (!nextSong || index < 0 || index >= songs.length || index === songIndex) return;
    prepareSongChange(index, index - songIndex);
    setPlaying(false);
    setSelectedChord(null);
    const nextKey = songKey(nextSong);
    if (settingsBySong[nextKey]) {
      setSettingsError('');
    } else {
      const saved = readSongSettings(nextSong);
      setSettingsBySong(current => ({ ...current, [nextKey]: saved.settings }));
      setSettingsError(saved.error);
    }
    setSelection({ index, id: nextSong.id });
  }

  songKeys.current = direction => {
    const index = songIndex + direction;
    if (edit || !songs[index]) return false;
    selectSong(index);
    return true;
  };

  function onLyricsTouchStart(event: ReactTouchEvent<HTMLDivElement>) {
    if (!karaoke) setPlaying(false);
    const touch = event.touches[0];
    if (event.touches.length !== 1 || !touch) {
      swipeStart.current = null;
      return;
    }
    if (event.target instanceof Element && event.target.closest('a, button, input, select, textarea, iframe, .chord-sheet, [data-chord-popover]')) {
      swipeStart.current = null;
      return;
    }
    swipeStart.current = { x: touch.clientX, y: touch.clientY, at: Date.now() };
  }

  function onLyricsTouchEnd(event: ReactTouchEvent<HTMLDivElement>) {
    const start = swipeStart.current;
    swipeStart.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch || Date.now() - start.at > 800) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    event.preventDefault();
    selectSong(songIndex + (dx < 0 ? 1 : -1));
  }

  function toggleRehearsal() {
    const area = textRef.current;
    if (area && area.scrollTop > 0) {
      const top = area.getBoundingClientRect().top;
      const node = Array.from(area.querySelectorAll<HTMLElement>('[data-reading-line], .drum-sheet > *'))
        .find(line => line.getBoundingClientRect().bottom > top + 1);
      if (node) rehearsalAnchor.current = { node, offset: node.getBoundingClientRect().top - top };
    }
    setSelectedChord(null);
    setRehearsal(value => !value);
  }
  useLayoutEffect(() => {
    const anchor = rehearsalAnchor.current;
    rehearsalAnchor.current = null;
    const area = textRef.current;
    if (anchor && area?.contains(anchor.node)) {
      area.scrollTop += anchor.node.getBoundingClientRect().top - area.getBoundingClientRect().top - anchor.offset;
    }
  }, [expandedReading]);

  function scrollArea() { return textRef.current; }
  function toggleScroll() {
    const area = scrollArea();
    if (!playing && area && area.scrollTop >= area.scrollHeight - area.clientHeight - 1) area.scrollTop = 0;
    if (!desktop && !playing) hideTools();
    setPlaying(p => !p);
  }
  function toStart() { setPlaying(false); const area = scrollArea(); if (area) area.scrollTop = 0; }

  useEffect(() => {
    if (!playing || karaoke || harmonicReading) return;
    let frame = 0, previous = 0, position = scrollArea()?.scrollTop ?? 0;
    function tick(time: number) {
      const area = scrollArea();
      if (!area) { setPlaying(false); return; }
      const maximum = area.scrollHeight - area.clientHeight;
      position = scrollPosition(position, maximum, speed, previous ? (time - previous) / 1000 : 0);
      previous = time; area.scrollTop = position;
      if (position >= maximum) { setPlaying(false); return; }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, karaoke, harmonicReading]);

  if (edit && editor) {
    return <div className="overlay lyrics-overlay" onClick={event => event.stopPropagation()}>
      <div ref={ref} className="lyrics-modal lyrics-editor" role="dialog" aria-modal="true" aria-label={`Editar ${edit.song.name}`}>
        {edit.editor.lyricsOnly?<LyricsOnlyForm song={edit.song} onCancel={finishEdit} onSave={async lyrics=>{
          await edit.editor.save({...edit.song,link:edit.song.link??'',lyrics});finishEdit();
        }}/>:<SongForm song={edit.song} scope={edit.editor.scope} saveLabel={edit.editor.saveLabel} categoryFallbackLabel={edit.editor.categoryFallbackLabel} onCancel={finishEdit}
          onSave={async input => {
            await edit.editor.save(input);
            finishEdit();
          }}
        />}
      </div>
    </div>;
  }

  const previousSong = songs.length > 1 && <Button variant="source" size="source" type="button" className="lyrics-nav-button" aria-label="Canción anterior" title="Canción anterior" disabled={songIndex === 0} onClick={() => selectSong(songIndex - 1)}><ChevronLeft className="icon" /></Button>;
  const nextSong = songs.length > 1 && <Button variant="source" size="source" type="button" className="lyrics-nav-button" aria-label="Siguiente canción" title="Siguiente canción" disabled={songIndex === songs.length - 1} onClick={() => selectSong(songIndex + 1)}><ChevronRight className="icon" /></Button>;
  const controls = <>
      <section className="musician-toolbar" aria-label="Ajustes de interpretación">
        {desktop && <h3 className="lyrics-tool-title">Interpretación</h3>}
        <div className="musician-controls">
          <div className="musician-control-group musician-instrument-control">
            <label className="musician-control-label" htmlFor="musician-instrument"><Music2 className="icon" />Instrumento</label>
            <Select value={instrument} onValueChange={value => { if (isInstrument(value)) saveSettings({ instrument: value }); }}>
              <SelectTrigger id="musician-instrument" aria-label="Instrumento" className="musician-instrument-select"><SelectValue /></SelectTrigger>
              <SelectContent data-musician-instrument-menu className="musician-instrument-menu">{instruments.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {!isDrums && (hasChords || canShowDegrees) && <>
            <div className="musician-control-group musician-key-control">
              <span className="musician-control-label"><Music2 className="icon" />Tonalidad</span>
              <div className="musician-control-row">
                <Button variant="source" size="source" type="button" className="transpose-step" aria-label="Bajar medio tono" title="Bajar medio tono" onClick={() => saveSettings({ semitones: semitones - 1 })}><Minus /></Button>
                <select className="musician-key-select" aria-label="Elegir tonalidad" value={semitones % 12 < 0 ? semitones % 12 + 12 : semitones % 12} onChange={e => saveSettings({ semitones: Number(e.target.value) })}>
                  {musicianKeys.map((_, n) => <option value={n} key={n}>{key ? transposeChord(key, n, preferFlats) : '—'}</option>)}
                </select>
                <Button variant="source" size="source" type="button" className="transpose-step" aria-label="Subir medio tono" title="Subir medio tono" onClick={() => saveSettings({ semitones: semitones + 1 })}><Plus /></Button>
                <Button variant="source" size="source" type="button" className="musician-icon musician-reset" aria-label="Tono original" title="Volver al tono original" disabled={semitones === 0} onClick={() => saveSettings({ semitones: 0 })}><RotateCcw /></Button>
              </div>
            </div>

            {guitarInstrument && <div className="musician-control-group musician-capo-control">
              <label className="musician-control-label" htmlFor="musician-capo"><Guitar className="icon" />Capo</label>
              <div className="musician-control-row">
                <select id="musician-capo" className="musician-capo-select" aria-label="Posición del capo" value={capo} onChange={e => saveSettings({ capo: Number(e.target.value) })}>
                  {capoFrets.map(fret => <option value={fret} key={fret}>{capoLabel(fret)}</option>)}
                </select>
              </div>
            </div>}
          </>}

          <div className="musician-control-group musician-font-control">
            <span className="musician-control-label"><Type className="icon" />Texto</span>
            <div className="musician-control-row">
              <Button variant="source" size="source" type="button" className="musician-icon" aria-label="Reducir letra" title="Reducir letra" disabled={fontSize === 1} onClick={() => saveSettings({ fontSize: Math.max(1, fontSize - 1) })}><Minus /></Button>
              <output className="musician-value" aria-label="Tamaño de texto">{12 + fontSize * 2}</output>
              <Button variant="source" size="source" type="button" className="musician-icon" aria-label="Aumentar letra" title="Aumentar letra" disabled={fontSize === 5} onClick={() => saveSettings({ fontSize: Math.min(5, fontSize + 1) })}><Plus /></Button>
            </div>
          </div>
        </div>

        {!isDrums && (hasChords || canShowDegrees) && <output className="musician-tone" aria-live="polite">
          <span>Tono original <strong>{key ?? '—'}</strong></span>
          <span><Volume2 className="icon" />Suena en <strong>{currentKey || '—'}</strong></span>
          <span className={activeCapo ? 'has-capo' : ''}><Music2 className="icon" />{activeCapo ? `Capo ${activeCapo} · ` : ''}Acordes en <strong>{playingKey || '—'}</strong></span>
        </output>}
        {chordNotation}
        {degreeTools}
      </section>
      {hasReadingContent && !harmonicReading && <section className="musician-scrollbar" aria-label="Seguimiento de lectura">
        {desktop && <h3 className="lyrics-tool-title">Seguimiento</h3>}
        <Button variant="source" size="source" type="button" className={`musician-scroll-toggle ${playing ? 'is-playing' : ''}`} aria-label={playing ? 'Pausar desplazamiento' : 'Iniciar desplazamiento'} aria-pressed={playing} onClick={toggleScroll}>
          {playing ? <Pause /> : <Play />}<span>{playing ? 'Pausar' : 'Auto-scroll'}</span>
        </Button>
        {canFollow && <label className="karaoke-choice">
          <input type="checkbox" checked={followVideo} onChange={event => { setPlaying(false); setFollowVideo(event.target.checked); }} />
          <span>Karaoke con YouTube{followVideo && !sheet.authored.length && <small>Buscar tiempos por título y artista en LRCLIB</small>}</span>
        </label>}
        {(!canFollow || !followVideo) && <label className="musician-speed">
          <span>Velocidad <output>{speedLabel}</output></span>
          <input aria-label="Velocidad de desplazamiento" type="range" min="12" max="60" step="2" value={speed} onChange={e => saveSettings({ speed: Number(e.target.value) })} />
        </label>}
        <Button variant="source" size="source" type="button" className="musician-start" aria-label="Volver al inicio" title="Volver al inicio" onClick={toStart}><ArrowUp /><span>Inicio</span></Button>
      </section>}
  </>;
  const mobileControls = <>
    <LyricsToolCard label="Interpretación">
      {!isDrums && (hasChords || canShowDegrees) && <div className="lyrics-tool-row">
        <span>Tonalidad</span>
        <LyricsToolStep label="tono" decrement={() => saveSettings({ semitones: semitones - 1 })} increment={() => saveSettings({ semitones: semitones + 1 })}>
          <LyricsToolOptions label="Elegir tonalidad" current={(semitones % 12 + 12) % 12}
            options={musicianKeys.map((_, value) => ({ value, label: key ? transposeChord(key, value, preferFlats) : musicianKeys[value]! }))}
            onChange={value => saveSettings({ semitones: value })} />
        </LyricsToolStep>
      </div>}
      <fieldset className="lyrics-tool-choice">
        <legend>Instrumento</legend>
        <div className="lyrics-tool-segments">
          {instruments.map(item => <label key={item.value}>
            <input type="radio" name="lyrics-mobile-instrument" checked={instrument === item.value || instrument === 'electric' && item.value === 'guitar'}
              onChange={() => saveSettings({ instrument: item.value })} />
            <span>{item.label}</span>
          </label>)}
        </div>
      </fieldset>
      {!isDrums && (hasChords || canShowDegrees) && <>
        {guitarInstrument && <div className="lyrics-tool-row">
          <span>Capo</span>
          <LyricsToolStep label="capo" min={capo === 0} max={capo === capoFrets.at(-1)}
            decrement={() => saveSettings({ capo: capo - 1 })} increment={() => saveSettings({ capo: capo + 1 })}>
            <LyricsToolOptions label="Posición del capo" current={capo}
              options={capoFrets.map(value => ({ value, label: capoLabel(value) }))}
              onChange={value => saveSettings({ capo: value })} />
          </LyricsToolStep>
        </div>}
        <output className="lyrics-tool-tone" aria-live="polite">
          <span>Original <strong>{key ?? '—'}</strong></span><span>Suena en <strong>{currentKey || '—'}</strong></span>
          <span>Acordes en <strong>{playingKey || '—'}</strong></span>
        </output>
        <Button variant="source" size="source" type="button" className="lyrics-tool-quiet" aria-label="Tono original" disabled={semitones === 0}
          onClick={() => saveSettings({ semitones: 0 })}><RotateCcw />Restaurar tono</Button>
        {chordNotation}
        {degreeTools}
      </>}
    </LyricsToolCard>
    <LyricsToolCard label="Lectura" reading>
      <div className="lyrics-tool-row">
        <span>Tamaño de letra</span>
        <LyricsToolStep label="letra" value={12 + fontSize * 2} min={fontSize === 1} max={fontSize === 5}
          decrement={() => saveSettings({ fontSize: fontSize - 1 })} increment={() => saveSettings({ fontSize: fontSize + 1 })} />
      </div>
      {hasReadingContent && !harmonicReading && <>
        {canFollow && <label className="lyrics-tool-karaoke">
          <span>Karaoke con YouTube{followVideo && !sheet.authored.length && <small>Buscar tiempos por título y artista en LRCLIB</small>}</span>
          <input type="checkbox" checked={followVideo} onChange={event => { setPlaying(false); setFollowVideo(event.target.checked); }} />
        </label>}
        {(!canFollow || !followVideo) && <div className="lyrics-tool-speed">
          <label htmlFor="lyrics-mobile-speed">Velocidad <output>{speedLabel}</output></label>
          <div className="lyrics-tool-presets" role="group" aria-label="Ajustes rápidos de velocidad">
            {([['Suave', 24], ['Media', 36], ['Rápida', 54]] as const).map(([label, value]) =>
              <button type="button" key={value} aria-pressed={speedLabel === label} onClick={() => saveSettings({ speed: value })}>{label}</button>)}
          </div>
          <input id="lyrics-mobile-speed" aria-label="Velocidad de desplazamiento" type="range" min="12" max="60" step="2"
            value={speed} onChange={event => saveSettings({ speed: Number(event.target.value) })} />
        </div>}
        <LyricsReadingActions playing={playing} toggle={toggleScroll} toStart={() => { toStart(); hideTools(); }} />
      </>}
    </LyricsToolCard>
  </>;
  const karaokeBar = karaoke && video && <KaraokeBar key={video} sheet={sheet} clock={clock} video={video} name={song.name} artist={song.source}
        onPosition={setPosition} onPause={() => setPlaying(false)} />;
  const media = (link || (isDrums && coverLink)) && <div className="lyrics-media" hidden={expandedReading && !videoFocused}>
          {!online
            ? <p className="lyrics-novideo" role="status">{video ? 'El video de YouTube necesita internet.' : 'El enlace necesita internet.'}</p>
            : video
            ? <SongVideoPanel video={video} name={song.name}
                label={isDrums ? (usingCover ? 'Cover de batería' : 'Video principal') : 'YouTube'}
                expanded={isDrums ? videoFocused : undefined}
                onExpand={isDrums ? () => { setPlaying(false); setVideoMode(videoFocused ? 'normal' : 'expanded'); } : undefined}
                onFullscreenFallback={isDrums ? () => {
                  if (videoMode === 'fullscreen') closeVideoMode();
                  else { fullscreenReturn.current = videoMode === 'expanded' ? 'expanded' : 'normal'; setVideoMode('fullscreen'); setPlaying(false); }
                } : undefined}
                fallbackFullscreen={videoMode === 'fullscreen'}
                onPlaybackChange={state => {
                  clock.current = state;
                  if (isDrums && !usingCover) setYoutubePlayback(state);
                }} />
            : <p className="lyrics-novideo">El enlace de esta canción no es de YouTube, así que no se puede reproducir aquí.</p>}
          <div className="lyrics-meta">
            {isDrums && coverVideo && primaryLink && <div className="drum-video-switch" role="group" aria-label="Elegir video para batería">
              <button type="button" aria-pressed={usingCover} onClick={() => setShowOriginal(false)}>Cover</button>
              <button type="button" aria-pressed={!usingCover} onClick={() => setShowOriginal(true)}>Original</button>
            </div>}
            {song.lead && <span className="lyrics-chip"><strong>Voces</strong>{song.lead}</span>}
            {song.note && <span className="lyrics-chip"><strong>Nota</strong>{song.note}</span>}
            {online && link && <a className="lyrics-open" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink className="icon" />{video ? 'Abrir en YouTube' : 'Abrir enlace'}</a>}
          </div>
        </div>;

  return <div ref={motionOverlay} className="overlay lyrics-overlay" data-lyrics-motion="" data-lyrics-closing={!open || undefined} aria-hidden={!open || undefined}
    onClick={e => { e.stopPropagation(); if (open && e.target === e.currentTarget) onClose(); }}>
    <div ref={motion.shade} className="lyrics-motion-shade" aria-hidden="true" />
    <div ref={motion.shell} className="lyrics-motion-shell" aria-hidden="true" hidden />
    <ScrollText ref={motion.icon} className="lyrics-motion-icon" aria-hidden="true" />
    <div ref={ref} className={`lyrics-modal musician-viewer ${link ? '' : 'no-video'}${desktop ? ' lyrics-desktop' : ' lyrics-mobile'}${expandedReading ? ' lyrics-rehearsal' : ''}${harmonicReading ? ' lyrics-harmonic-view' : ''}${videoFocused ? ' lyrics-video-focus' : ''}${videoFocused && videoMode === 'fullscreen' ? ' lyrics-video-screen' : ''}`} role="dialog" aria-modal="true" aria-labelledby="lyrics-title" inert={!open} data-mobile-tools-open={isToolsOpen || undefined}>
      <header className="lyrics-head" {...motion.headerPointer} inert={isToolsOpen}>
        <div className="lyrics-heading">
          <span className="lyrics-eyebrow"><Music2 className="icon" />{isDrums ? 'Letra y tablatura' : harmonicReading ? 'Grados armónicos' : 'Letra y acordes'}</span>
          <div className="lyrics-title-row">
            {!desktop && previousSong}
            <div ref={songTitleRef} className="lyrics-title-copy">
              <div>
                <h2 id="lyrics-title">{song.name}</h2>
                {song.source && <p className="lyrics-artist">{song.source}</p>}
              </div>
            </div>
            {!desktop && nextSong}
          </div>
        </div>
        <div className="lyrics-head-actions">
          {desktop && songs.length > 1 && <div className="lyrics-playlist-nav" aria-label="Navegación de canciones">
            {previousSong}<span>{songIndex + 1} / {songs.length}</span>{nextSong}
          </div>}
          {desktop && <Button variant="source" size="source" type="button" className="lyrics-rehearsal-toggle" aria-pressed={expandedReading} onClick={toggleRehearsal}>
            {expandedReading ? <Minimize2 className="icon" /> : <Maximize2 className="icon" />}
            <span>{expandedReading ? 'Salir de ensayo' : 'Modo ensayo'}</span>
          </Button>}
          {editor && <Button ref={pencil} variant="source" size="source" type="button" className="lyrics-close lyrics-edit" aria-label={`Editar canción ${song.name}`} title="Editar canción" onClick={() => {
            setPlaying(false);
            clock.current = { playing: false, currentTime: 0 };
            setYoutubePlayback(clock.current);
            setEdit({ song, editor });
          }}><Pencil className="icon" /></Button>}
          <Button variant="source" size="source" type="button" className="lyrics-close" aria-label="Cerrar letra" onClick={onClose}><X className="icon" /></Button>
        </div>
      </header>
      {settingsError && <p className="lyrics-settings-feedback" role="status">{settingsError}</p>}

      {!desktop && (link || karaokeBar) && <div className="lyrics-mobile-media-dock" inert={isToolsOpen}>
        {media}
        {karaokeBar}
      </div>}

      <div className="lyrics-body" ref={bodyRef} inert={isToolsOpen} onWheel={event => { if (!desktop || textRef.current?.contains(event.target as Node)) setPlaying(false); }} onTouchStart={onLyricsTouchStart} onTouchEnd={onLyricsTouchEnd} onTouchCancel={() => { swipeStart.current = null; }}>
        {!desktop && <LyricsToolsEdge open={isToolsOpen} onOpen={() => { setSelectedChord(null); toolsBack.show(); }} buttonRef={toolsEdge} />}
        <div className="lyrics-text-wrap" ref={textRef} data-font-size={fontSize} onScroll={() => setSelectedChord(null)}>
          <div>
          {desktop && <div className="lyrics-reading-head">
            <h3>{isDrums ? 'Letra y tablatura' : harmonicReading ? 'Grados armónicos' : 'Letra y acordes'}</h3>
            {!isDrums && !harmonicReading && sections.length > 0 && <nav aria-label="Secciones de la canción">
              {sections.map(({ index, label }) => <button type="button" key={index} onClick={() => {
                setPlaying(false);
                setSelectedChord(null);
                const area = textRef.current;
                const section = area?.querySelector<HTMLElement>(`[data-reading-line="${index}"]`);
                if (area && section) area.scrollTop += section.getBoundingClientRect().top - area.getBoundingClientRect().top - 12;
              }}>{label}</button>)}
            </nav>}
          </div>}
          {harmonicReading ? <HarmonicReading soundingKey={currentKey} playingKey={playingKey} capo={activeCapo} selected={degreePreference.selected} onClose={toggleHarmonicReading} /> : isDrums ? (
            (drumView && drumView.blocks.length > 0) || drumPdfLinks || songsterrTabUrl ? (
              <div className="drum-sheet">
                {drumPdfLinks && (
                  <DrumSheetPagesViewer
                    links={drumPdfLinks}
                    songName={song.name}
                    youtubePlayback={online && video && !usingCover ? youtubePlayback : undefined}
                  />
                )}
                {waitingForSongsterrDrum && <p className="song-tab-viewer-status" role="status">Cargando la partitura de batería…</p>}
                {songsterrDrumError && <p className="song-tab-viewer-status form-error" role="alert">{songsterrDrumError}</p>}
                {drumView?.hasDrumTab ? (
                  <div className="drum-view-bar">
                    <div className="drum-view-switch" role="group" aria-label="Formato de batería">
                      <button type="button" className={drumStyle === 'staff' ? 'is-active' : ''} aria-pressed={drumStyle === 'staff'} onClick={() => setDrumStyle('staff')}>Partitura</button>
                      <button type="button" className={drumStyle === 'tab' ? 'is-active' : ''} aria-pressed={drumStyle === 'tab'} onClick={() => setDrumStyle('tab')}>Tablatura</button>
                    </div>
                  </div>
                ) : !drumPdfLinks && !songsterrTabUrl && !waitingForSongsterrDrum && !songsterrDrumError ? (
                  <p className="drum-tab-empty-note">Aún no se cargó partitura ni tablatura de batería para esta canción; se muestra la letra sin acordes.</p>
                ) : null}
                {drumView?.blocks.map((block, index) => {
                  if (block.kind === 'heading') return <h3 className="drum-section-heading" key={index}>{block.text}</h3>;
                  if (block.kind === 'cued-lyric') {
                    return (
                      <div className="drum-cued-line" key={index}>
                        {block.segments.map((segment, segIdx) => (
                          <span className="drum-cue-segment" key={segIdx}>
                            <span className="drum-cue-label">
                              {segment.cue ? <span className="drum-cue-badge">{segment.cue}</span> : '\u00a0'}
                            </span>
                            <span className="drum-cue-lyric">{segment.text || '\u00a0'}</span>
                          </span>
                        ))}
                      </div>
                    );
                  }
                  if (block.kind === 'lyric') return <p className="drum-lyric-line" key={index}>{block.text}</p>;
                  if (block.kind === 'tab') {
                    const measures = drumStyle === 'staff' ? parseDrumTabToMeasures(block.lines) : null;
                    if (measures) {
                      const playhead = !usingCover && (youtubePlayback.playing || youtubePlayback.currentTime > 0)
                        ? computeDrumNotationPlayheadAtTime(measures, drumBpm ?? songsterrDrumBpm ?? 120, youtubePlayback.currentTime)
                        : null;
                      return <DrumStaffNotation key={index} measures={measures} playhead={playhead} />;
                    }
                    return <pre className="drum-tab-block" key={index}>{block.lines.join('\n')}</pre>;
                  }
                  return <div className="drum-section-spacer" key={index} aria-hidden="true" />;
                })}
              </div>
            ) : (
              <div className="lyrics-empty"><span className="lyrics-empty-icon"><ScrollText className="icon" /></span><strong>Aún no se agregó letra ni tablatura de esta canción</strong><span>Cuando un administrador la cargue, va a aparecer aquí.</span></div>
            )
          ) : lyrics
            ? hasChords || karaoke || sheet.authored.length || (desktop && sections.length > 0) ? <div className={hasChords ? 'chord-sheet' : 'lyrics-text'}>{lines.map((line, i) =>
              <SongLine key={i} index={i} line={line} readingSection={desktop && !line.chords.length && Boolean(sectionName(line.text))} position={karaoke && position?.line === i ? position : null}
                romanKey={settings.romanChords ? playingKey : undefined} chordShift={chordShift} semitones={semitones} preferFlats={preferFlats} instrument={instrument}
                boundary={textRef.current} selectedChord={selectedChord} setSelectedChord={setSelectedChord} />
            )}</div> : <p className="lyrics-text">{lyrics}</p>
            : <div className="lyrics-empty"><span className="lyrics-empty-icon"><ScrollText className="icon" /></span><strong>Aún no se agregó la letra de esta canción</strong><span>Cuando un administrador la cargue, va a aparecer aquí.</span></div>}
          </div>
        </div>
        {desktop && <aside className="lyrics-desktop-side" aria-label="Video y herramientas">
          {media}
          {controls}
          {karaokeBar}
        </aside>}
      </div>
      <div ref={songChangeLayer} className="song-change-overlays" aria-hidden="true" inert />
      {!desktop && <LyricsToolsPanel open={isToolsOpen} close={hideTools} closeRef={toolsClose}>
        {mobileControls}
      </LyricsToolsPanel>}
    </div>
  </div>;
}
