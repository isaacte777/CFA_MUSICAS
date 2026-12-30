export type HarmonicDegree = { number: number; roman: string; chord: string };
const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const naturalPitch = [0, 2, 4, 5, 7, 9, 11];
const majorIntervals = [0, 2, 4, 5, 7, 9, 11];
const minorIntervals = [0, 2, 3, 5, 7, 8, 10];
const majorQualities = ['', 'm', 'm', '', '', 'm', 'dim'];
const minorQualities = ['m', 'dim', '', 'm', 'm', '', ''];
const majorRoman = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
const minorRoman = ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'];

/** A diatonic triad reference, using the correct letter for each scale degree. */
export function harmonicDegrees(key: string): HarmonicDegree[] {
  const match = /^([A-G])([#b]?)(m|min|maj)?$/.exec(key.trim().replace(/♯/g, '#').replace(/♭/g, 'b'));
  if (!match) return [];
  const rootIndex = letters.indexOf(match[1] as typeof letters[number]);
  const tonic = naturalPitch[rootIndex]! + (match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0);
  const minor = match[3] === 'm' || match[3] === 'min';
  return (minor ? minorIntervals : majorIntervals).map((interval, index) => {
    const letterIndex = (rootIndex + index) % 7;
    const difference = ((tonic + interval - naturalPitch[letterIndex]! + 18) % 12) - 6;
    const accidental = difference > 0 ? '#'.repeat(difference) : 'b'.repeat(-difference);
    return { number: index + 1, roman: (minor ? minorRoman : majorRoman)[index]!,
      chord: letters[letterIndex] + accidental + (minor ? minorQualities : majorQualities)[index]! };
  });
}

const romanNumerals = ['I','II','III','IV','V','VI','VII'];
function parseRoot(value: string) {
  const match = /^([A-G])([#b]*)(.*)$/.exec(value.replace(/♯/g,'#').replace(/♭/g,'b'));
  if (!match) return null;
  const index = letters.indexOf(match[1] as typeof letters[number]);
  const accidental = [...match[2]!].reduce((n,a)=>n+(a==='#'?1:-1),0);
  return {index, pitch: (naturalPitch[index]!+accidental+24)%12, quality:match[3]!};
}
function relativeDegree(root: ReturnType<typeof parseRoot>, key: string) {
  if (!root) return null;
  const scale = harmonicDegrees(key).map(d=>parseRoot(d.chord));
  if (scale.length !== 7) return null;
  const spelled = scale.findIndex(n=>n?.index===root.index && n.pitch===root.pitch);
  const enharmonic = scale.findIndex(n=>n?.pitch===root.pitch);
  const index = spelled >= 0 ? spelled : enharmonic >= 0 ? enharmonic : scale.findIndex(n=>n?.index===root.index);
  if (index < 0) return null;
  const difference = ((root.pitch-scale[index]!.pitch+18)%12)-6;
  return {number:index+1, accidental:difference>0?'#'.repeat(difference):'b'.repeat(-difference)};
}
/** Display a chord already present in the user's sheet as a relative Roman numeral. */
export function romanChord(chord: string, key: string): string {
  const slash = /\/([A-G][#b♯♭]*)$/.exec(chord);
  const root = parseRoot(slash ? chord.slice(0,slash.index) : chord);
  const degree = relativeDegree(root,key);
  if (!root || !degree) return chord;
  let suffix = root.quality;
  const halfDim = /^(?:m7b5|ø7?)/.test(suffix);
  const diminished = /^(?:dim|°)/.test(suffix);
  const minor = /^(?:m(?!aj)|min|-)/.test(suffix);
  let numeral = romanNumerals[degree.number-1]!;
  if (minor || diminished || halfDim) numeral = numeral.toLowerCase();
  if (halfDim) suffix = 'ø7' + suffix.replace(/^(?:m7b5|ø7?)/,'');
  else if (diminished) suffix = suffix.replace(/^(?:dim|°)/,'°');
  else if (minor) suffix = suffix.replace(/^(?:min|m|-)/,'');
  else if (/^(?:aug|\+)/.test(suffix)) suffix = suffix.replace(/^(?:aug|\+)/,'+');
  const bass = slash ? relativeDegree(parseRoot(slash[1]!),key) : null;
  return degree.accidental+numeral+suffix+(bass ? '/'+bass.accidental+bass.number : slash?.[0] ?? '');
}
