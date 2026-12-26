import type {
  Arrangement,
  Bar,
  BarNote,
  LeftHandPattern,
  MelodyNote,
  ModeType,
  Section,
  TimeSignatureType,
  VoicingType,
} from '../types/arrangement';
import { createId } from './demoSong';
import {
  isValidChordSymbol,
  isValidMelodyNoteToken,
  normalizeKeyName,
  noteNameToMidi,
  noteNameToPitchClass,
} from './musicTheory';

const VALID_VOICINGS = new Set<VoicingType>(['root', 'inv1', 'inv2', 'open', 'arpeggiated']);
const VALID_PATTERNS = new Set<LeftHandPattern>([
  'block',
  'alberti',
  'ballad-arpeggio',
  'waltz',
  'cinematic-roll',
]);
const VALID_TIME_SIGNATURES = new Set<TimeSignatureType>(['4/4', '3/4', '6/8']);
const VALID_MODES = new Set<ModeType>(['major', 'minor']);

export type ValidationResult =
  | { ok: true; data: Arrangement }
  | { ok: false; error: string };

export function validateArrangementJson(rawText: string): ValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Invalid JSON syntax';
    return { ok: false, error: `JSON syntax error: ${detail}` };
  }
  return validateArrangementObject(parsed);
}

export function validateArrangementObject(input: unknown): ValidationResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Root JSON value must be an arrangement object.' };
  }

  const obj = input as Record<string, unknown>;

  if (typeof obj.version !== 'string' || obj.version.trim().length === 0) {
    return { ok: false, error: 'Missing or invalid required field "version" (must be a non-empty string).' };
  }

  const title =
    obj.title === undefined
      ? 'Untitled Arrangement'
      : typeof obj.title === 'string'
        ? obj.title.trim() || 'Untitled Arrangement'
        : null;

  if (title === null) {
    return { ok: false, error: 'Invalid field "title" (must be a string).' };
  }

  let key = 'C';
  if (obj.key !== undefined) {
    if (typeof obj.key !== 'string' || noteNameToPitchClass(obj.key) === null) {
      return { ok: false, error: `Invalid field "key": "${String(obj.key)}". Expected a valid pitch name (e.g. C, F#, Bb).` };
    }
    key = normalizeKeyName(obj.key);
  }

  let mode: ModeType = 'major';
  if (obj.mode !== undefined) {
    if (typeof obj.mode !== 'string' || !VALID_MODES.has(obj.mode as ModeType)) {
      return { ok: false, error: `Invalid field "mode": "${String(obj.mode)}". Expected "major" or "minor".` };
    }
    mode = obj.mode as ModeType;
  }

  if (typeof obj.bpm !== 'number' || !Number.isFinite(obj.bpm) || obj.bpm < 40 || obj.bpm > 220) {
    return { ok: false, error: 'Missing or invalid required field "bpm" (must be a number between 40 and 220).' };
  }

  if (typeof obj.timeSignature !== 'string' || !VALID_TIME_SIGNATURES.has(obj.timeSignature as TimeSignatureType)) {
    return {
      ok: false,
      error: `Missing or invalid required field "timeSignature". Expected one of: 4/4, 3/4, 6/8.`,
    };
  }

  if (!Array.isArray(obj.sections)) {
    return { ok: false, error: 'Missing or invalid required field "sections" (must be an array).' };
  }

  const seenSectionIds = new Set<string>();
  const seenBarIds = new Set<string>();
  const validatedSections: Section[] = [];

  for (let sIdx = 0; sIdx < obj.sections.length; sIdx++) {
    const rawSec = obj.sections[sIdx];
    if (!rawSec || typeof rawSec !== 'object' || Array.isArray(rawSec)) {
      return { ok: false, error: `Section at index ${sIdx} must be an object.` };
    }
    const secObj = rawSec as Record<string, unknown>;

    if (!Array.isArray(secObj.bars)) {
      return { ok: false, error: `Section #${sIdx + 1} is missing required array field "bars".` };
    }

    let secId =
      typeof secObj.id === 'string' && secObj.id.trim().length > 0 ? secObj.id.trim() : createId('sec');
    if (seenSectionIds.has(secId)) {
      secId = createId('sec');
    }
    seenSectionIds.add(secId);

    const secName =
      typeof secObj.name === 'string' && secObj.name.trim().length > 0
        ? secObj.name.trim()
        : `Section ${sIdx + 1}`;

    const validatedBars: Bar[] = [];
    for (let bIdx = 0; bIdx < secObj.bars.length; bIdx++) {
      const rawBar = secObj.bars[bIdx];
      if (!rawBar || typeof rawBar !== 'object' || Array.isArray(rawBar)) {
        return { ok: false, error: `Bar #${bIdx + 1} in "${secName}" must be an object.` };
      }
      const barObj = rawBar as Record<string, unknown>;

      if (typeof barObj.chord !== 'string' || barObj.chord.trim().length === 0) {
        return { ok: false, error: `Bar #${bIdx + 1} in "${secName}" is missing required field "chord".` };
      }
      const trimmedChord = barObj.chord.trim();
      if (!isValidChordSymbol(trimmedChord)) {
        return {
          ok: false,
          error: `Bar #${bIdx + 1} in "${secName}" has unrecognized chord symbol "${trimmedChord}".`,
        };
      }

      if (typeof barObj.voicing !== 'string' || !VALID_VOICINGS.has(barObj.voicing as VoicingType)) {
        return {
          ok: false,
          error: `Bar #${bIdx + 1} in "${secName}" has invalid "voicing": "${String(barObj.voicing)}". Allowed: root, inv1, inv2, open, arpeggiated.`,
        };
      }

      if (
        typeof barObj.beats !== 'number' ||
        !Number.isFinite(barObj.beats) ||
        barObj.beats < 1 ||
        barObj.beats > 16
      ) {
        return {
          ok: false,
          error: `Bar #${bIdx + 1} in "${secName}" has invalid "beats" (must be a number from 1 to 16).`,
        };
      }

      // Optional left-hand pattern (backward compatible)
      let pattern: LeftHandPattern | undefined;
      if (barObj.pattern !== undefined) {
        if (typeof barObj.pattern !== 'string' || !VALID_PATTERNS.has(barObj.pattern as LeftHandPattern)) {
          return {
            ok: false,
            error: `Bar #${bIdx + 1} in "${secName}" has invalid "pattern": "${String(barObj.pattern)}". Allowed: block, alberti, ballad-arpeggio, waltz, cinematic-roll.`,
          };
        }
        pattern = barObj.pattern as LeftHandPattern;
      }

      // Optional right-hand melody array (backward compatible)
      let melody: MelodyNote[] | undefined;
      if (barObj.melody !== undefined) {
        if (!Array.isArray(barObj.melody)) {
          return {
            ok: false,
            error: `Bar #${bIdx + 1} in "${secName}" has invalid "melody" (must be an array of { note, beats }).`,
          };
        }
        const validatedMelody: MelodyNote[] = [];
        for (let mIdx = 0; mIdx < barObj.melody.length; mIdx++) {
          const rawNote = barObj.melody[mIdx];
          if (!rawNote || typeof rawNote !== 'object' || Array.isArray(rawNote)) {
            return {
              ok: false,
              error: `Melody entry #${mIdx + 1} in Bar #${bIdx + 1} ("${secName}") must be an object.`,
            };
          }
          const mObj = rawNote as Record<string, unknown>;
          if (typeof mObj.note !== 'string' || !isValidMelodyNoteToken(mObj.note)) {
            return {
              ok: false,
              error: `Melody entry #${mIdx + 1} in Bar #${bIdx + 1} ("${secName}") has invalid "note": "${String(mObj.note)}". Expected pitch like "C5" or "rest".`,
            };
          }
          if (
            typeof mObj.beats !== 'number' ||
            !Number.isFinite(mObj.beats) ||
            mObj.beats <= 0 ||
            mObj.beats > 16
          ) {
            return {
              ok: false,
              error: `Melody entry #${mIdx + 1} in Bar #${bIdx + 1} ("${secName}") has invalid "beats" (must be a positive number up to 16).`,
            };
          }
          const cleanedNote =
            mObj.note.trim().toLowerCase() === 'rest'
              ? 'rest'
              : mObj.note.trim().replace('♯', '#').replace('♭', 'b');
          const normalizedPitch =
            cleanedNote === 'rest'
              ? 'rest'
              : cleanedNote[0].toUpperCase() + cleanedNote.slice(1);
          validatedMelody.push({
            note: normalizedPitch,
            beats: Math.round(mObj.beats * 4) / 4,
          });
        }
        melody = validatedMelody;
      }

      // Optional exact polyphonic MIDI notes array (backward compatible)
      let notes: BarNote[] | undefined;
      if (barObj.notes !== undefined) {
        if (!Array.isArray(barObj.notes)) {
          return {
            ok: false,
            error: `Bar #${bIdx + 1} in "${secName}" has invalid "notes" (must be an array of polyphonic note objects).`,
          };
        }
        const validatedNotes: BarNote[] = [];
        for (let nIdx = 0; nIdx < barObj.notes.length; nIdx++) {
          const rawNote = barObj.notes[nIdx];
          if (!rawNote || typeof rawNote !== 'object' || Array.isArray(rawNote)) {
            return {
              ok: false,
              error: `Note #${nIdx + 1} in Bar #${bIdx + 1} ("${secName}") must be an object.`,
            };
          }
          const nObj = rawNote as Record<string, unknown>;
          if (typeof nObj.pitch !== 'string' || noteNameToMidi(nObj.pitch) === null) {
            return {
              ok: false,
              error: `Note #${nIdx + 1} in Bar #${bIdx + 1} ("${secName}") has invalid "pitch": "${String(nObj.pitch)}". Expected pitch like "F#5" or "C3".`,
            };
          }
          if (
            typeof nObj.startBeat !== 'number' ||
            !Number.isFinite(nObj.startBeat) ||
            nObj.startBeat < 0 ||
            nObj.startBeat > 16
          ) {
            return {
              ok: false,
              error: `Note #${nIdx + 1} in Bar #${bIdx + 1} ("${secName}") has invalid "startBeat" (must be a non-negative number).`,
            };
          }
          if (
            typeof nObj.durationBeats !== 'number' ||
            !Number.isFinite(nObj.durationBeats) ||
            nObj.durationBeats <= 0 ||
            nObj.durationBeats > 32
          ) {
            return {
              ok: false,
              error: `Note #${nIdx + 1} in Bar #${bIdx + 1} ("${secName}") has invalid "durationBeats" (must be a positive number).`,
            };
          }
          if (
            typeof nObj.velocity !== 'number' ||
            !Number.isFinite(nObj.velocity) ||
            nObj.velocity < 0 ||
            nObj.velocity > 1
          ) {
            return {
              ok: false,
              error: `Note #${nIdx + 1} in Bar #${bIdx + 1} ("${secName}") has invalid "velocity" (must be between 0 and 1).`,
            };
          }
          if (nObj.hand !== 'right' && nObj.hand !== 'left') {
            return {
              ok: false,
              error: `Note #${nIdx + 1} in Bar #${bIdx + 1} ("${secName}") has invalid "hand": "${String(nObj.hand)}". Expected "right" or "left".`,
            };
          }

          const cleanedPitch = nObj.pitch.trim().replace('♯', '#').replace('♭', 'b');
          const normalizedPitch = cleanedPitch[0].toUpperCase() + cleanedPitch.slice(1);
          validatedNotes.push({
            pitch: normalizedPitch,
            startBeat: Math.round(nObj.startBeat * 100) / 100,
            durationBeats: Math.round(nObj.durationBeats * 100) / 100,
            velocity: Math.round(nObj.velocity * 100) / 100,
            hand: nObj.hand,
          });
        }
        notes = validatedNotes;
      }

      let barId =
        typeof barObj.id === 'string' && barObj.id.trim().length > 0 ? barObj.id.trim() : createId('bar');
      if (seenBarIds.has(barId)) {
        barId = createId('bar');
      }
      seenBarIds.add(barId);

      const barRecord: Bar = {
        id: barId,
        chord: trimmedChord,
        voicing: barObj.voicing as VoicingType,
        beats: Math.round(barObj.beats * 2) / 2,
      };
      if (pattern !== undefined) {
        barRecord.pattern = pattern;
      }
      if (melody !== undefined) {
        barRecord.melody = melody;
      }
      if (notes !== undefined) {
        barRecord.notes = notes;
      }

      validatedBars.push(barRecord);
    }

    validatedSections.push({
      id: secId,
      name: secName,
      bars: validatedBars,
    });
  }

  return {
    ok: true,
    data: {
      version: obj.version.trim(),
      title,
      key,
      mode,
      bpm: Math.round(obj.bpm),
      timeSignature: obj.timeSignature as TimeSignatureType,
      sections: validatedSections,
    },
  };
}

export function slugifyTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'untitled-arrangement';
}

export function serializeArrangement(arrangement: Arrangement): string {
  return JSON.stringify(arrangement, null, 2);
}

export function downloadArrangementJson(arrangement: Arrangement): string {
  const filename = `${slugifyTitle(arrangement.title)}.json`;
  const content = serializeArrangement(arrangement);
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return filename;
}
