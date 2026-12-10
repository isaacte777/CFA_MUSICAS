import { ChordDiagram } from '@/components/ChordDiagram';
import { bassPositions, chordNotes, instrumentLabel, type Instrument } from '@/lib/instrument-chords';

export function InstrumentChordDiagram({ name, instrument }: { name: string; instrument: Instrument }) {
  if (instrument === 'guitar' || instrument === 'electric') return <ChordDiagram name={name} instrumentLabel={instrumentLabel(instrument)} />;
  if (instrument === 'drums') {
    return <div className="chord-diagram"><div className="chord-diagram-name">{name}</div><p className="chord-diagram-unavailable">La batería usa tablatura rítmica en lugar de acordes.</p></div>;
  }
  const chord = chordNotes(name);
  if (!chord) return <div className="chord-diagram"><div className="chord-diagram-name">{name}</div><p className="chord-diagram-unavailable">Sin diagrama disponible para este acorde.</p></div>;
  return <div className="chord-diagram">
    <div className="chord-diagram-name">{name}</div>
    {instrument === 'bass' ? <>
      <svg className="bass-diagram" viewBox="0 0 330 154" role="img" aria-label={`Notas de bajo para ${name}`}>
        <title>Arpegio de {name}: {chord.notes.map(note => note.name).join(', ')}. Bajo: {chord.bassName}.</title>
        {Array.from({ length: 13 }, (_, fret) => <g key={fret}><line className="guitar-fret" x1={28 + fret * 24} x2={28 + fret * 24} y1="30" y2="126" /><text className="guitar-fret-number" x={28 + fret * 24} y="18">{fret}</text></g>)}
        {['G', 'D', 'A', 'E'].map((string, row) => <g key={string}><line className="guitar-string" x1="28" x2="316" y1={42 + row * 26} y2={42 + row * 26} /><text className="guitar-string-name" x="10" y={46 + row * 26}>{string}</text></g>)}
        {bassPositions(name)?.map(position => <g key={`${position.string}-${position.fret}`}><circle className={position.bass ? 'bass-root' : 'bass-tone'} cx={28 + position.fret * 24} cy={42 + (3 - position.string) * 26} r="10" /><text className={position.bass ? 'bass-root-label' : 'bass-tone-label'} x={28 + position.fret * 24} y={46 + (3 - position.string) * 26}>{position.note}</text></g>)}
      </svg>
      <p className="chord-diagram-hint">Arpegio · E–A–D–G</p>
    </> : <svg className="piano-diagram" viewBox="0 0 280 128" role="img" aria-label={`Teclas de piano para ${name}`}>
      <title>Notas del acorde {name}: {chord.notes.map(note => note.name).join(', ')}. Bajo: {chord.bassName}.</title>
      {Array.from({ length: 14 }, (_, index) => {
        const pitch = [0, 2, 4, 5, 7, 9, 11][index % 7] ?? 0;
        const selected = chord.notes.some(note => note.pitch === pitch) || pitch === chord.bass;
        return <g key={index}><rect className={`piano-key ${selected ? 'is-active' : ''}`} x={index * 20} y="1" width="20" height="120" rx="2" /><text className="piano-note" x={index * 20 + 10} y="108">{selected ? (chord.notes.find(note => note.pitch === pitch)?.name ?? chord.bassName) : ''}</text></g>;
      })}
      {[1, 3, 6, 8, 10, 13, 15, 18, 20, 22].map(semitone => {
        const whiteBefore = [1, 2, 4, 5, 6][[1, 3, 6, 8, 10].indexOf(semitone % 12)] ?? 1;
        const x = (Math.floor(semitone / 12) * 7 + whiteBefore) * 20 - 6;
        const note = chord.notes.find(item => item.pitch === semitone % 12);
        const selected = Boolean(note) || chord.bass === semitone % 12;
        return <g key={semitone}><rect className={`piano-key piano-key-dark ${selected ? 'is-active' : ''}`} x={x} y="1" width="12" height="74" rx="2" /><text className="piano-note-dark" x={x + 6} y="62">{selected ? note?.name ?? chord.bassName : ''}</text></g>;
      })}
    </svg>}
    <p className="instrument-chord-notes">{chord.notes.map(note => note.name).join(' · ')}</p>
    <p className="chord-diagram-hint">Bajo: {chord.bassName}</p>
  </div>;
}
