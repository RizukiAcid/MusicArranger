import type {
  BarNote,
  LeftHandPattern,
  MelodyNote,
  ModeType,
  TimeSignatureType,
  VoicingType,
} from '../types/arrangement';

const NOTE_TO_PC: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

// Keys that conventionally prefer sharp accidentals
const MAJOR_SHARP_KEYS = new Set(['G', 'D', 'A', 'E', 'B', 'F#', 'C#']);
const MINOR_SHARP_KEYS = new Set(['E', 'B', 'F#', 'C#', 'G#', 'D#']);

export function keyUsesSharps(key: string, mode: ModeType): boolean {
  const normalized = normalizeKeyName(key);
  if (mode === 'major') {
    return MAJOR_SHARP_KEYS.has(normalized);
  }
  return MINOR_SHARP_KEYS.has(normalized);
}

export function normalizeKeyName(key: string): string {
  const cleaned = key.trim().replace('♯', '#').replace('♭', 'b');
  if (cleaned in NOTE_TO_PC) {
    // Map rare enharmonics to standard circle-of-fifths keys
    const aliases: Record<string, string> = {
      'C#': 'Db',
      'D#': 'Eb',
      Gb: 'F#',
      'G#': 'Ab',
      'A#': 'Bb',
      'E#': 'F',
      'B#': 'C',
      Cb: 'B',
      Fb: 'E',
    };
    return aliases[cleaned] ?? cleaned;
  }
  return 'C';
}

export function pitchClassToName(pc: number, useSharps: boolean): string {
  const wrapped = ((pc % 12) + 12) % 12;
  return useSharps ? SHARP_NAMES[wrapped] : FLAT_NAMES[wrapped];
}

export function noteNameToPitchClass(name: string): number | null {
  const cleaned = name.trim().replace('♯', '#').replace('♭', 'b');
  if (cleaned in NOTE_TO_PC) {
    return NOTE_TO_PC[cleaned];
  }
  return null;
}

export function midiToNoteName(midi: number, useSharps = true): string {
  const clamped = Math.max(21, Math.min(108, Math.round(midi)));
  const pc = ((clamped % 12) + 12) % 12;
  const octave = Math.floor(clamped / 12) - 1;
  return `${pitchClassToName(pc, useSharps)}${octave}`;
}

export function noteNameToMidi(note: string): number | null {
  const match = note.trim().match(/^([A-Ga-g])([#b♯♭]?)(-?\d)$/);
  if (!match) return null;
  const root = match[1].toUpperCase() + (match[2] ? match[2].replace('♯', '#').replace('♭', 'b') : '');
  const pc = NOTE_TO_PC[root];
  if (pc === undefined) return null;
  const octave = parseInt(match[3], 10);
  return (octave + 1) * 12 + pc;
}

export interface DiatonicChord {
  roman: string;
  chord: string;
  root: string;
  quality: '' | 'm' | 'dim';
  degree: number;
}

const MAJOR_INTERVALS = [0, 2, 4, 5, 7, 9, 11];
const MAJOR_QUALITIES: ('' | 'm' | 'dim')[] = ['', 'm', 'm', '', '', 'm', 'dim'];
const MAJOR_ROMANS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];

const MINOR_INTERVALS = [0, 2, 3, 5, 7, 8, 10];
const MINOR_QUALITIES: ('' | 'm' | 'dim')[] = ['m', 'dim', '', 'm', 'm', '', ''];
const MINOR_ROMANS = ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'];

export function getDiatonicChords(key: string, mode: ModeType): DiatonicChord[] {
  const rootPc = noteNameToPitchClass(key) ?? 0;
  const useSharps = keyUsesSharps(key, mode);
  const intervals = mode === 'major' ? MAJOR_INTERVALS : MINOR_INTERVALS;
  const qualities = mode === 'major' ? MAJOR_QUALITIES : MINOR_QUALITIES;
  const romans = mode === 'major' ? MAJOR_ROMANS : MINOR_ROMANS;

  return intervals.map((semitone, idx) => {
    const degreePc = (rootPc + semitone) % 12;
    const root = pitchClassToName(degreePc, useSharps);
    const quality = qualities[idx];
    return {
      roman: romans[idx],
      chord: `${root}${quality}`,
      root,
      quality,
      degree: idx + 1,
    };
  });
}

export function applyExtensionToChord(baseChord: string, extension: string): string {
  const parsed = parseChordSymbol(baseChord);
  if (!parsed.valid) return `${baseChord}${extension}`;

  const root = parsed.rootName;
  const isMinor = parsed.isMinor;
  const isDim = parsed.isDim;

  if (extension === '7') {
    if (isDim) return `${root}dim7`;
    if (isMinor) return `${root}m7`;
    return `${root}7`;
  }
  if (extension === 'maj7') {
    if (isMinor) return `${root}mMaj7`;
    return `${root}maj7`;
  }
  if (extension === 'm7') {
    return `${root}m7`;
  }
  if (extension === 'sus4') {
    return `${root}sus4`;
  }
  if (extension === 'add9') {
    if (isMinor) return `${root}madd9`;
    return `${root}add9`;
  }
  return `${root}${extension}`;
}

export interface ParsedChord {
  valid: boolean;
  symbol: string;
  rootName: string;
  rootPc: number;
  qualityRaw: string;
  intervals: number[];
  bassName?: string;
  bassPc?: number;
  isMinor: boolean;
  isDim: boolean;
}

export function parseChordSymbol(input: string): ParsedChord {
  const symbol = input.trim();
  const fallback: ParsedChord = {
    valid: false,
    symbol,
    rootName: 'C',
    rootPc: 0,
    qualityRaw: '',
    intervals: [0, 4, 7],
    isMinor: false,
    isDim: false,
  };

  if (!symbol) return fallback;

  const match = symbol.match(/^([A-Ga-g])([#b♯♭]?)([^/]*?)(?:\/([A-Ga-g][#b♯♭]?))?$/);
  if (!match) return fallback;

  const rootLetter = match[1].toUpperCase();
  const accidental = match[2] ? match[2].replace('♯', '#').replace('♭', 'b') : '';
  const rootName = `${rootLetter}${accidental}`;
  const rootPc = NOTE_TO_PC[rootName];
  if (rootPc === undefined) return fallback;

  const qualityRaw = (match[3] ?? '').trim();
  let bassName: string | undefined;
  let bassPc: number | undefined;

  if (match[4]) {
    const bRaw = match[4];
    bassName = bRaw[0].toUpperCase() + (bRaw.slice(1).replace('♯', '#').replace('♭', 'b'));
    const parsedBass = NOTE_TO_PC[bassName];
    if (parsedBass === undefined) return fallback;
    bassPc = parsedBass;
  }

  const q = qualityRaw;
  const qLower = q.toLowerCase();

  let intervals: number[] = [0, 4, 7];
  let isMinor = false;
  let isDim = false;

  // Match compound chord qualities from most specific to simplest
  if (qLower === '' || qLower === 'maj' || qLower === 'major') {
    intervals = [0, 4, 7];
  } else if (qLower === 'm' || qLower === 'min' || qLower === 'minor' || q === '-') {
    intervals = [0, 3, 7];
    isMinor = true;
  } else if (qLower === '5') {
    intervals = [0, 7, 12];
  } else if (qLower === 'dim' || q === '°' || q === 'o') {
    intervals = [0, 3, 6];
    isDim = true;
  } else if (qLower === 'dim7' || q === '°7' || q === 'o7') {
    intervals = [0, 3, 6, 9];
    isDim = true;
  } else if (qLower === 'm7b5' || qLower === 'min7b5' || q === 'ø' || q === 'ø7') {
    intervals = [0, 3, 6, 10];
    isDim = true;
    isMinor = true;
  } else if (qLower === 'aug' || q === '+') {
    intervals = [0, 4, 8];
  } else if (qLower === 'aug7' || q === '+7') {
    intervals = [0, 4, 8, 10];
  } else if (qLower === 'sus2') {
    intervals = [0, 2, 7];
  } else if (qLower === 'sus4' || qLower === 'sus') {
    intervals = [0, 5, 7];
  } else if (qLower === '7sus4' || qLower === '7sus') {
    intervals = [0, 5, 7, 10];
  } else if (qLower === 'add9' || qLower === 'add2') {
    intervals = [0, 4, 7, 14];
  } else if (qLower === 'madd9' || qLower === 'minadd9' || qLower === 'm(add9)') {
    intervals = [0, 3, 7, 14];
    isMinor = true;
  } else if (qLower === '6') {
    intervals = [0, 4, 7, 9];
  } else if (qLower === 'm6' || qLower === 'min6') {
    intervals = [0, 3, 7, 9];
    isMinor = true;
  } else if (qLower === '6/9' || qLower === '69') {
    intervals = [0, 4, 7, 9, 14];
  } else if (qLower === '7') {
    intervals = [0, 4, 7, 10];
  } else if (qLower === 'maj7' || q === 'M7' || q === 'Δ7' || q === 'Δ') {
    intervals = [0, 4, 7, 11];
  } else if (qLower === 'm7' || qLower === 'min7' || q === '-7') {
    intervals = [0, 3, 7, 10];
    isMinor = true;
  } else if (qLower === 'mmaj7' || q === 'mM7' || qLower === 'minmaj7') {
    intervals = [0, 3, 7, 11];
    isMinor = true;
  } else if (qLower === '9') {
    intervals = [0, 4, 7, 10, 14];
  } else if (qLower === 'maj9' || q === 'M9') {
    intervals = [0, 4, 7, 11, 14];
  } else if (qLower === 'm9' || qLower === 'min9') {
    intervals = [0, 3, 7, 10, 14];
    isMinor = true;
  } else if (qLower === '11') {
    intervals = [0, 4, 7, 10, 14, 17];
  } else if (qLower === 'm11' || qLower === 'min11') {
    intervals = [0, 3, 7, 10, 14, 17];
    isMinor = true;
  } else if (qLower === '13') {
    intervals = [0, 4, 7, 10, 14, 21];
  } else if (qLower === 'maj13' || q === 'M13') {
    intervals = [0, 4, 7, 11, 14, 21];
  } else if (qLower === 'm13' || qLower === 'min13') {
    intervals = [0, 3, 7, 10, 14, 21];
    isMinor = true;
  } else {
    // Graceful heuristic parser for altered chords like 7b9, 7#5, m7b9, etc.
    const recognized = /^(m|min|maj|M|dim|aug|sus[24]?|add[29]|6|7|9|11|13|[b#][59]|b13|#11|\(|\))+$/.test(q);
    if (!recognized) {
      return fallback;
    }
    const minorMatch = /^(m(?!aj)|min)/.test(q);
    const dimMatch = /^dim/.test(qLower);
    const augMatch = /^aug/.test(qLower);
    const sus4Match = /sus4/.test(qLower);
    const sus2Match = /sus2/.test(qLower);
    isMinor = minorMatch;
    isDim = dimMatch;

    const third = sus4Match ? 5 : sus2Match ? 2 : minorMatch || dimMatch ? 3 : 4;
    const fifth = dimMatch || /b5/.test(q) ? 6 : augMatch || /#5/.test(q) ? 8 : 7;
    intervals = [0, third, fifth];

    if (/maj7|M7|maj9|M9/.test(q)) intervals.push(11);
    else if (/7|9|11|13/.test(q)) intervals.push(dimMatch ? 9 : 10);

    if (/b9/.test(q)) intervals.push(13);
    else if (/#9/.test(q)) intervals.push(15);
    else if (/9/.test(q)) intervals.push(14);

    if (/#11/.test(q)) intervals.push(18);
    else if (/11/.test(q)) intervals.push(17);

    if (/b13/.test(q)) intervals.push(20);
    else if (/13/.test(q)) intervals.push(21);
  }

  return {
    valid: true,
    symbol,
    rootName,
    rootPc,
    qualityRaw,
    intervals,
    bassName,
    bassPc,
    isMinor,
    isDim,
  };
}

export function isValidChordSymbol(symbol: string): boolean {
  return parseChordSymbol(symbol).valid;
}

/**
 * Converts any chord symbol + voicing into exact MIDI numbers and Tone.js note names.
 */
export function chordToMidiNotes(chordSymbol: string, voicing: VoicingType): number[] {
  const parsed = parseChordSymbol(chordSymbol);
  const rootPc = parsed.rootPc;
  const intervals = parsed.intervals;
  const bassPc = parsed.bassPc;

  // Base root around C4 (MIDI 60); roots from A upward drop to octave 3 to avoid shrill clustering
  const closeBaseMidi = rootPc >= 9 ? 48 + rootPc : 60 + rootPc;

  if (voicing === 'root') {
    const notes = intervals.map((semi) => closeBaseMidi + semi);
    if (bassPc !== undefined && bassPc !== rootPc) {
      let bassMidi = 48 + bassPc;
      if (bassMidi >= notes[0]) bassMidi -= 12;
      return [bassMidi, ...notes];
    }
    // Add gentle root bass one octave below if bassPc wasn't specified? Keep true close triad/7th around C4 as specified.
    return notes;
  }

  if (voicing === 'inv1') {
    const notes = intervals.map((semi) => closeBaseMidi + semi);
    if (notes.length >= 2) {
      const first = notes.shift()!;
      notes.push(first + 12);
    }
    // Keep centered near middle C
    const avg = notes.reduce((a, b) => a + b, 0) / notes.length;
    const shift = avg > 70 ? -12 : 0;
    const shifted = notes.map((n) => n + shift);
    if (bassPc !== undefined) {
      let bassMidi = 48 + bassPc;
      if (bassMidi >= shifted[0]) bassMidi -= 12;
      return [bassMidi, ...shifted];
    }
    return shifted;
  }

  if (voicing === 'inv2') {
    const notes = intervals.map((semi) => closeBaseMidi + semi);
    if (notes.length >= 3) {
      const first = notes.shift()!;
      const second = notes.shift()!;
      notes.push(first + 12, second + 12);
    } else if (notes.length === 2) {
      const first = notes.shift()!;
      notes.push(first + 12);
    }
    const avg = notes.reduce((a, b) => a + b, 0) / notes.length;
    const shift = avg > 70 ? -12 : 0;
    const shifted = notes.map((n) => n + shift);
    if (bassPc !== undefined) {
      let bassMidi = 48 + bassPc;
      if (bassMidi >= shifted[0]) bassMidi -= 12;
      return [bassMidi, ...shifted];
    }
    return shifted;
  }

  if (voicing === 'open') {
    // Rich two-hand piano spread: bass in octave 2-3 (MIDI 36-50), upper tones in octave 4
    const lowPc = bassPc !== undefined ? bassPc : rootPc;
    const bassMidi = lowPc >= 7 ? 36 + lowPc : 48 + lowPc; // G2..F#3 sweet grand piano low end
    const fifthMidi = bassMidi + 7 <= 57 ? bassMidi + 7 : undefined;

    // Upper hand tones around octave 4 (MIDI 60-76)
    const upperBase = rootPc >= 8 ? 60 + rootPc - 12 : 60 + rootPc;
    const upperTones = intervals.map((semi, idx) => {
      // Spread root up or keep lush voicing
      if (idx === 0 && intervals.length <= 3) return upperBase + 12;
      return upperBase + semi;
    });

    const combined = [bassMidi, ...(fifthMidi && bassPc === undefined ? [fifthMidi] : []), ...upperTones];
    return Array.from(new Set(combined)).sort((a, b) => a - b);
  }

  // 'arpeggiated': ordered chord pool spanning low bass into octave 4-5
  const lowPc = bassPc !== undefined ? bassPc : rootPc;
  const bassMidi = lowPc >= 7 ? 36 + lowPc : 48 + lowPc;
  const midBase = 60 + (rootPc >= 9 ? rootPc - 12 : rootPc);
  const upperTones = intervals.map((semi) => midBase + semi);
  const arpPool = [bassMidi, bassMidi + 7, ...upperTones, midBase + 12];
  return Array.from(new Set(arpPool)).sort((a, b) => a - b);
}

export function chordToNotes(chordSymbol: string, voicing: VoicingType): string[] {
  const midiNotes = chordToMidiNotes(chordSymbol, voicing);
  return midiNotes.map((m) => midiToNoteName(m, true));
}

export interface ArpeggioEvent {
  note: string;
  midi: number;
  subdivisionIndex: number; // in eighth-note steps
  velocity: number;
}

/**
 * Generates a musical rolling piano arpeggio across a bar's duration.
 */
export function buildArpeggioPattern(
  chordSymbol: string,
  beats: number,
  timeSignature: TimeSignatureType
): ArpeggioEvent[] {
  const pool = chordToMidiNotes(chordSymbol, 'arpeggiated');
  // In 6/8 each beat is already an eighth note; in 4/4 and 3/4 each beat has 2 eighth notes
  const totalEighths = timeSignature === '6/8' ? Math.max(1, Math.round(beats)) : Math.max(2, Math.round(beats * 2));

  // Build an expressive piano up-and-back pattern from the ordered pool
  const cycle: number[] = [];
  if (pool.length <= 3) {
    cycle.push(...pool, ...pool.slice().reverse().slice(1));
  } else {
    // Pattern: bass, 5th, root/3rd, 5th/7th, top, then gently descend
    const ascending = pool.slice(0, Math.min(pool.length, 5));
    const descending = ascending.slice(1, -1).reverse();
    cycle.push(...ascending, ...descending);
  }

  const events: ArpeggioEvent[] = [];
  for (let i = 0; i < totalEighths; i++) {
    const midi = cycle[i % cycle.length];
    const isDownbeat = i === 0;
    const isStrongSub = timeSignature === '6/8' ? i % 3 === 0 : i % 4 === 0;
    const velocity = isDownbeat ? 0.78 : isStrongSub ? 0.66 : 0.56;
    events.push({
      note: midiToNoteName(midi, true),
      midi,
      subdivisionIndex: i,
      velocity,
    });
  }
  return events;
}

/**
 * Accurately transposes a chord symbol by semitone delta using enharmonic spelling for targetKey/mode.
 */
export function transposeChord(
  chordSymbol: string,
  semitoneDelta: number,
  targetKey: string,
  targetMode: ModeType
): string {
  const parsed = parseChordSymbol(chordSymbol);
  if (!parsed.valid) return chordSymbol;

  const useSharps = keyUsesSharps(targetKey, targetMode);
  const newRootPc = ((parsed.rootPc + semitoneDelta) % 12 + 12) % 12;
  const newRootName = pitchClassToName(newRootPc, useSharps);

  let result = `${newRootName}${parsed.qualityRaw}`;
  if (parsed.bassPc !== undefined) {
    const newBassPc = ((parsed.bassPc + semitoneDelta) % 12 + 12) % 12;
    const newBassName = pitchClassToName(newBassPc, useSharps);
    result += `/${newBassName}`;
  }
  return result;
}

export function getSemitoneDelta(fromKey: string, toKey: string): number {
  const fromPc = noteNameToPitchClass(fromKey) ?? 0;
  const toPc = noteNameToPitchClass(toKey) ?? 0;
  return ((toPc - fromPc) % 12 + 12) % 12;
}

export function getDefaultBeatsForTimeSignature(timeSignature: TimeSignatureType): number {
  switch (timeSignature) {
    case '3/4':
      return 3;
    case '6/8':
      return 6;
    case '4/4':
    default:
      return 4;
  }
}

export function getTimeSignatureNumerator(timeSignature: TimeSignatureType): number {
  return parseInt(timeSignature.split('/')[0], 10) || 4;
}

/**
 * Validates a right-hand melody note token: either "rest" or a pitch like "C5", "F#4", "Bb5".
 */
export function isValidMelodyNoteToken(token: string): boolean {
  const trimmed = token.trim();
  if (!trimmed) return false;
  if (trimmed.toLowerCase() === 'rest') return true;
  const midi = noteNameToMidi(trimmed);
  return midi !== null && midi >= 21 && midi <= 108;
}

/**
 * Transposes a single melody note by semitone delta using shortest pitch displacement
 * and target-key enharmonic spelling. Leaves "rest" untouched.
 */
export function transposeMelodyNote(
  token: string,
  semitoneDelta: number,
  targetKey: string,
  targetMode: ModeType
): string {
  const trimmed = token.trim();
  if (trimmed.toLowerCase() === 'rest') return 'rest';

  const midi = noteNameToMidi(trimmed);
  if (midi === null) return token;

  // Use shortest direction (-5..+6) so transposing C -> B moves down 1 semitone rather than up 11
  const normalizedDelta = ((semitoneDelta % 12) + 12) % 12;
  const signedDelta = normalizedDelta > 6 ? normalizedDelta - 12 : normalizedDelta;

  let nextMidi = midi + signedDelta;
  // Keep melody notes comfortably inside playable upper piano range
  while (nextMidi < 55) nextMidi += 12;
  while (nextMidi > 88) nextMidi -= 12;

  const useSharps = keyUsesSharps(targetKey, targetMode);
  return midiToNoteName(nextMidi, useSharps);
}

export function transposeMelodyArray(
  melody: MelodyNote[] | undefined,
  semitoneDelta: number,
  targetKey: string,
  targetMode: ModeType
): MelodyNote[] | undefined {
  if (!melody || melody.length === 0) return melody;
  return melody.map((item) => ({
    ...item,
    note: transposeMelodyNote(item.note, semitoneDelta, targetKey, targetMode),
  }));
}

export interface LeftHandEvent {
  notes: string[];
  midis: number[];
  beatOffset: number; // in beats from bar start (quarter notes for 4/4 & 3/4, eighth notes for 6/8)
  durationBeats: number;
  velocity: number;
  rollOffsetSec?: number;
}

/**
 * Generates expressive left-hand piano accompaniment events (octaves 2–3, rolling into 4 for cinematic)
 * across the bar's duration for the selected pattern style.
 */
export function buildLeftHandPatternEvents(
  chordSymbol: string,
  voicing: VoicingType,
  pattern: LeftHandPattern,
  beats: number,
  timeSignature: TimeSignatureType
): LeftHandEvent[] {
  const parsed = parseChordSymbol(chordSymbol);
  const rootPc = parsed.rootPc;
  const bassPc = parsed.bassPc ?? rootPc;
  const thirdInterval = parsed.intervals[1] ?? 4;
  const fifthInterval = parsed.intervals[2] ?? 7;
  const seventhInterval = parsed.intervals[3];

  const isSixEight = timeSignature === '6/8';
  const safeBeats = Math.max(1, beats);

  // Rich low piano register (octaves 2–3: G2..F#3, MIDI 43..54)
  const bassMidi = bassPc >= 7 ? 36 + bassPc : 48 + bassPc;
  const fifthMidi = bassMidi + fifthInterval;
  const octaveMidi = bassMidi + 12;
  const thirdHighMidi = bassMidi + 12 + thirdInterval;
  const seventhHighMidi =
    seventhInterval !== undefined ? bassMidi + 12 + seventhInterval : octaveMidi + fifthInterval;

  if (pattern === 'block') {
    if (voicing === 'arpeggiated') {
      // Honor arpeggiated voicing if block pattern is paired with arpeggiated voicing
      const arp = buildArpeggioPattern(chordSymbol, safeBeats, timeSignature);
      const stepBeats = isSixEight ? 1 : 0.5;
      return arp.map((ev) => ({
        notes: [ev.note],
        midis: [ev.midi],
        beatOffset: ev.subdivisionIndex * stepBeats,
        durationBeats: Math.max(1.2, safeBeats - ev.subdivisionIndex * stepBeats),
        velocity: Math.min(0.62, ev.velocity * 0.8),
      }));
    }

    const rawMidis = chordToMidiNotes(chordSymbol, voicing);
    // Keep block accompaniment nestled comfortably in octaves 2–4 below right-hand melody
    const avg = rawMidis.reduce((a, b) => a + b, 0) / Math.max(1, rawMidis.length);
    const shift = avg > 64 ? -12 : 0;
    const midis = rawMidis.map((m) => Math.max(36, m + shift));
    return [
      {
        notes: midis.map((m) => midiToNoteName(m, true)),
        midis,
        beatOffset: 0,
        durationBeats: safeBeats * 0.96,
        velocity: 0.58,
        rollOffsetSec: 0.014,
      },
    ];
  }

  if (pattern === 'ballad-arpeggio') {
    // Rolling 8th notes: root -> 5th -> octave -> 3rd (flowing smoothly across bar with pedal sustain)
    const stepBeats = isSixEight ? 1 : 0.5;
    const totalSteps = Math.max(1, Math.round(safeBeats / stepBeats));
    const motif = [
      bassMidi,
      fifthMidi,
      octaveMidi,
      thirdHighMidi,
      fifthMidi,
      octaveMidi,
      thirdHighMidi,
      octaveMidi,
    ];

    const events: LeftHandEvent[] = [];
    for (let i = 0; i < totalSteps; i++) {
      const midi = motif[i % motif.length];
      const offset = i * stepBeats;
      const remaining = Math.max(stepBeats, safeBeats - offset);
      const isDownbeat = i === 0;
      const isMidAccent = isSixEight ? i % 3 === 0 : i % 4 === 0;
      events.push({
        notes: [midiToNoteName(midi, true)],
        midis: [midi],
        beatOffset: offset,
        durationBeats: Math.min(safeBeats * 0.96, Math.max(1.25, remaining * 0.94)),
        velocity: isDownbeat ? 0.62 : isMidAccent ? 0.55 : 0.47,
      });
    }
    return events;
  }

  if (pattern === 'alberti') {
    // Classical 1 - 5 - 3 - 5 broken triad in octave 3 (clear and nimble, never muddy)
    const stepBeats = isSixEight ? 1 : 0.5;
    const totalSteps = Math.max(1, Math.round(safeBeats / stepBeats));
    const lowRoot = bassMidi < 45 ? bassMidi + 12 : bassMidi; // A2..G3
    const lowThird = lowRoot + thirdInterval;
    const lowFifth = lowRoot + fifthInterval;
    const cycle = [lowRoot, lowFifth, lowThird, lowFifth];

    const events: LeftHandEvent[] = [];
    for (let i = 0; i < totalSteps; i++) {
      const midi = cycle[i % cycle.length];
      const offset = i * stepBeats;
      const isDownbeat = i === 0;
      const isPulse = i % 4 === 0;
      events.push({
        notes: [midiToNoteName(midi, true)],
        midis: [midi],
        beatOffset: offset,
        durationBeats: stepBeats * 1.65,
        velocity: isDownbeat ? 0.58 : isPulse ? 0.52 : 0.45,
      });
    }
    return events;
  }

  if (pattern === 'waltz') {
    // Expressive bass anchor on beat 1 + soft mid-register chord pulses on remaining beats
    const events: LeftHandEvent[] = [];
    const upperMidis = [
      bassMidi + 12,
      bassMidi + 12 + thirdInterval,
      bassMidi + 12 + fifthInterval,
    ].map((m) => (m > 66 ? m - 12 : m));

    if (isSixEight) {
      // Compound 6/8 lilt: bass on 1, chords on 2 & 3, lighter bass on 4, chords on 5 & 6
      const wholeBeats = Math.floor(safeBeats);
      for (let b = 0; b < wholeBeats; b++) {
        if (b % 3 === 0) {
          const bassNote = b === 0 ? bassMidi : fifthMidi;
          events.push({
            notes: [midiToNoteName(bassNote, true)],
            midis: [bassNote],
            beatOffset: b,
            durationBeats: 2.6,
            velocity: b === 0 ? 0.64 : 0.54,
          });
        } else {
          events.push({
            notes: upperMidis.map((m) => midiToNoteName(m, true)),
            midis: upperMidis,
            beatOffset: b,
            durationBeats: 0.85,
            velocity: 0.46,
          });
        }
      }
      return events;
    }

    // 3/4 or 4/4 waltz pulse: beat 1 bass, beats 2..N chord pulses (with gentle 5th dip on beat 3 if 4/4)
    events.push({
      notes: [midiToNoteName(bassMidi, true)],
      midis: [bassMidi],
      beatOffset: 0,
      durationBeats: safeBeats * 0.92,
      velocity: 0.64,
    });

    const wholeBeats = Math.floor(safeBeats);
    for (let b = 1; b < wholeBeats; b++) {
      events.push({
        notes: upperMidis.map((m) => midiToNoteName(m, true)),
        midis: upperMidis,
        beatOffset: b,
        durationBeats: 0.85,
        velocity: b === 1 ? 0.49 : 0.44,
      });
    }
    return events;
  }

  // 'cinematic-roll': deep octave bass hit on beat 1 + sweeping rolled chord tones up into octave 4
  const deepLow = bassMidi - 12 >= 33 ? bassMidi - 12 : bassMidi; // down to A1
  const deepOctave = [deepLow, deepLow + 12];
  const sweepTones = Array.from(
    new Set([fifthMidi, octaveMidi, thirdHighMidi, Math.min(72, seventhHighMidi)])
  ).sort((a, b) => a - b);

  const events: LeftHandEvent[] = [
    {
      notes: deepOctave.map((m) => midiToNoteName(m, true)),
      midis: deepOctave,
      beatOffset: 0,
      durationBeats: safeBeats * 0.96,
      velocity: 0.66,
      rollOffsetSec: 0.015,
    },
    {
      notes: sweepTones.map((m) => midiToNoteName(m, true)),
      midis: sweepTones,
      beatOffset: isSixEight ? 0.5 : 0.25,
      durationBeats: Math.max(1, (safeBeats - (isSixEight ? 0.5 : 0.25)) * 0.95),
      velocity: 0.54,
      rollOffsetSec: 0.055,
    },
  ];

  // Add a warm mid-bar rising shimmer on longer bars (4+ beats)
  if (safeBeats >= 4 && !isSixEight) {
    const midStart = safeBeats / 2;
    const shimmer = [fifthMidi, octaveMidi, thirdHighMidi];
    events.push({
      notes: shimmer.map((m) => midiToNoteName(m, true)),
      midis: shimmer,
      beatOffset: midStart,
      durationBeats: (safeBeats - midStart) * 0.94,
      velocity: 0.48,
      rollOffsetSec: 0.048,
    });
  } else if (isSixEight && safeBeats >= 6) {
    const shimmer = [fifthMidi, octaveMidi, thirdHighMidi];
    events.push({
      notes: shimmer.map((m) => midiToNoteName(m, true)),
      midis: shimmer,
      beatOffset: 3,
      durationBeats: 2.8,
      velocity: 0.48,
      rollOffsetSec: 0.045,
    });
  }

  return events;
}

/**
 * Returns default octave 4–5 pitch options for the Bar Inspector melody editor,
 * ordered nicely from C4 through C6 using key-appropriate accidentals.
 */
export function getMelodyPitchOptions(key: string, mode: ModeType): string[] {
  const useSharps = keyUsesSharps(key, mode);
  const pitches: string[] = [];
  for (let midi = 60; midi <= 84; midi++) {
    pitches.push(midiToNoteName(midi, useSharps));
  }
  return pitches;
}

/**
 * Transposes every polyphonic BarNote pitch accurately by the shortest semitone delta
 * using target-key enharmonic spelling while staying within grand piano bounds (A0..C8).
 */
export function transposeBarNotesArray(
  notes: BarNote[] | undefined,
  semitoneDelta: number,
  targetKey: string,
  targetMode: ModeType
): BarNote[] | undefined {
  if (!notes || notes.length === 0) return notes;
  const normalizedDelta = ((semitoneDelta % 12) + 12) % 12;
  const signedDelta = normalizedDelta > 6 ? normalizedDelta - 12 : normalizedDelta;
  const useSharps = keyUsesSharps(targetKey, targetMode);

  return notes.map((n) => {
    const midi = noteNameToMidi(n.pitch);
    if (midi === null) return n;
    let nextMidi = midi + signedDelta;
    while (nextMidi < 21) nextMidi += 12;
    while (nextMidi > 108) nextMidi -= 12;
    return {
      ...n,
      pitch: midiToNoteName(nextMidi, useSharps),
    };
  });
}

const CHORD_TEMPLATES: { suffix: string; intervals: number[] }[] = [
  { suffix: '', intervals: [0, 4, 7] },
  { suffix: 'm', intervals: [0, 3, 7] },
  { suffix: '7', intervals: [0, 4, 7, 10] },
  { suffix: 'maj7', intervals: [0, 4, 7, 11] },
  { suffix: 'm7', intervals: [0, 3, 7, 10] },
  { suffix: 'dim', intervals: [0, 3, 6] },
  { suffix: 'sus4', intervals: [0, 5, 7] },
  { suffix: 'aug', intervals: [0, 4, 8] },
];

/**
 * Estimates a readable chord symbol from weighted MIDI pitches (preferring left-hand harmony).
 */
export function estimateChordFromWeightedMidis(
  notes: { midi: number; weight: number }[],
  key: string,
  mode: ModeType,
  fallbackChord: string
): string {
  if (notes.length === 0) return fallbackChord;

  const pcWeights = new Array<number>(12).fill(0);
  let lowestMidi = Infinity;
  let totalWeight = 0;

  for (const item of notes) {
    const pc = ((item.midi % 12) + 12) % 12;
    const w = Math.max(0.1, item.weight);
    pcWeights[pc] += w;
    totalWeight += w;
    if (item.midi < lowestMidi) {
      lowestMidi = item.midi;
    }
  }

  if (totalWeight <= 0) return fallbackChord;

  const bassPc = lowestMidi < Infinity ? ((lowestMidi % 12) + 12) % 12 : -1;
  const useSharps = keyUsesSharps(key, mode);

  // If only 1 pitch class is present, return simple triad based on key/mode context
  const activePcs = pcWeights.filter((w) => w > 0).length;
  if (activePcs === 1 && bassPc >= 0) {
    const rootName = pitchClassToName(bassPc, useSharps);
    const diatonic = getDiatonicChords(key, mode);
    const matched = diatonic.find((d) => noteNameToPitchClass(d.root) === bassPc);
    return matched ? matched.chord : rootName;
  }

  let bestScore = -Infinity;
  let bestChord = fallbackChord;

  for (let root = 0; root < 12; root++) {
    if (pcWeights[root] === 0) continue;

    for (const tpl of CHORD_TEMPLATES) {
      const chordSet = new Set(tpl.intervals.map((i) => (root + i) % 12));
      let inChordWeight = 0;
      let outChordWeight = 0;
      let matchedTones = 0;

      for (let pc = 0; pc < 12; pc++) {
        if (chordSet.has(pc)) {
          inChordWeight += pcWeights[pc];
          if (pcWeights[pc] > 0) matchedTones += 1;
        } else {
          outChordWeight += pcWeights[pc];
        }
      }

      const coverage = matchedTones / tpl.intervals.length;
      const bassBonus = root === bassPc ? 0.35 : 0;
      // Slightly prefer clean triads unless a 7th tone is clearly sounded
      const complexityPenalty = tpl.intervals.length === 4 ? 0.12 : 0;

      const score =
        (inChordWeight - outChordWeight * 0.65) / totalWeight +
        coverage * 0.45 +
        bassBonus -
        complexityPenalty;

      if (score > bestScore) {
        bestScore = score;
        bestChord = `${pitchClassToName(root, useSharps)}${tpl.suffix}`;
      }
    }
  }

  return bestChord;
}


