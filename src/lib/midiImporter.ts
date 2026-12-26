import { Midi } from '@tonejs/midi';
import {
  DEFAULT_LEFT_HAND_PATTERN,
  type Arrangement,
  type Bar,
  type BarNote,
  type ModeType,
  type Section,
  type TimeSignatureType,
} from '../types/arrangement';
import { createId } from './demoSong';
import {
  estimateChordFromWeightedMidis,
  keyUsesSharps,
  midiToNoteName,
  normalizeKeyName,
} from './musicTheory';

export type MidiImportResult =
  | {
      ok: true;
      arrangement: Arrangement;
      stats: { noteCount: number; barCount: number; sectionCount: number };
    }
  | { ok: false; error: string };

function deriveTitle(midi: Midi, filename: string): string {
  const fromFile = filename
    .replace(/\.(mid|midi)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  const fromHeader = (midi.name || midi.header.name || '').trim();
  return fromHeader || fromFile || 'Imported MIDI Song';
}

function mapTimeSignature(raw?: number[]): {
  timeSignature: TimeSignatureType;
  barBeats: number;
  ticksPerBeatScale: number; // multiplier applied to header.ppq to get 1 beat in our schema
} {
  if (raw && raw.length >= 2) {
    const [num, den] = raw;
    if (num === 3 && den === 4) {
      return { timeSignature: '3/4', barBeats: 3, ticksPerBeatScale: 1 };
    }
    if (num === 6 && den === 8) {
      return { timeSignature: '6/8', barBeats: 6, ticksPerBeatScale: 0.5 };
    }
  }
  return { timeSignature: '4/4', barBeats: 4, ticksPerBeatScale: 1 };
}

function parseKeySignature(midi: Midi): { key: string; mode: ModeType } {
  const ks = midi.header.keySignatures?.[0];
  if (ks && typeof ks.key === 'string') {
    const mode: ModeType = ks.scale === 'minor' ? 'minor' : 'major';
    const key = normalizeKeyName(ks.key);
    return { key, mode };
  }
  return { key: 'C', mode: 'major' };
}

/**
 * Parses a standard MIDI (.mid / .midi) ArrayBuffer into our exact Arrangement JSON schema,
 * skipping percussion, merging melodic tracks, splitting hands at C4, quantizing to 1/16th notes,
 * slicing into bars grouped into 8-bar sections, and estimating chord labels from left-hand harmony.
 */
export function parseMidiToArrangement(
  arrayBuffer: ArrayBuffer,
  filename: string
): MidiImportResult {
  let midi: Midi;
  try {
    midi = new Midi(arrayBuffer);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Unrecognized MIDI binary format';
    return { ok: false, error: `Could not parse MIDI file: ${detail}` };
  }

  const ppq = midi.header.ppq > 0 ? midi.header.ppq : 480;
  const rawBpm = midi.header.tempos?.[0]?.bpm;
  const bpm =
    typeof rawBpm === 'number' && Number.isFinite(rawBpm)
      ? Math.max(40, Math.min(220, Math.round(rawBpm)))
      : 110;

  const { timeSignature, barBeats, ticksPerBeatScale } = mapTimeSignature(
    midi.header.timeSignatures?.[0]?.timeSignature
  );
  const { key, mode } = parseKeySignature(midi);
  const useSharps = keyUsesSharps(key, mode);

  const ticksPerBeat = ppq * ticksPerBeatScale;
  // Fine 1/16th-note quantization grid: 0.25 quarter-beats in 4/4 & 3/4, or 0.5 eighth-beats in 6/8
  const quantStepBeats = timeSignature === '6/8' ? 0.5 : 0.25;

  // Filter out percussion tracks (GM channel 10 -> index 9, or percussion program)
  const melodicTracks = midi.tracks.filter(
    (track) => track.notes.length > 0 && track.channel !== 9 && !track.instrument?.percussion
  );

  if (melodicTracks.length === 0) {
    return {
      ok: false,
      error: 'This MIDI file contains no playable melodic notes (only empty or percussion tracks).',
    };
  }

  interface ExtractedNote {
    midiNum: number;
    startBeatAbs: number;
    durationBeats: number;
    velocity: number;
    hand: 'right' | 'left';
  }

  const rawExtracted: ExtractedNote[] = [];

  for (const track of melodicTracks) {
    for (const note of track.notes) {
      if (note.midi < 21 || note.midi > 108) continue;
      const rawStartBeat = note.ticks / ticksPerBeat;
      const rawDurationBeats = Math.max(0.05, note.durationTicks / ticksPerBeat);

      // Quantize onto 1/16th-note grid
      const quantizedStart = Math.max(
        0,
        Math.round(rawStartBeat / quantStepBeats) * quantStepBeats
      );
      const quantizedDur = Math.max(
        quantStepBeats,
        Math.round(rawDurationBeats / quantStepBeats) * quantStepBeats
      );

      // Split merged melodic notes cleanly at Middle C (C4 = MIDI 60)
      const hand: 'right' | 'left' = note.midi >= 60 ? 'right' : 'left';
      const velocity = Math.max(0.15, Math.min(1, Number((note.velocity || 0.72).toFixed(2))));

      rawExtracted.push({
        midiNum: note.midi,
        startBeatAbs: Math.round(quantizedStart * 100) / 100,
        durationBeats: Math.round(quantizedDur * 100) / 100,
        velocity,
        hand,
      });
    }
  }

  if (rawExtracted.length === 0) {
    return {
      ok: false,
      error: 'No piano-range notes (A0–C8) were found in this MIDI file.',
    };
  }

  // Trim whole leading empty bars so imported pieces start cleanly on Bar 1
  const earliestBeat = rawExtracted.reduce((min, n) => Math.min(min, n.startBeatAbs), Infinity);
  const leadingEmptyBars = Math.floor(earliestBeat / barBeats);
  const beatShift = leadingEmptyBars > 0 ? leadingEmptyBars * barBeats : 0;

  // Group notes into bars and deduplicate simultaneous identical pitches at the same quantized onset
  const barBuckets = new Map<number, ExtractedNote[]>();
  const dedupeKeys = new Set<string>();
  let maxBarIndex = 0;

  for (const note of rawExtracted) {
    const shiftedStart = Math.max(0, Math.round((note.startBeatAbs - beatShift) * 100) / 100);
    const barIdx = Math.floor(shiftedStart / barBeats);
    const localStart = Math.round((shiftedStart - barIdx * barBeats) * 100) / 100;

    // Avoid floating edge where localStart equals barBeats
    const finalBarIdx = localStart >= barBeats ? barIdx + 1 : barIdx;
    const finalLocalStart = localStart >= barBeats ? 0 : localStart;

    const dedupeId = `${finalBarIdx}:${finalLocalStart}:${note.midiNum}`;
    if (dedupeKeys.has(dedupeId)) continue;
    dedupeKeys.add(dedupeId);

    if (finalBarIdx > maxBarIndex) {
      maxBarIndex = finalBarIdx;
    }

    const bucket = barBuckets.get(finalBarIdx) ?? [];
    // Cap duration gently so each bar remains self-contained when dragged/reordered
    const cappedDuration = Math.min(note.durationBeats, barBeats * 1.5);
    bucket.push({
      ...note,
      startBeatAbs: finalLocalStart,
      durationBeats: Math.round(cappedDuration * 100) / 100,
    });
    barBuckets.set(finalBarIdx, bucket);
  }

  // Cap extremely long MIDI files gracefully to keep browser UI responsive (max 128 bars)
  const totalBars = Math.min(maxBarIndex + 1, 128);
  const tonicFallback = mode === 'minor' ? `${key}m` : key;
  let lastEstimatedChord = tonicFallback;
  let totalKeptNotes = 0;

  const allBars: Bar[] = [];

  for (let b = 0; b < totalBars; b++) {
    const bucket = (barBuckets.get(b) ?? []).sort(
      (a, c) => a.startBeatAbs - c.startBeatAbs || a.midiNum - c.midiNum
    );

    const barNotes: BarNote[] = bucket.map((n) => ({
      pitch: midiToNoteName(n.midiNum, useSharps),
      startBeat: n.startBeatAbs,
      durationBeats: n.durationBeats,
      velocity: n.velocity,
      hand: n.hand,
    }));

    totalKeptNotes += barNotes.length;

    // Estimate chord from left-hand notes first; fall back to all notes in bar if LH is silent
    const lhWeighted = bucket
      .filter((n) => n.hand === 'left')
      .map((n) => ({ midi: n.midiNum, weight: n.durationBeats * (n.startBeatAbs === 0 ? 1.5 : 1) }));
    const allWeighted = bucket.map((n) => ({
      midi: n.midiNum,
      weight: n.durationBeats * (n.startBeatAbs === 0 ? 1.4 : 1),
    }));

    const estimatedChord = estimateChordFromWeightedMidis(
      lhWeighted.length > 0 ? lhWeighted : allWeighted,
      key,
      mode,
      lastEstimatedChord
    );
    lastEstimatedChord = estimatedChord;

    allBars.push({
      id: createId('bar'),
      chord: estimatedChord,
      voicing: 'open',
      beats: barBeats,
      pattern: DEFAULT_LEFT_HAND_PATTERN,
      notes: barNotes,
    });
  }

  // Group bars into 8-bar sections ("Section 1", "Section 2", ...)
  const BARS_PER_SECTION = 8;
  const sections: Section[] = [];

  for (let i = 0; i < allBars.length; i += BARS_PER_SECTION) {
    const chunk = allBars.slice(i, i + BARS_PER_SECTION);
    const secNumber = sections.length + 1;
    sections.push({
      id: createId('sec'),
      name: `Section ${secNumber}`,
      bars: chunk,
    });
  }

  const arrangement: Arrangement = {
    version: '1.0',
    title: deriveTitle(midi, filename),
    key,
    mode,
    bpm,
    timeSignature,
    sections,
  };

  return {
    ok: true,
    arrangement,
    stats: {
      noteCount: totalKeptNotes,
      barCount: allBars.length,
      sectionCount: sections.length,
    },
  };
}
