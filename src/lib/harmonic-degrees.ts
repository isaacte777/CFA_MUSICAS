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
