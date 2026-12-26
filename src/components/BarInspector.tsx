import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Minus,
  Music2,
  Piano,
  Plus,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  COMMON_EXTENSIONS,
  DEFAULT_LEFT_HAND_PATTERN,
  LEFT_HAND_PATTERN_OPTIONS,
  VOICING_OPTIONS,
  type Bar,
  type BarNote,
  type LeftHandPattern,
  type MelodyNote,
  type ModeType,
} from '../types/arrangement';
import {
  applyExtensionToChord,
  getMelodyPitchOptions,
  isValidChordSymbol,
  keyUsesSharps,
  midiToNoteName,
  noteNameToMidi,
  parseChordSymbol,
} from '../lib/musicTheory';

interface BarInspectorProps {
  bar: Bar;
  sectionName: string;
  barNumber: number;
  songKey: string;
  mode: ModeType;
  pianoClickEntry: boolean;
  selectedMelodyIndex: number | null;
  onSelectMelodyIndex: (index: number | null) => void;
  onTogglePianoClickEntry: () => void;
  onUpdateBar: (
    updates: Partial<Pick<Bar, 'chord' | 'voicing' | 'beats' | 'pattern' | 'melody' | 'notes'>>
  ) => void;
  onAuditionBar: (barOverride?: Bar) => void;
  onAuditionNote: (noteName: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

const QUICK_BEATS = [1, 2, 3, 4, 6, 8];
const MELODY_DURATIONS = [0.5, 1, 1.5, 2, 3, 4];

export const BarInspector: React.FC<BarInspectorProps> = ({
  bar,
  sectionName,
  barNumber,
  songKey,
  mode,
  pianoClickEntry,
  selectedMelodyIndex,
  onSelectMelodyIndex,
  onTogglePianoClickEntry,
  onUpdateBar,
  onAuditionBar,
  onAuditionNote,
  onDuplicate,
  onDelete,
  onClose,
}) => {
  const [chordDraft, setChordDraft] = useState(bar.chord);

  useEffect(() => {
    setChordDraft(bar.chord);
  }, [bar.id, bar.chord]);

  const trimmed = chordDraft.trim();
  const valid = trimmed.length > 0 && isValidChordSymbol(trimmed);
  const currentPattern: LeftHandPattern = bar.pattern ?? DEFAULT_LEFT_HAND_PATTERN;
  const melody = bar.melody ?? [];

  const totalMelodyBeats = useMemo(
    () => melody.reduce((sum, item) => sum + item.beats, 0),
    [melody]
  );

  const pitchOptions = useMemo(() => getMelodyPitchOptions(songKey, mode), [songKey, mode]);

  const activeChipIndex =
    selectedMelodyIndex !== null && selectedMelodyIndex >= 0 && selectedMelodyIndex < melody.length
      ? selectedMelodyIndex
      : null;
  const activeChip = activeChipIndex !== null ? melody[activeChipIndex] : null;

  const commitChord = (nextSymbol: string) => {
    const clean = nextSymbol.trim();
    if (clean && isValidChordSymbol(clean)) {
      onUpdateBar({ chord: clean });
      onAuditionBar({ ...bar, chord: clean });
    }
  };

  const getSuggestedNextMelodyPitch = (): string => {
    const parsed = parseChordSymbol(bar.chord);
    const useSharps = keyUsesSharps(songKey, mode);
    // Suggest the chord's 3rd or root in octave 5 for lyrical melodic entry
    const interval = parsed.intervals[1] ?? 0;
    const midi = 72 + ((parsed.rootPc + interval) % 12);
    return midiToNoteName(Math.min(81, midi), useSharps);
  };

  const handleAddMelodyNote = (isRest: boolean) => {
    const remaining = Math.max(0.5, bar.beats - totalMelodyBeats);
    const defaultBeats = remaining >= 1 ? 1 : 0.5;
    const nextNote: MelodyNote = {
      note: isRest ? 'rest' : getSuggestedNextMelodyPitch(),
      beats: defaultBeats,
    };
    const nextMelody = [...melody, nextNote];
    onUpdateBar({ melody: nextMelody });
    onSelectMelodyIndex(nextMelody.length - 1);
    if (!isRest) {
      onAuditionNote(nextNote.note);
    }
  };

  const handleUpdateMelodyItem = (index: number, updates: Partial<MelodyNote>) => {
    const nextMelody = melody.map((item, idx) =>
      idx === index ? { ...item, ...updates } : item
    );
    onUpdateBar({ melody: nextMelody });
    if (updates.note && updates.note !== 'rest') {
      onAuditionNote(updates.note);
    }
  };

  const handleNudgePitch = (index: number, semitones: number) => {
    const target = melody[index];
    if (!target || target.note.toLowerCase() === 'rest') return;
    const currentMidi = noteNameToMidi(target.note);
    if (currentMidi === null) return;
    const nextMidi = Math.max(48, Math.min(88, currentMidi + semitones));
    const nextPitch = midiToNoteName(nextMidi, keyUsesSharps(songKey, mode));
    handleUpdateMelodyItem(index, { note: nextPitch });
  };

  const handleMoveMelodyItem = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= melody.length) return;
    const nextMelody = [...melody];
    const [moved] = nextMelody.splice(index, 1);
    nextMelody.splice(targetIdx, 0, moved);
    onUpdateBar({ melody: nextMelody });
    onSelectMelodyIndex(targetIdx);
  };

  const handleDeleteMelodyItem = (index: number) => {
    const nextMelody = melody.filter((_, idx) => idx !== index);
    onUpdateBar({ melody: nextMelody.length > 0 ? nextMelody : undefined });
    if (nextMelody.length === 0) {
      onSelectMelodyIndex(null);
    } else {
      onSelectMelodyIndex(Math.min(index, nextMelody.length - 1));
    }
  };

  // Polyphonic MIDI bar.notes handlers
  const polyNotes: BarNote[] = bar.notes ?? [];
  const hasPolyNotes = polyNotes.length > 0;

  const handleUpdatePolyNote = (index: number, updates: Partial<BarNote>) => {
    const nextNotes = polyNotes
      .map((item, idx) => (idx === index ? { ...item, ...updates } : item))
      .sort((a, b) => a.startBeat - b.startBeat);
    onUpdateBar({ notes: nextNotes });
    if (updates.pitch && noteNameToMidi(updates.pitch) !== null) {
      onAuditionNote(updates.pitch);
    }
  };

  const handleDeletePolyNote = (index: number) => {
    const nextNotes = polyNotes.filter((_, idx) => idx !== index);
    onUpdateBar({ notes: nextNotes.length > 0 ? nextNotes : undefined });
  };

  const handleAddPolyNote = () => {
    const pitch = getSuggestedNextMelodyPitch();
    const nextNote: BarNote = {
      pitch,
      startBeat: 0,
      durationBeats: 1,
      velocity: 0.78,
      hand: 'right',
    };
    const nextNotes = [...polyNotes, nextNote].sort((a, b) => a.startBeat - b.startBeat);
    onUpdateBar({ notes: nextNotes });
    onAuditionNote(pitch);
  };

  const handleClearPolyNotesToChordMode = () => {
    onUpdateBar({ notes: undefined });
  };

  return (
    <div className="mt-3 rounded-lg border border-amber-500/35 bg-zinc-950 p-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-display font-semibold text-zinc-100">Bar Inspector</span>
          <span className="text-zinc-600" aria-hidden="true">
            ·
          </span>
          <span className="text-zinc-400">
            {sectionName} / Bar {barNumber}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAuditionBar(bar)}
            className="flex h-7 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-amber-500/50 hover:text-amber-300 whitespace-nowrap"
          >
            <Volume2 className="h-3.5 w-3.5 text-amber-400" />
            <span>Audition Bar</span>
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="flex h-7 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-800 whitespace-nowrap"
          >
            <Copy className="h-3.5 w-3.5 text-zinc-400" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="flex h-7 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 text-xs font-medium text-red-400 transition-colors hover:border-red-500/40 hover:bg-red-500/10 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="ml-1 flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Row 1: Chord, Voicing & Duration */}
      <div className="mt-3.5 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Chord Symbol + Quick Extensions */}
        <div className="lg:col-span-4">
          <label
            htmlFor={`chord-input-${bar.id}`}
            className="mb-1.5 block text-xs font-medium text-zinc-400"
          >
            Chord Symbol
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id={`chord-input-${bar.id}`}
              type="text"
              value={chordDraft}
              onChange={(e) => {
                setChordDraft(e.target.value);
                const val = e.target.value.trim();
                if (val && isValidChordSymbol(val)) {
                  onUpdateBar({ chord: val });
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && valid) {
                  commitChord(chordDraft);
                }
              }}
              className={`h-9 min-w-0 flex-1 rounded-md border bg-zinc-900 px-3 font-mono text-sm font-semibold text-zinc-100 focus:outline-none ${
                valid
                  ? 'border-zinc-700 focus:border-amber-500/70'
                  : 'border-red-500/70 focus:border-red-500'
              }`}
            />
          </div>
          {!valid && (
            <p className="mt-1 text-xs text-red-400">
              Enter a valid chord symbol (e.g. Am7, Fmaj7, G/B).
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-1">
            {COMMON_EXTENSIONS.map((ext) => (
              <button
                key={ext}
                type="button"
                onClick={() => {
                  const next = applyExtensionToChord(bar.chord, ext);
                  setChordDraft(next);
                  commitChord(next);
                }}
                className="h-6 rounded border border-zinc-800 bg-zinc-900 px-2 font-mono text-[11px] text-zinc-300 transition-colors hover:border-amber-500/50 hover:text-amber-300"
              >
                +{ext}
              </button>
            ))}
          </div>
        </div>

        {/* Left-Hand Style Selector */}
        <div className="lg:col-span-5">
          <span className="mb-1.5 block text-xs font-medium text-zinc-400">
            Left-Hand Style (Octaves 2–3)
          </span>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
            {LEFT_HAND_PATTERN_OPTIONS.map((opt) => {
              const active = currentPattern === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onUpdateBar({ pattern: opt.value });
                    onAuditionBar({ ...bar, pattern: opt.value });
                  }}
                  title={opt.description}
                  className={`flex h-9 items-center justify-center rounded-md border px-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-sky-400/70 bg-sky-500/15 text-sky-300'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-zinc-500">
            {LEFT_HAND_PATTERN_OPTIONS.find((p) => p.value === currentPattern)?.description}
          </p>
        </div>

        {/* Beats / Duration */}
        <div className="lg:col-span-3">
          <span className="mb-1.5 block text-xs font-medium text-zinc-400">Duration (Beats)</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateBar({ beats: Math.max(1, bar.beats - 1) })}
              disabled={bar.beats <= 1}
              aria-label="Decrease beats"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-40"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <div className="flex h-9 flex-1 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 font-mono text-sm font-semibold text-zinc-100 tabular-nums">
              {bar.beats}
            </div>
            <button
              type="button"
              onClick={() => onUpdateBar({ beats: Math.min(16, bar.beats + 1) })}
              disabled={bar.beats >= 16}
              aria-label="Increase beats"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {QUICK_BEATS.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => onUpdateBar({ beats: b })}
                className={`h-6 min-w-[26px] rounded border font-mono text-[11px] tabular-nums transition-colors ${
                  bar.beats === b
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Exact Polyphonic MIDI Note List OR Standard Voicing + Melody Editor */}
      {hasPolyNotes ? (
        <div className="mt-4 border-t border-zinc-800/80 pt-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Music2 className="h-3.5 w-3.5 text-sky-400" />
              <span className="font-display font-semibold text-zinc-100">
                Exact Polyphonic MIDI Notes
              </span>
              <span className="text-zinc-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                {polyNotes.length} {polyNotes.length === 1 ? 'note' : 'notes'}
              </span>
              <span className="text-zinc-600" aria-hidden="true">
                ·
              </span>
              <span className="text-[11px] text-zinc-500">
                Overrides chord pattern during playback
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleAddPolyNote}
                className="flex h-7 items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 text-xs font-medium text-zinc-200 hover:border-amber-500/50 hover:text-amber-300 whitespace-nowrap"
              >
                <Plus className="h-3 w-3 text-amber-400" />
                <span>Add Note</span>
              </button>
              <button
                type="button"
                onClick={handleClearPolyNotesToChordMode}
                className="flex h-7 items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 text-xs font-medium text-amber-200 transition-colors hover:border-amber-400/70 hover:bg-amber-500/20 whitespace-nowrap"
              >
                <span>Clear MIDI Notes (Use Chord Mode)</span>
              </button>
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto rounded-md border border-zinc-800 bg-zinc-900/60">
            <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
              <thead className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950 text-[11px] text-zinc-500">
                <tr>
                  <th className="px-2.5 py-1.5 font-medium">Hand</th>
                  <th className="px-2.5 py-1.5 font-medium">Pitch</th>
                  <th className="px-2.5 py-1.5 font-medium">Start (beat)</th>
                  <th className="px-2.5 py-1.5 font-medium">Duration</th>
                  <th className="px-2.5 py-1.5 font-medium">Vel</th>
                  <th className="px-2.5 py-1.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {polyNotes.map((note, idx) => (
                  <tr
                    key={`${idx}-${note.pitch}-${note.startBeat}-${note.hand}`}
                    className="hover:bg-zinc-800/40"
                  >
                    <td className="px-2.5 py-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdatePolyNote(idx, {
                            hand: note.hand === 'right' ? 'left' : 'right',
                          })
                        }
                        title="Toggle Right / Left hand"
                        className={`h-6 rounded border px-2 text-[11px] font-semibold transition-colors ${
                          note.hand === 'right'
                            ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                            : 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                        }`}
                      >
                        {note.hand === 'right' ? 'RH' : 'LH'}
                      </button>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <input
                        type="text"
                        defaultValue={note.pitch}
                        key={`${bar.id}-${idx}-${note.pitch}`}
                        aria-label={`Pitch for note ${idx + 1}`}
                        onBlur={(e) => {
                          const val = e.target.value.trim().replace('♯', '#').replace('♭', 'b');
                          if (noteNameToMidi(val) !== null) {
                            const normalized = val[0].toUpperCase() + val.slice(1);
                            if (normalized !== note.pitch) {
                              handleUpdatePolyNote(idx, { pitch: normalized });
                            }
                          } else {
                            e.target.value = note.pitch;
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        className="h-6 w-16 rounded border border-zinc-800 bg-zinc-950 px-1.5 text-xs font-semibold text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                      />
                    </td>
                    <td className="px-2.5 py-1.5">
                      <input
                        type="number"
                        step={0.25}
                        min={0}
                        max={Math.max(0, bar.beats - 0.25)}
                        value={note.startBeat}
                        aria-label={`Start beat for note ${idx + 1}`}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v) && v >= 0 && v < bar.beats) {
                            handleUpdatePolyNote(idx, { startBeat: Math.round(v * 100) / 100 });
                          }
                        }}
                        className="h-6 w-16 rounded border border-zinc-800 bg-zinc-950 px-1.5 text-xs text-zinc-200 focus:border-amber-500/60 focus:outline-none"
                      />
                    </td>
                    <td className="px-2.5 py-1.5">
                      <input
                        type="number"
                        step={0.25}
                        min={0.25}
                        max={16}
                        value={note.durationBeats}
                        aria-label={`Duration beats for note ${idx + 1}`}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v) && v >= 0.25 && v <= 16) {
                            handleUpdatePolyNote(idx, { durationBeats: Math.round(v * 100) / 100 });
                          }
                        }}
                        className="h-6 w-16 rounded border border-zinc-800 bg-zinc-950 px-1.5 text-xs text-zinc-200 focus:border-amber-500/60 focus:outline-none"
                      />
                    </td>
                    <td className="px-2.5 py-1.5">
                      <input
                        type="number"
                        step={0.05}
                        min={0.1}
                        max={1}
                        value={note.velocity}
                        aria-label={`Velocity for note ${idx + 1}`}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v) && v >= 0.05 && v <= 1) {
                            handleUpdatePolyNote(idx, { velocity: Math.round(v * 100) / 100 });
                          }
                        }}
                        className="h-6 w-14 rounded border border-zinc-800 bg-zinc-950 px-1.5 text-xs text-zinc-200 focus:border-amber-500/60 focus:outline-none"
                      />
                    </td>
                    <td className="px-2.5 py-1.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onAuditionNote(note.pitch)}
                          title={`Hear ${note.pitch}`}
                          aria-label={`Hear ${note.pitch}`}
                          className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-amber-300"
                        >
                          <Volume2 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePolyNote(idx)}
                          title="Delete note"
                          aria-label={`Delete note ${note.pitch}`}
                          className="flex h-6 w-6 items-center justify-center rounded text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-zinc-800/80 pt-4 lg:grid-cols-12">
          {/* Compact Chord Voicing */}
          <div className="lg:col-span-4">
            <span className="mb-1.5 block text-xs font-medium text-zinc-400">
              Chord Voicing (Block Mode)
            </span>
            <div className="grid grid-cols-5 gap-1">
              {VOICING_OPTIONS.map((opt) => {
                const active = bar.voicing === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onUpdateBar({ voicing: opt.value });
                      onAuditionBar({ ...bar, voicing: opt.value });
                    }}
                    title={opt.description}
                    className={`flex h-8 items-center justify-center rounded-md border px-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500">
              Applied when Left-Hand Style is set to Block Chords.
            </p>
          </div>

          {/* Right-Hand Melody Editor */}
          <div className="lg:col-span-8">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Music2 className="h-3.5 w-3.5 text-amber-400" />
                <span className="text-xs font-medium text-zinc-200">
                  Right-Hand Melody (Octaves 4–5)
                </span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    totalMelodyBeats > bar.beats
                      ? 'text-red-400'
                      : totalMelodyBeats === bar.beats
                        ? 'text-amber-400'
                        : 'text-zinc-500'
                  }`}
                >
                  {totalMelodyBeats} / {bar.beats} beats
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onTogglePianoClickEntry}
                  aria-pressed={pianoClickEntry}
                  title="Click keys on the bottom piano keyboard to insert or edit melody notes"
                  className={`flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    pianoClickEntry
                      ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
                  }`}
                >
                  <Piano className="h-3.5 w-3.5" />
                  <span>{pianoClickEntry ? 'Piano Entry: On' : 'Piano Entry'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleAddMelodyNote(false)}
                  className="flex h-7 items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 text-xs font-medium text-zinc-200 hover:border-amber-500/50 hover:text-amber-300 whitespace-nowrap"
                >
                  <Plus className="h-3 w-3 text-amber-400" />
                  <span>Note</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleAddMelodyNote(true)}
                  className="flex h-7 items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 whitespace-nowrap"
                >
                  <Plus className="h-3 w-3 text-zinc-400" />
                  <span>Rest</span>
                </button>

                {melody.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateBar({ melody: undefined });
                      onSelectMelodyIndex(null);
                    }}
                    className="h-7 rounded-md px-2 text-xs text-zinc-500 hover:bg-zinc-900 hover:text-red-400 whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Interactive Melody Note Chips */}
            {melody.length === 0 ? (
              <div className="flex items-center justify-between rounded-md border border-dashed border-zinc-800 bg-zinc-900/40 px-3 py-2.5 text-xs text-zinc-500">
                <span>
                  {pianoClickEntry
                    ? 'Piano Entry active — click keys on the piano strip below to add melody notes.'
                    : 'No right-hand melody notes yet. Click "+ Note" or enable Piano Entry.'}
                </span>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {melody.map((item, idx) => {
                    const isRest = item.note.toLowerCase() === 'rest';
                    const isActive = activeChipIndex === idx;
                    return (
                      <button
                        key={`${idx}-${item.note}-${item.beats}`}
                        type="button"
                        onClick={() => {
                          const nextIdx = isActive ? null : idx;
                          onSelectMelodyIndex(nextIdx);
                          if (!isRest) {
                            onAuditionNote(item.note);
                          }
                        }}
                        className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 font-mono text-xs transition-colors whitespace-nowrap ${
                          isActive
                            ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                            : isRest
                              ? 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                              : 'border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-amber-500/50 hover:text-amber-200'
                        }`}
                      >
                        <span className="font-semibold">{isRest ? 'Rest' : item.note}</span>
                        <span className="text-[11px] text-zinc-400 tabular-nums">
                          {item.beats}b
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Focused Chip Inline Controls */}
                {activeChip && activeChipIndex !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-zinc-800 bg-zinc-900/80 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                        Step {activeChipIndex + 1}
                      </span>

                      <select
                        aria-label="Melody note pitch"
                        value={activeChip.note}
                        onChange={(e) =>
                          handleUpdateMelodyItem(activeChipIndex, { note: e.target.value })
                        }
                        className="h-7 rounded border border-zinc-700 bg-zinc-950 px-2 font-mono text-xs font-semibold text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                      >
                        <option value="rest">Rest</option>
                        {!pitchOptions.includes(activeChip.note) &&
                          activeChip.note.toLowerCase() !== 'rest' && (
                            <option value={activeChip.note}>{activeChip.note}</option>
                          )}
                        {pitchOptions.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>

                      {activeChip.note.toLowerCase() !== 'rest' && (
                        <div className="flex items-center rounded border border-zinc-800 bg-zinc-950">
                          <button
                            type="button"
                            onClick={() => handleNudgePitch(activeChipIndex, -1)}
                            title="Lower by 1 semitone"
                            className="h-7 px-1.5 font-mono text-xs text-zinc-300 hover:bg-zinc-800 hover:text-amber-300"
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNudgePitch(activeChipIndex, 1)}
                            title="Raise by 1 semitone"
                            className="h-7 border-l border-zinc-800 px-1.5 font-mono text-xs text-zinc-300 hover:bg-zinc-800 hover:text-amber-300"
                          >
                            +1
                          </button>
                        </div>
                      )}

                      <div className="flex items-center gap-1">
                        {MELODY_DURATIONS.map((dur) => (
                          <button
                            key={dur}
                            type="button"
                            onClick={() => handleUpdateMelodyItem(activeChipIndex, { beats: dur })}
                            className={`h-7 min-w-[28px] rounded border px-1.5 font-mono text-[11px] tabular-nums transition-colors ${
                              activeChip.beats === dur
                                ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                                : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                            }`}
                          >
                            {dur}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMoveMelodyItem(activeChipIndex, -1)}
                        disabled={activeChipIndex === 0}
                        aria-label="Move note earlier"
                        title="Move earlier"
                        className="flex h-7 w-7 items-center justify-center rounded border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-100 disabled:opacity-35"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveMelodyItem(activeChipIndex, 1)}
                        disabled={activeChipIndex === melody.length - 1}
                        aria-label="Move note later"
                        title="Move later"
                        className="flex h-7 w-7 items-center justify-center rounded border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-100 disabled:opacity-35"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMelodyItem(activeChipIndex)}
                        aria-label="Remove melody note"
                        title="Remove note"
                        className="flex h-7 w-7 items-center justify-center rounded border border-zinc-800 bg-zinc-950 text-red-400 hover:border-red-500/40 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
