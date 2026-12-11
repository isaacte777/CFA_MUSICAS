import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockPdfLoadingTaskDestroy } = vi.hoisted(() => ({
  mockPdfLoadingTaskDestroy: vi.fn(async () => {}),
}));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(() => ({
    destroy: mockPdfLoadingTaskDestroy,
    promise: Promise.resolve({
      numPages: 3,
      getPage: async (pageNumber: number) => ({
        getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
        getTextContent: async () => ({
          items:
            pageNumber === 1
              ? [
                  { str: '= 146', transform: [1, 0, 0, 1, 70, 740], width: 30, height: 10 },
                  { str: '1', transform: [1, 0, 0, 1, 40, 700], width: 6, height: 8 },
                  { str: '1', transform: [1, 0, 0, 1, 52, 680], width: 10, height: 18 },
                  { str: '8', transform: [1, 0, 0, 1, 52, 660], width: 10, height: 18 },
                  { str: '2', transform: [1, 0, 0, 1, 140, 700], width: 6, height: 8 },
                  { str: '4', transform: [1, 0, 0, 1, 160, 680], width: 10, height: 18 },
                  { str: '4', transform: [1, 0, 0, 1, 160, 660], width: 10, height: 18 },
                  { str: '3', transform: [1, 0, 0, 1, 300, 700], width: 6, height: 8 },
                ]
              : [],
        }),
        render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
      }),
    }),
  })),
}));

vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({
  default: '/assets/pdf.worker.min.mjs',
}));

import { SongLyricsButton } from '@/components/SongLyrics';
import { DrumTabEditor } from '@/components/DrumTabEditor';
import {
  buildDrumLyricsView,
  combineSongLyricsAndDrumTab,
  splitSongDrumDetails,
  splitSongLyricsAndDrumTab,
} from '@/lib/drum-tablature';
import { resolveDrumPdfLinks } from '@/lib/drum-pdf';
import { DEMO_SONGSTERR } from '@/lib/tab/demo';
import { computeDrumNotationPlayheadAtTime, computePlayheadAtTime, extractSheetMeasuresFromPages } from '@/lib/drum-playhead';
import { BASIC_DRUM_PRESETS, parseDrumTabToMeasures } from '@/lib/drum-notation';
import { DrumStaffNotation } from '@/components/DrumStaffNotation';
import {
  buildDrumTabPrompt,
  cleanSuggestedDrumTab,
  DRUM_TAB_ASSISTANT_URL,
  suggestDrumTab,
} from '@/lib/drum-tablature-ai';
import {
  normalizeTranscriberUrl,
  transcribeAudioToDrumTab,
} from '@/lib/drum-transcriber-client';

beforeEach(() => {
  localStorage.clear();
  mockPdfLoadingTaskDestroy.mockClear();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('Drum tablature helpers', () => {
  it('round-trips chord lyrics and drum tab through the stored lyrics field', () => {
    const chordLyrics = 'Tono: E\nVERSO\nE     A\nEres fiel';
    const drumTab = 'VERSO\nHH |x-x-x-x-|\nSD |----o---|\nBD |o---o---|';
    const combined = combineSongLyricsAndDrumTab(chordLyrics, drumTab);
    expect(splitSongLyricsAndDrumTab(combined)).toEqual({ chordLyrics, drumTab });
  });

  it('leaves chord lyrics untouched when drum tab is empty', () => {
    const chordLyrics = 'Tono: G\nG  D\nCantamos hoy';
    expect(combineSongLyricsAndDrumTab(chordLyrics, '   \n  ')).toBe(chordLyrics);
    expect(splitSongLyricsAndDrumTab(chordLyrics)).toEqual({ chordLyrics, drumTab: '' });
  });

  it('matches drum tab sections with lyrics and strips chord lines', () => {
    const chordLyrics = [
      'Tono: E',
      'INTRO E F#m',
      'VERSO 1',
      'E       F#m',
      'Eres fiel Señor',
      'CORO',
      'A       E',
      'Cantamos hoy',
    ].join('\n');
    const drumTab = [
      'VERSO 1',
      'HH |x-x-x-x-|',
      'SD |----o---|',
      'BD |o---o---|',
      '',
      'CORO',
      'CC |X-------|',
      'RC |--x-x-x-|',
    ].join('\n');

    const view = buildDrumLyricsView(chordLyrics, drumTab);
    expect(view.hasDrumTab).toBe(true);
    expect(view.hasLyrics).toBe(true);
    expect(view.blocks).toEqual([
      { kind: 'lyric', text: 'Tono: E' },
      { kind: 'heading', text: 'INTRO' },
      { kind: 'heading', text: 'VERSO 1' },
      { kind: 'tab', lines: ['HH |x-x-x-x-|', 'SD |----o---|', 'BD |o---o---|'] },
      { kind: 'lyric', text: 'Eres fiel Señor' },
      { kind: 'heading', text: 'CORO' },
      { kind: 'tab', lines: ['CC |X-------|', 'RC |--x-x-x-|'] },
      { kind: 'lyric', text: 'Cantamos hoy' },
    ]);
  });

  it('aligns inline drum cues with syllables and maps unmatched sections to stanzas', () => {
    const cuedChart = [
      'VERSO',
      '4/4',
      'HH |x-x-x-x-x-x-x-x-|',
      'SD |----o-------o---|',
      'BD |o-------o-------|',
      '[Crash]Fue por amor',
      'Que te entre[Redoble]gaste',
    ].join('\n');

    const cuedView = buildDrumLyricsView('Tono: Db\nFue por amor', cuedChart);
    expect(cuedView.blocks).toEqual([
      { kind: 'heading', text: 'VERSO' },
      { kind: 'tab', lines: ['4/4', 'HH |x-x-x-x-x-x-x-x-|', 'SD |----o-------o---|', 'BD |o-------o-------|'] },
      { kind: 'cued-lyric', segments: [{ cue: 'Crash', text: 'Fue por amor' }] },
      { kind: 'cued-lyric', segments: [{ cue: '', text: 'Que te entre' }, { cue: 'Redoble', text: 'gaste' }] },
    ]);

    const stanzaLyrics = [
      'Tono: Db',
      'Fue por amor',
      'Que te entregaste',
      '',
      'Contigo estoy crucificado',
    ].join('\n');
    const sectionOnlyTab = [
      'VERSO',
      'HH |x-x-x-x-|',
      'CORO',
      'RC |x-x-x-x-|',
    ].join('\n');
    const stanzaView = buildDrumLyricsView(stanzaLyrics, sectionOnlyTab);
    expect(stanzaView.blocks.map(b => (b.kind === 'heading' ? `H:${b.text}` : b.kind))).toEqual([
      'lyric',
      'H:VERSO',
      'tab',
      'lyric',
      'lyric',
      'spacer',
      'H:CORO',
      'tab',
      'lyric',
    ]);
  });
});

describe('SongLyrics drum mode', () => {
  it('hides drum tab in guitar mode and shows lyrics + drum tab when Batería is selected', () => {
    const combinedLyrics = combineSongLyricsAndDrumTab(
      'Tono: D\nVERSO\nD    A\nCuan grande es Dios',
      'VERSO\nHH |x-x-x-x-x-x-x-x-|\nSD |----o-------o---|\nBD |o-------o-------|',
    );
    render(
      <SongLyricsButton
        song={{
          name: 'Cuan grande',
          source: 'CFA',
          lead: '',
          note: '',
          lyrics: combinedLyrics,
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Cuan grande' }));
    expect(screen.queryByText(/HH \|x-x-x-x-/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver cifra de guitarra de D' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    expect(screen.getByRole('button', { name: 'Subir medio tono' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('combobox', { name: 'Instrumento' }));
    fireEvent.click(screen.getByRole('option', { name: 'Batería' }));

    expect(screen.queryByRole('button', { name: 'Subir medio tono' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Posición del capo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver cifra de guitarra de D' })).not.toBeInTheDocument();
    expect(screen.getByText('Cuan grande es Dios')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Partitura de batería en compás 4/4' })).toBeInTheDocument();
    expect(screen.getByText('Letra y tablatura')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tablatura' }));
    expect(screen.getByText(/HH \|x-x-x-x-/)).toBeInTheDocument();
  });

  it('parses basic drum presets into staff measures with time signatures and beams', () => {
    for (const preset of BASIC_DRUM_PRESETS) {
      const measures = parseDrumTabToMeasures(preset.tab.split('\n'));
      expect(measures).not.toBeNull();
      expect(measures?.[0]?.timeSignature).toBe(preset.timeSignature);
    }

    const balada2 = BASIC_DRUM_PRESETS.find(p => p.id === 'balada-2')!;
    const balada2Measures = parseDrumTabToMeasures(balada2.tab.split('\n'));
    expect(balada2Measures?.[0]?.lower.some(ev => ev.doubleBeamWithNext || ev.doubleBeamWithPrev)).toBe(true);

    const pop = BASIC_DRUM_PRESETS.find(p => p.id === 'pop')!;
    const popMeasures = parseDrumTabToMeasures(pop.tab.split('\n'));
    expect(popMeasures?.[0]?.lower.some(ev => ev.beamedWithNext)).toBe(true);
  });
});

describe('AI drum tablature suggestion', () => {
  it('cleans markdown fences and builds compact prompt under size limits', () => {
    const cleaned = cleanSuggestedDrumTab('```txt\nVERSO\nHH |x-x-x-x-|\nSD |----o---|\n```');
    expect(cleaned).toBe('VERSO\nHH |x-x-x-x-|\nSD |----o---|');

    const prompt = buildDrumTabPrompt({
      name: 'Admirable',
      source: "Julio Melgar ft Cristine D'Clario",
      note: 'C (Do)',
      lyrics: 'Tono: C\nAm\nNo era nadie\nC  G\nMe hizo uno de su pueblo',
    });
    expect(prompt).toContain('Canción: Admirable');
    expect(prompt).toContain('No era nadie');
    expect(prompt).not.toContain('Tono: C');
    expect(prompt.length).toBeLessThanOrEqual(2800);
  });

  it('requires a song name and sends suggestion request to the assistant worker', async () => {
    await expect(suggestDrumTab({ name: '   ' })).rejects.toThrow(
      'Escribe primero el nombre de la canción para sugerir la tablatura.',
    );

    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({ reply: '```\nVERSO\nHH |x-x-x-x-|\nSD |----o---|\nBD |o---o---|\n```' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const tab = await suggestDrumTab({ name: 'Admirable', source: 'Julio Melgar' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      DRUM_TAB_ASSISTANT_URL,
      expect.objectContaining({ method: 'POST' }),
    );
    expect(tab).toBe('VERSO\nHH |x-x-x-x-|\nSD |----o---|\nBD |o---o---|');
  });
});

describe('Audio drum transcriber client & editor', () => {
  it('validates transcriber server URLs and sends YouTube or audio file payloads', async () => {
    expect(normalizeTranscriberUrl('https://user-cfa-drums.hf.space/')).toBe('https://user-cfa-drums.hf.space');
    expect(() => normalizeTranscriberUrl('http://insecure.example.com')).toThrow(
      'El servidor analizador debe usar https:// (o http://localhost en pruebas locales).',
    );

    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(
        JSON.stringify({
          drumTab: 'VERSO\n4/4\nHH |x-x-x-x-x-x-x-x-|\nSD |----o-------o---|\nBD |o-------o-------|',
          bpm: 118,
          timeSignature: '4/4',
          barsAnalyzed: 32,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await transcribeAudioToDrumTab({
      serverUrl: 'https://user-cfa-drums.hf.space',
      apiKey: 'secret-token',
      youtubeUrl: 'https://www.youtube.com/watch?v=tkNx2UfAfIU',
      lyrics: 'Tono: C\nNo era nadie',
    });

    expect(result.bpm).toBe(118);
    expect(result.drumTab).toContain('HH |x-x-x-x-');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://user-cfa-drums.hf.space/transcribe',
      expect.objectContaining({
        method: 'POST',
        headers: { Authorization: 'Bearer secret-token' },
      }),
    );
    expect(localStorage.getItem('cfa-drum-transcriber-url-v1')).toBe('https://user-cfa-drums.hf.space');
  });

  it('transcribes an uploaded MP3 file through DrumTabEditor', async () => {
    const onChange = vi.fn();
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          drumTab: 'CORO\n4/4\nRC |x-x-x-x-x-x-x-x-|\nSD |----o-------o---|\nBD |o-------o-------|',
          bpm: 124,
          timeSignature: '4/4',
          barsAnalyzed: 16,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <DrumTabEditor
        id="test-drum-tab"
        value=""
        pdfValue=""
        chordLyrics="CORO\nCantamos hoy"
        songName="Admirable"
        songLink="https://www.youtube.com/watch?v=tkNx2UfAfIU"
        onChange={onChange}
        onPdfChange={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sacar del audio' }));
    fireEvent.change(screen.getByLabelText('URL del analizador de batería'), {
      target: { value: 'https://user-cfa-drums.hf.space' },
    });

    const fileInput = screen.getByLabelText('Seleccionar audio para transcribir batería');
    const mp3 = new File(['dummy-audio'], 'admirable.mp3', { type: 'audio/mpeg' });
    fireEvent.change(fileInput, { target: { files: [mp3] } });

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        'CORO\n4/4\nRC |x-x-x-x-x-x-x-x-|\nSD |----o-------o---|\nBD |o-------o-------|',
        124,
      ),
    );
    expect(screen.getByText(/124 BPM/)).toBeInTheDocument();
  });

  it('explains inline when a YouTube link is pasted into the analyzer server URL', async () => {
    render(
      <DrumTabEditor
        id="test-drum-tab-err"
        value=""
        pdfValue=""
        chordLyrics=""
        songName="Hosanna"
        songLink="https://www.youtube.com/watch?v=bhPdS_Z"
        onChange={vi.fn()}
        onPdfChange={vi.fn()}
        onError={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sacar del audio' }));
    fireEvent.change(screen.getByLabelText('URL del analizador de batería'), {
      target: { value: 'https://www.youtube.com/watch?v=bhPdS_Z' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Transcribir desde YouTube' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(/Pegaste un enlace de YouTube en "URL del analizador"/),
    );
  });
});

describe('Songsterr JSON import in the drum editor', () => {
  function jsonFile(content: unknown): File {
    return new File([JSON.stringify(content)], 'songsterr-0.json', {
      type: 'application/json',
    });
  }

  function renderEditor(value: string, onChange: (next: string) => void) {
    render(
      <DrumTabEditor
        id="json-drum-tab"
        value={value}
        pdfValue=""
        chordLyrics=""
        songName="Hossana"
        onChange={onChange}
        onPdfChange={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Importar batería desde JSON' }));
    return screen.getByLabelText('Seleccionar archivo JSON de Songsterr');
  }

  it('does not show the Songsterr importer panel', () => {
    render(
      <DrumTabEditor
        id="songsterr-import"
        value=""
        pdfValue=""
        chordLyrics=""
        songName="Como David"
        onChange={vi.fn()}
        onPdfChange={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Importar tablaturas Songsterr' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Enlace de la canción de Songsterr')).not.toBeInTheDocument();
    expect(screen.queryByText(/Songsterr bloquea las solicitudes automáticas/)).not.toBeInTheDocument();
  });

  it('fills the drum tablature from a Songsterr JSON file', async () => {
    const onChange = vi.fn();
    const input = renderEditor('', onChange);

    fireEvent.change(input, { target: { files: [jsonFile(DEMO_SONGSTERR)] } });

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const tab = onChange.mock.calls[0]?.[0] as string;
    expect(tab).toContain('4/4');
    expect(tab).toContain('HH |-x-x-x-x|');
    expect(screen.getByText(/Tablatura cargada: Demo de tablatura/)).toBeInTheDocument();
  });

  it('explains when the JSON only has metadata', async () => {
    const onChange = vi.fn();
    const input = renderEditor('', onChange);

    fireEvent.change(input, {
      target: {
        files: [
          jsonFile({
            song: { songId: 585250, title: 'Hossana', artist: 'Marco Barrientos' },
            tracks: [{ partId: 3, name: 'Drums', instrumentId: 1024, isDrums: true }],
          }),
        ],
      },
    });

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/partsData/));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('asks before replacing an existing tablature', async () => {
    const onChange = vi.fn();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const input = renderEditor('VERSO\nHH |x-x-x-x-|', onChange);

    fireEvent.change(input, { target: { files: [jsonFile(DEMO_SONGSTERR)] } });

    await waitFor(() => expect(confirmSpy).toHaveBeenCalled());
    expect(onChange).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });
});

describe('Drum PDF sheet support', () => {
  it('resolves Google Drive and direct PDF links and round-trips PDF in song.lyrics', () => {
    expect(resolveDrumPdfLinks('https://drive.google.com/file/d/1AbC_xyz99/view?usp=sharing')).toEqual({
      openUrl: 'https://drive.google.com/file/d/1AbC_xyz99/view',
      embedUrl: 'https://drive.google.com/file/d/1AbC_xyz99/preview',
    });
    expect(resolveDrumPdfLinks('javascript:alert(1)')).toBeNull();

    const packed = combineSongLyricsAndDrumTab(
      'Tono: E\nE   B\nHosanna',
      '',
      'https://drive.google.com/file/d/1AbC_xyz99/view',
    );
    expect(splitSongDrumDetails(packed)).toEqual({
      chordLyrics: 'Tono: E\nE   B\nHosanna',
      drumTab: '',
      drumPdf: 'https://drive.google.com/file/d/1AbC_xyz99/view',
      songsterrTabUrl: '',
      drumBpm: null,
    });
    expect(splitSongLyricsAndDrumTab(packed)).toEqual({
      chordLyrics: 'Tono: E\nE   B\nHosanna',
      drumTab: '',
    });
  });

  it('preserves a full Songsterr tablature URL with lyrics and drum details', () => {
    const url = 'https://example.test/songsterr/hossana.json';
    const packed = combineSongLyricsAndDrumTab('Letra', 'HH |x-x-|', 'https://example.test/drums.pdf', url);

    expect(splitSongDrumDetails(packed)).toEqual({
      chordLyrics: 'Letra',
      drumTab: 'HH |x-x-|',
      drumPdf: 'https://example.test/drums.pdf',
      songsterrTabUrl: url,
      drumBpm: null,
    });
    expect(splitSongDrumDetails(combineSongLyricsAndDrumTab('Letra editada', 'HH |x-x-|', 'https://example.test/drums.pdf', url)).songsterrTabUrl).toBe(url);
  });

  it('stores the imported tempo and moves the inline score playhead through its measures', () => {
    const packed = combineSongLyricsAndDrumTab('Letra', '4/4\nHH |x-x-x-x-|', '', '', 120);
    const details = splitSongDrumDetails(packed);
    const measures = parseDrumTabToMeasures(details.drumTab.split('\n'));

    expect(details.drumBpm).toBe(120);
    expect(measures).not.toBeNull();
    const start = computeDrumNotationPlayheadAtTime(measures!, details.drumBpm!, 0);
    const halfway = computeDrumNotationPlayheadAtTime(measures!, details.drumBpm!, 1);
    expect(start).toEqual({ measureIndex: 0, measureNumber: 1, progress: 0 });
    expect(halfway).toEqual({ measureIndex: 0, measureNumber: 1, progress: 0.5 });

    const { container } = render(<DrumStaffNotation measures={measures!} playhead={halfway} />);
    const cursor = container.querySelector('.drum-staff-playhead line');
    expect(cursor).toBeInTheDocument();
    expect(Number(cursor?.getAttribute('x1'))).toBeGreaterThan(54 + 18);
  });

  it('renders the uploaded Songsterr drum track in the lyrics viewer without a guitar shortcut', async () => {
    const url = 'https://storage.example/songsterr/hossana.json';
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify(DEMO_SONGSTERR), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const packed = combineSongLyricsAndDrumTab('Letra', '', '', url);

    render(<SongLyricsButton song={{ name: 'Hossana', source: 'Marco Barrientos', lead: '', note: '', lyrics: packed }} />);
    expect(screen.queryByRole('button', { name: 'Ver tablaturas de Hossana' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Hossana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Instrumento' }));
    fireEvent.click(screen.getByRole('option', { name: 'Batería' }));

    expect(await screen.findByLabelText('Partitura de batería en compás 4/4')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Formato de batería' })).toBeInTheDocument();
    expect(screen.queryByText(/Aún no se cargó partitura ni tablatura de batería/)).not.toBeInTheDocument();
    const requestUrl = fetchMock.mock.calls[0]?.[0];
    expect(requestUrl instanceof URL ? requestUrl.href : requestUrl).toBe(url);
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeTruthy();
  });

  it('renders the custom view-only CFA canvas sheet viewer without PDF chrome or download/edit controls', async () => {
    const packed = combineSongLyricsAndDrumTab(
      'Tono: E\nE     B\nHosanna en las alturas',
      '',
      'https://wsdsbvenudpgfibgyteb.supabase.co/storage/v1/object/public/drum-sheets/hosanna.pdf',
    );
    render(<SongLyricsButton song={{ name: 'Hosanna', source: 'Marco Barrientos', lead: '', note: '', lyrics: packed }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Hosanna' }));
    expect(screen.queryByRole('region', { name: 'Partitura de Hosanna' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Instrumento' }));
    fireEvent.click(screen.getByRole('option', { name: 'Batería' }));

    expect(await screen.findByText('3 páginas')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Partitura de Hosanna' })).toBeInTheDocument();
    expect(screen.getByLabelText('Página 1 de la partitura')).toBeInTheDocument();
    expect(screen.queryByText(/PDF/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Abrir PDF/i })).not.toBeInTheDocument();
    expect(document.querySelector('iframe')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Por página' }));
    expect(
      screen.getByText((_, node) => Boolean(node?.classList.contains('cfa-sheet-pager-text')) && node?.textContent === 'Página 1 de 3'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    await waitFor(() =>
      expect(
        screen.getByText((_, node) => Boolean(node?.classList.contains('cfa-sheet-pager-text')) && node?.textContent === 'Página 2 de 3'),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText('Hosanna en las alturas')).toBeInTheDocument();
  });

  it('releases the PDF loading task when switching from drums to another instrument', async () => {
    const packed = combineSongLyricsAndDrumTab(
      'Tono: E\nE     B\nHosanna en las alturas',
      '',
      'https://example.test/hosanna.pdf',
    );
    render(<SongLyricsButton song={{ name: 'Hosanna', source: 'Marco Barrientos', lead: '', note: '', lyrics: packed }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Hosanna' }));
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Instrumento' }));
    fireEvent.click(screen.getByRole('option', { name: 'Batería' }));
    expect(await screen.findByText('3 páginas')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('combobox', { name: 'Instrumento' }));
    fireEvent.click(screen.getByRole('option', { name: 'Guitarra' }));

    expect(screen.queryByRole('region', { name: 'Partitura de Hosanna' })).not.toBeInTheDocument();
    expect(mockPdfLoadingTaskDestroy).toHaveBeenCalledOnce();
  });

  it('closes the PDF loading task when closing the lyrics viewer', async () => {
    const packed = combineSongLyricsAndDrumTab(
      'Tono: E\nE     B\nHosanna en las alturas',
      '',
      'https://example.test/hosanna.pdf',
    );
    render(<SongLyricsButton song={{ name: 'Hosanna', source: 'Marco Barrientos', lead: '', note: '', lyrics: packed }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Hosanna' }));
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Instrumento' }));
    fireEvent.click(screen.getByRole('option', { name: 'Batería' }));
    expect(await screen.findByText('3 páginas')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar letra' }));

    expect(screen.queryByRole('dialog', { name: 'Hosanna' })).not.toBeInTheDocument();
    expect(mockPdfLoadingTaskDestroy).toHaveBeenCalledOnce();
  });

  it('extracts Songsterr BPM, 1/8 + 4/4 measures, and moves the green playhead cursor', async () => {
    const extracted = extractSheetMeasuresFromPages([
      {
        pageIndex: 0,
        width: 600,
        height: 800,
        items: [
          { str: '= 146', x: 70, yTop: 60, width: 30, height: 10 },
          { str: '1', x: 40, yTop: 100, width: 6, height: 8 },
          { str: '1', x: 52, yTop: 112, width: 10, height: 18 },
          { str: '8', x: 52, yTop: 128, width: 10, height: 18 },
          { str: '2', x: 140, yTop: 100, width: 6, height: 8 },
          { str: '4', x: 160, yTop: 112, width: 10, height: 18 },
          { str: '4', x: 160, yTop: 128, width: 10, height: 18 },
          { str: '3', x: 300, yTop: 100, width: 6, height: 8 },
        ],
      },
    ]);

    expect(extracted.bpm).toBe(146);
    expect(extracted.measures).toHaveLength(3);
    expect(extracted.measures[0]?.beats).toBe(0.5);
    expect(extracted.measures[1]?.beats).toBe(4);
    expect(extracted.measures[2]?.startBeat).toBe(4.5);

    const pos1 = computePlayheadAtTime(extracted.measures, 146, 0.1);
    expect(pos1?.measureNumber).toBe(1);

    // At 146 BPM, 0.5 beat pickup = ~0.205s, so at 0.5s we are inside measure 2.
    const pos2 = computePlayheadAtTime(extracted.measures, 146, 0.5);
    expect(pos2?.measureNumber).toBe(2);
    expect(pos2!.xNorm).toBeGreaterThan(extracted.measures[1]!.xStartNorm);
    expect(pos2!.xNorm).toBeLessThan(extracted.measures[1]!.xEndNorm);

    const packed = combineSongLyricsAndDrumTab(
      'Tono: E\nE     B\nHosanna en las alturas',
      '',
      'https://wsdsbvenudpgfibgyteb.supabase.co/storage/v1/object/public/drum-sheets/hosanna.pdf',
    );
    render(<SongLyricsButton song={{ name: 'Hosanna playhead', source: 'Marco Barrientos', lead: '', note: '', lyrics: packed }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Hosanna playhead' }));
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Instrumento' }));
    fireEvent.click(screen.getByRole('option', { name: 'Batería' }));

    await screen.findByText('146');
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar cursor' }));
    expect(await screen.findByLabelText(/Cursor en compás/)).toBeInTheDocument();
  });
});
