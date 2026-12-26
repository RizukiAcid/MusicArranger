export type VoicingType = 'root' | 'inv1' | 'inv2' | 'open' | 'arpeggiated';

export type LeftHandPattern =
  | 'block'
  | 'alberti'
  | 'ballad-arpeggio'
  | 'waltz'
  | 'cinematic-roll';

export type ModeType = 'major' | 'minor';

export type TimeSignatureType = '4/4' | '3/4' | '6/8';

export type SectionTypeName = 'Intro' | 'Verse' | 'Chorus' | 'Bridge' | 'Outro';

export interface MelodyNote {
  note: string; // e.g. "C5", "F#4", "Bb5", or "rest"
  beats: number;
}

export interface BarNote {
  pitch: string; // e.g. "F#5", "C3"
  startBeat: number;
  durationBeats: number;
  velocity: number; // 0..1
  hand: 'right' | 'left';
}

export interface Bar {
  id: string;
  chord: string;
  voicing: VoicingType;
  beats: number;
  pattern?: LeftHandPattern;
  melody?: MelodyNote[];
  notes?: BarNote[];
}

export interface Section {
  id: string;
  name: string;
  bars: Bar[];
}

export interface Arrangement {
  version: string;
  title: string;
  key: string;
  mode: ModeType;
  bpm: number;
  timeSignature: TimeSignatureType;
  sections: Section[];
}

export interface ActiveHandNotes {
  leftHand: number[];
  rightHand: number[];
}

export const DEFAULT_LEFT_HAND_PATTERN: LeftHandPattern = 'ballad-arpeggio';

export const LEFT_HAND_PATTERN_OPTIONS: {
  value: LeftHandPattern;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    value: 'ballad-arpeggio',
    label: 'Ballad Arpeggio',
    shortLabel: 'Ballad Arp',
    description: 'Rolling 8th notes (root–5th–octave–3rd) with sustain',
  },
  {
    value: 'alberti',
    label: 'Alberti Bass',
    shortLabel: 'Alberti',
    description: 'Classical 1–5–3–5 8th-note broken chord pattern',
  },
  {
    value: 'cinematic-roll',
    label: 'Cinematic Roll',
    shortLabel: 'Cinematic',
    description: 'Deep octave bass hit with sweeping upward roll to octave 4',
  },
  {
    value: 'waltz',
    label: 'Waltz Pulse',
    shortLabel: 'Waltz',
    description: 'Low bass anchor on beat 1 with expressive chord pulses',
  },
  {
    value: 'block',
    label: 'Block Chords',
    shortLabel: 'Block',
    description: 'Warm sustained harmony using the selected voicing',
  },
];

export type PlaybackStatus = 'stopped' | 'playing' | 'paused';

export type LoopMode = 'all' | 'section';

export type SampleLoadState = 'idle' | 'loading' | 'loaded' | 'fallback';

export interface ToastMessage {
  id: string;
  type: 'error' | 'success' | 'info';
  title: string;
  message: string;
}

export const VOICING_OPTIONS: { value: VoicingType; label: string; shortLabel: string; description: string }[] = [
  { value: 'root', label: 'Root Position', shortLabel: 'Root', description: 'Close voicing centered around C4' },
  { value: 'inv1', label: '1st Inversion', shortLabel: 'Inv 1', description: 'Third in bass, smooth middle register' },
  { value: 'inv2', label: '2nd Inversion', shortLabel: 'Inv 2', description: 'Fifth in bass, lifted upper tones' },
  { value: 'open', label: 'Open Piano', shortLabel: 'Open', description: 'Deep bass root with wide upper spread' },
  { value: 'arpeggiated', label: 'Arpeggiated', shortLabel: 'Arp', description: 'Rolling eighth-note chord pattern' },
];

export const SECTION_PRESETS: SectionTypeName[] = ['Intro', 'Verse', 'Chorus', 'Bridge', 'Outro'];

export const TIME_SIGNATURES: TimeSignatureType[] = ['4/4', '3/4', '6/8'];

export const CHROMATIC_KEYS = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

export const COMMON_EXTENSIONS = ['7', 'maj7', 'm7', 'sus4', 'add9'] as const;
