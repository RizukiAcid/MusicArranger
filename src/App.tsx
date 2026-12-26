import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  closestCorners,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { GripVertical, Plus } from 'lucide-react';
import {
  DEFAULT_LEFT_HAND_PATTERN,
  SECTION_PRESETS,
  type ActiveHandNotes,
  type Arrangement,
  type Bar,
  type LeftHandPattern,
  type LoopMode,
  type ModeType,
  type PlaybackStatus,
  type SampleLoadState,
  type Section,
  type SectionTypeName,
  type TimeSignatureType,
  type ToastMessage,
  type VoicingType,
} from './types/arrangement';
import { useArrangementHistory } from './hooks/useArrangementHistory';
import { audioEngine } from './lib/audioEngine';
import {
  downloadArrangementJson,
  validateArrangementJson,
} from './lib/arrangementValidation';
import { parseMidiToArrangement } from './lib/midiImporter';
import { createId } from './lib/demoSong';
import {
  getDefaultBeatsForTimeSignature,
  getSemitoneDelta,
  keyUsesSharps,
  midiToNoteName,
  noteNameToMidi,
  transposeBarNotesArray,
  transposeChord,
  transposeMelodyArray,
} from './lib/musicTheory';
import { TopToolbar } from './components/TopToolbar';
import { ChordPalette } from './components/ChordPalette';
import { SectionCard } from './components/SectionCard';
import { JsonModal } from './components/JsonModal';
import { LivePianoStrip } from './components/LivePianoStrip';
import { ToastContainer } from './components/ToastContainer';

type ActiveDragItem =
  | { type: 'palette-chord'; chord: string }
  | { type: 'bar'; bar: Bar; sectionId: string }
  | { type: 'section'; section: Section };

const EMPTY_HANDS: ActiveHandNotes = { leftHand: [], rightHand: [] };

function findBarLocation(
  sections: Section[],
  barId: string
): { sectionIndex: number; barIndex: number } | null {
  for (let s = 0; s < sections.length; s++) {
    const bIdx = sections[s].bars.findIndex((b) => b.id === barId);
    if (bIdx !== -1) {
      return { sectionIndex: s, barIndex: bIdx };
    }
  }
  return null;
}

export default function App() {
  const {
    arrangement,
    canUndo,
    canRedo,
    commit,
    replacePresent,
    pushSnapshot,
    undo,
    redo,
    resetToDemo,
  } = useArrangementHistory();

  // Playback & studio UI state
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('stopped');
  const [loopMode, setLoopMode] = useState<LoopMode>('all');
  const [activeSectionId, setActiveSectionId] = useState<string | null>(
    () => arrangement.sections[0]?.id ?? null
  );
  const [metronomeEnabled, setMetronomeEnabled] = useState(false);
  const [transposeOnKeyChange, setTransposeOnKeyChange] = useState(true);
  const [sampleState, setSampleState] = useState<SampleLoadState>('idle');

  const [playingBarId, setPlayingBarId] = useState<string | null>(null);
  const [activeBeat, setActiveBeat] = useState<number>(0);
  const [activeHandNotes, setActiveHandNotes] = useState<ActiveHandNotes>(EMPTY_HANDS);

  const [selectedBar, setSelectedBar] = useState<{ sectionId: string; barId: string } | null>(null);
  const [selectedMelodyIndex, setSelectedMelodyIndex] = useState<number | null>(null);
  const [pianoClickEntry, setPianoClickEntry] = useState(false);

  const [isJsonModalOpen, setIsJsonModalOpen] = useState(false);
  const [isPianoExpanded, setIsPianoExpanded] = useState(true);
  const [isMobilePaletteOpen, setIsMobilePaletteOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Drag-and-drop transient state
  const [activeDrag, setActiveDrag] = useState<ActiveDragItem | null>(null);
  const [hoveredBarIdForPalette, setHoveredBarIdForPalette] = useState<string | null>(null);
  const preDragSnapshotRef = useRef<Arrangement | null>(null);
  const bpmDragSnapshotRef = useRef<Arrangement | null>(null);
  const auditionVisualTimerRef = useRef<number | null>(null);

  const pushToast = useCallback((type: ToastMessage['type'], title: string, message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, type, title, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleHandNotesUpdate = useCallback((hand: 'left' | 'right', midis: number[]) => {
    setActiveHandNotes((prev) =>
      hand === 'left'
        ? { ...prev, leftHand: midis }
        : { ...prev, rightHand: midis }
    );
  }, []);

  // Initialize Salamander Grand Piano loader on mount
  useEffect(() => {
    const unsubscribe = audioEngine.subscribeSampleState(setSampleState);
    audioEngine.initializeInstruments();
    return () => {
      unsubscribe();
      audioEngine.stop();
    };
  }, []);

  // Keep activeSectionId valid when sections change
  useEffect(() => {
    if (!activeSectionId || !arrangement.sections.some((s) => s.id === activeSectionId)) {
      setActiveSectionId(arrangement.sections[0]?.id ?? null);
    }
  }, [arrangement.sections, activeSectionId]);

  // Keep selectedBar valid if deleted; disarm piano entry when inspector closes
  useEffect(() => {
    if (!selectedBar) {
      setSelectedMelodyIndex(null);
      setPianoClickEntry(false);
      return;
    }
    const found = findBarLocation(arrangement.sections, selectedBar.barId);
    if (!found) {
      setSelectedBar(null);
      setSelectedMelodyIndex(null);
      setPianoClickEntry(false);
    }
  }, [arrangement.sections, selectedBar]);

  // Ensure piano strip is expanded automatically when user enables Piano Click Entry
  useEffect(() => {
    if (pianoClickEntry && !isPianoExpanded) {
      setIsPianoExpanded(true);
    }
  }, [pianoClickEntry, isPianoExpanded]);

  // Sync metronome flag live
  useEffect(() => {
    audioEngine.setMetronomeEnabled(metronomeEnabled);
  }, [metronomeEnabled]);

  // Sync live BPM smoothly without rescheduling transport
  useEffect(() => {
    audioEngine.setBpm(arrangement.bpm);
  }, [arrangement.bpm]);

  // Reschedule Tone.Transport whenever musical content or loop target changes
  const scheduleSignature = useMemo(
    () =>
      JSON.stringify({
        timeSignature: arrangement.timeSignature,
        sections: arrangement.sections,
        loopMode,
        activeSectionId: loopMode === 'section' ? activeSectionId : null,
      }),
    [arrangement.timeSignature, arrangement.sections, loopMode, activeSectionId]
  );

  useEffect(() => {
    const wasPlaying = playbackStatus === 'playing';
    const currentTicks = wasPlaying ? audioEngine.getTransportTicks() : 0;

    const { totalBars } = audioEngine.scheduleArrangement(
      arrangement,
      loopMode,
      activeSectionId,
      {
        onActiveBarChange: (barId, beatIdx) => {
          setPlayingBarId(barId);
          setActiveBeat(beatIdx);
        },
        onHandNotesChange: handleHandNotesUpdate,
      }
    );

    if (totalBars === 0 && playbackStatus !== 'stopped') {
      audioEngine.stop();
      setPlaybackStatus('stopped');
      setPlayingBarId(null);
      setActiveHandNotes(EMPTY_HANDS);
    } else if (wasPlaying) {
      audioEngine.setTransportTicks(currentTicks);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduleSignature]);

  // Transport controls
  const handlePlayPause = useCallback(async () => {
    if (playbackStatus === 'playing') {
      audioEngine.pause();
      setPlaybackStatus('paused');
      setActiveHandNotes(EMPTY_HANDS);
      return;
    }

    const totalBars = arrangement.sections.reduce((acc, s) => acc + s.bars.length, 0);
    if (totalBars === 0) {
      pushToast('info', 'Nothing to play', 'Add at least one chord bar to start playback.');
      return;
    }

    if (playbackStatus === 'stopped') {
      audioEngine.scheduleArrangement(arrangement, loopMode, activeSectionId, {
        onActiveBarChange: (barId, beatIdx) => {
          setPlayingBarId(barId);
          setActiveBeat(beatIdx);
        },
        onHandNotesChange: handleHandNotesUpdate,
      });
    }

    await audioEngine.play();
    setPlaybackStatus('playing');
  }, [playbackStatus, arrangement, loopMode, activeSectionId, handleHandNotesUpdate, pushToast]);

  const handleStop = useCallback(() => {
    audioEngine.stop();
    setPlaybackStatus('stopped');
    setPlayingBarId(null);
    setActiveBeat(0);
    setActiveHandNotes(EMPTY_HANDS);
  }, []);

  // Audition helper with temporary keyboard highlight (when transport is not running)
  const flashAuditionHandNotes = useCallback(
    (hand: 'left' | 'right', midis: number[]) => {
      if (playbackStatus === 'playing') return;
      setActiveHandNotes((prev) =>
        hand === 'left'
          ? { ...prev, leftHand: midis }
          : { ...prev, rightHand: midis }
      );
      if (auditionVisualTimerRef.current !== null) {
        window.clearTimeout(auditionVisualTimerRef.current);
      }
      auditionVisualTimerRef.current = window.setTimeout(() => {
        setActiveHandNotes(EMPTY_HANDS);
        auditionVisualTimerRef.current = null;
      }, 1100);
    },
    [playbackStatus]
  );

  const handleAuditionChord = useCallback(
    (chord: string, voicing: VoicingType = 'open') => {
      if (playbackStatus !== 'playing') {
        setActiveHandNotes(EMPTY_HANDS);
      }
      void audioEngine.auditionChord(chord, voicing, flashAuditionHandNotes);
    },
    [playbackStatus, flashAuditionHandNotes]
  );

  const handleAuditionBar = useCallback(
    (bar: Bar) => {
      if (playbackStatus !== 'playing') {
        setActiveHandNotes(EMPTY_HANDS);
      }
      void audioEngine.auditionBar(
        bar,
        arrangement.bpm,
        arrangement.timeSignature,
        flashAuditionHandNotes
      );
    },
    [arrangement.bpm, arrangement.timeSignature, playbackStatus, flashAuditionHandNotes]
  );

  const handleAuditionNote = useCallback(
    (noteName: string) => {
      void audioEngine.auditionNote(noteName, flashAuditionHandNotes);
    },
    [flashAuditionHandNotes]
  );

  // Global keyboard shortcuts (Undo/Redo/Play)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !isEditing) {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !isEditing) {
        e.preventDefault();
        redo();
      } else if (e.code === 'Space' && !isEditing && !isJsonModalOpen) {
        e.preventDefault();
        void handlePlayPause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, handlePlayPause, isJsonModalOpen]);

  // Arrangement mutation handlers
  const handleTitleChange = useCallback(
    (title: string) => {
      replacePresent((curr) => ({ ...curr, title }));
    },
    [replacePresent]
  );

  const handleBpmSliderStart = useCallback(() => {
    bpmDragSnapshotRef.current = arrangement;
  }, [arrangement]);

  const handleBpmInput = useCallback(
    (bpm: number) => {
      const clamped = Math.max(40, Math.min(220, Math.round(bpm)));
      if (bpmDragSnapshotRef.current) {
        pushSnapshot(bpmDragSnapshotRef.current);
        bpmDragSnapshotRef.current = null;
        replacePresent((curr) => ({ ...curr, bpm: clamped }));
      } else {
        replacePresent((curr) => ({ ...curr, bpm: clamped }));
      }
    },
    [pushSnapshot, replacePresent]
  );

  const handleTimeSignatureChange = useCallback(
    (timeSignature: TimeSignatureType) => {
      commit((curr) => ({ ...curr, timeSignature }));
    },
    [commit]
  );

  // Key & Mode Change: transposes chords, melody notes, AND exact polyphonic bar.notes
  const handleKeyChange = useCallback(
    (nextKey: string, nextMode: ModeType) => {
      commit((curr) => {
        if (curr.key === nextKey && curr.mode === nextMode) return curr;
        if (!transposeOnKeyChange) {
          return { ...curr, key: nextKey, mode: nextMode };
        }
        const semitoneDelta = getSemitoneDelta(curr.key, nextKey);
        const sections = curr.sections.map((sec) => ({
          ...sec,
          bars: sec.bars.map((bar) => {
            const nextChord = transposeChord(bar.chord, semitoneDelta, nextKey, nextMode);
            const nextMelody = transposeMelodyArray(bar.melody, semitoneDelta, nextKey, nextMode);
            const nextNotes = transposeBarNotesArray(bar.notes, semitoneDelta, nextKey, nextMode);
            const updated: Bar = { ...bar, chord: nextChord };
            if (nextMelody !== undefined) updated.melody = nextMelody;
            if (nextNotes !== undefined) updated.notes = nextNotes;
            return updated;
          }),
        }));
        return {
          ...curr,
          key: nextKey,
          mode: nextMode,
          sections,
        };
      });
    },
    [commit, transposeOnKeyChange]
  );

  const handleAddSection = useCallback(
    (presetName: SectionTypeName) => {
      const newSecId = createId('sec');
      const defaultBeats = getDefaultBeatsForTimeSignature(arrangement.timeSignature);
      const tonicChord = arrangement.mode === 'minor' ? `${arrangement.key}m` : arrangement.key;

      commit((curr) => ({
        ...curr,
        sections: [
          ...curr.sections,
          {
            id: newSecId,
            name: presetName,
            bars: [
              {
                id: createId('bar'),
                chord: tonicChord,
                voicing: 'open',
                beats: defaultBeats,
                pattern: DEFAULT_LEFT_HAND_PATTERN,
              },
            ],
          },
        ],
      }));
      setActiveSectionId(newSecId);
    },
    [arrangement.key, arrangement.mode, arrangement.timeSignature, commit]
  );

  const handleRenameSection = useCallback(
    (sectionId: string, name: string) => {
      commit((curr) => ({
        ...curr,
        sections: curr.sections.map((s) => (s.id === sectionId ? { ...s, name } : s)),
      }));
    },
    [commit]
  );

  const handleDuplicateSection = useCallback(
    (sectionId: string) => {
      const newSecId = createId('sec');
      commit((curr) => {
        const idx = curr.sections.findIndex((s) => s.id === sectionId);
        if (idx === -1) return curr;
        const src = curr.sections[idx];
        const copy: Section = {
          id: newSecId,
          name: `${src.name} (Copy)`,
          bars: src.bars.map((b) => ({
            ...b,
            id: createId('bar'),
            melody: b.melody ? b.melody.map((m) => ({ ...m })) : undefined,
            notes: b.notes ? b.notes.map((n) => ({ ...n })) : undefined,
          })),
        };
        const nextSections = [...curr.sections];
        nextSections.splice(idx + 1, 0, copy);
        return { ...curr, sections: nextSections };
      });
      setActiveSectionId(newSecId);
    },
    [commit]
  );

  const handleDeleteSection = useCallback(
    (sectionId: string) => {
      commit((curr) => {
        if (curr.sections.length <= 1) return curr;
        return {
          ...curr,
          sections: curr.sections.filter((s) => s.id !== sectionId),
        };
      });
    },
    [commit]
  );

  const handleAddBar = useCallback(
    (sectionId: string, chordOverride?: string) => {
      const defaultBeats = getDefaultBeatsForTimeSignature(arrangement.timeSignature);
      const newBarId = createId('bar');
      const fallbackChord = arrangement.mode === 'minor' ? `${arrangement.key}m` : arrangement.key;

      commit((curr) => ({
        ...curr,
        sections: curr.sections.map((sec) => {
          if (sec.id !== sectionId) return sec;
          const lastBar = sec.bars[sec.bars.length - 1];
          const chord = chordOverride ?? lastBar?.chord ?? fallbackChord;
          const voicing: VoicingType = lastBar?.voicing ?? 'open';
          const pattern: LeftHandPattern = lastBar?.pattern ?? DEFAULT_LEFT_HAND_PATTERN;
          return {
            ...sec,
            bars: [
              ...sec.bars,
              { id: newBarId, chord, voicing, beats: defaultBeats, pattern },
            ],
          };
        }),
      }));

      if (chordOverride) {
        handleAuditionChord(chordOverride, 'open');
      }
      setSelectedBar({ sectionId, barId: newBarId });
      setSelectedMelodyIndex(null);
    },
    [arrangement.key, arrangement.mode, arrangement.timeSignature, commit, handleAuditionChord]
  );

  const handleQuickAddChordFromPalette = useCallback(
    (chord: string) => {
      const targetSecId = activeSectionId ?? arrangement.sections[0]?.id;
      if (!targetSecId) return;
      handleAddBar(targetSecId, chord);
    },
    [activeSectionId, arrangement.sections, handleAddBar]
  );

  const handleUpdateBar = useCallback(
    (
      sectionId: string,
      barId: string,
      updates: Partial<Pick<Bar, 'chord' | 'voicing' | 'beats' | 'pattern' | 'melody' | 'notes'>>
    ) => {
      commit((curr) => ({
        ...curr,
        sections: curr.sections.map((sec) =>
          sec.id !== sectionId
            ? sec
            : {
                ...sec,
                bars: sec.bars.map((b) => {
                  if (b.id !== barId) return b;
                  const nextBar: Bar = { ...b, ...updates };
                  if ('melody' in updates && updates.melody === undefined) {
                    delete nextBar.melody;
                  }
                  if ('notes' in updates && updates.notes === undefined) {
                    delete nextBar.notes;
                  }
                  return nextBar;
                }),
              }
        ),
      }));
    },
    [commit]
  );

  const handleDuplicateBar = useCallback(
    (sectionId: string, barId: string) => {
      const newBarId = createId('bar');
      commit((curr) => ({
        ...curr,
        sections: curr.sections.map((sec) => {
          if (sec.id !== sectionId) return sec;
          const idx = sec.bars.findIndex((b) => b.id === barId);
          if (idx === -1) return sec;
          const source = sec.bars[idx];
          const cloned: Bar = {
            ...source,
            id: newBarId,
            melody: source.melody ? source.melody.map((m) => ({ ...m })) : undefined,
            notes: source.notes ? source.notes.map((n) => ({ ...n })) : undefined,
          };
          const nextBars = [...sec.bars];
          nextBars.splice(idx + 1, 0, cloned);
          return { ...sec, bars: nextBars };
        }),
      }));
      setSelectedBar({ sectionId, barId: newBarId });
      setSelectedMelodyIndex(null);
    },
    [commit]
  );

  const handleDeleteBar = useCallback(
    (sectionId: string, barId: string) => {
      commit((curr) => ({
        ...curr,
        sections: curr.sections.map((sec) =>
          sec.id !== sectionId
            ? sec
            : { ...sec, bars: sec.bars.filter((b) => b.id !== barId) }
        ),
      }));
      if (selectedBar?.barId === barId) {
        setSelectedBar(null);
      }
    },
    [commit, selectedBar]
  );

  // Interactive Piano Keyboard click: auditions note AND enters melody note if Piano Click Entry is armed
  const handlePianoKeyClick = useCallback(
    (rawNoteName: string) => {
      const midi = noteNameToMidi(rawNoteName);
      const formattedNote =
        midi !== null
          ? midiToNoteName(midi, keyUsesSharps(arrangement.key, arrangement.mode))
          : rawNoteName;

      void audioEngine.auditionNote(formattedNote, flashAuditionHandNotes);

      if (!pianoClickEntry || !selectedBar) return;

      const loc = findBarLocation(arrangement.sections, selectedBar.barId);
      if (!loc) return;
      const bar = arrangement.sections[loc.sectionIndex].bars[loc.barIndex];
      const existingMelody = bar.melody ?? [];

      if (
        selectedMelodyIndex !== null &&
        selectedMelodyIndex >= 0 &&
        selectedMelodyIndex < existingMelody.length
      ) {
        // Update the focused melody chip with the clicked piano pitch
        const nextMelody = existingMelody.map((item, idx) =>
          idx === selectedMelodyIndex ? { ...item, note: formattedNote } : item
        );
        handleUpdateBar(selectedBar.sectionId, selectedBar.barId, { melody: nextMelody });
      } else {
        // Append a new melody note with remaining beat budget (default 1 beat)
        const usedBeats = existingMelody.reduce((sum, m) => sum + m.beats, 0);
        const remaining = bar.beats - usedBeats;
        const duration = remaining >= 1 ? 1 : remaining >= 0.5 ? 0.5 : 1;
        const nextMelody = [...existingMelody, { note: formattedNote, beats: duration }];
        handleUpdateBar(selectedBar.sectionId, selectedBar.barId, { melody: nextMelody });
      }
    },
    [
      arrangement.key,
      arrangement.mode,
      arrangement.sections,
      flashAuditionHandNotes,
      handleUpdateBar,
      pianoClickEntry,
      selectedBar,
      selectedMelodyIndex,
    ]
  );

  // JSON Import / Export handlers
  const handleExportJson = useCallback(() => {
    const filename = downloadArrangementJson(arrangement);
    pushToast('success', 'Arrangement exported', `Downloaded ${filename}`);
  }, [arrangement, pushToast]);

  const handleImportMidiFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const buffer = reader.result;
        if (!(buffer instanceof ArrayBuffer)) {
          pushToast('error', 'MIDI import failed', 'Could not read binary data from the file.');
          return;
        }
        const parsed = parseMidiToArrangement(buffer, file.name);
        if (!parsed.ok) {
          pushToast('error', 'Invalid MIDI file', parsed.error);
          return;
        }
        handleStop();
        commit(() => parsed.arrangement);
        setSelectedBar(null);
        setActiveSectionId(parsed.arrangement.sections[0]?.id ?? null);
        pushToast(
          'success',
          'MIDI imported',
          `Loaded "${parsed.arrangement.title}" (${parsed.stats.barCount} bars, ${parsed.stats.noteCount} notes at ${parsed.arrangement.bpm} BPM).`
        );
      };
      reader.onerror = () => {
        pushToast('error', 'File read failed', 'Could not read the selected MIDI file.');
      };
      reader.readAsArrayBuffer(file);
    },
    [commit, handleStop, pushToast]
  );

  const handleImportFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const validated = validateArrangementJson(text);
        if (!validated.ok) {
          pushToast('error', 'Invalid JSON arrangement', validated.error);
          return;
        }
        handleStop();
        commit(() => validated.data);
        setSelectedBar(null);
        pushToast('success', 'Arrangement imported', `Loaded "${validated.data.title}" successfully.`);
      };
      reader.onerror = () => {
        pushToast('error', 'File read failed', 'Could not read the selected JSON file.');
      };
      reader.readAsText(file);
    },
    [commit, handleStop, pushToast]
  );

  const handleApplyJsonFromModal = useCallback(
    (next: Arrangement) => {
      handleStop();
      commit(() => next);
      setSelectedBar(null);
      pushToast('success', 'JSON applied', `Updated arrangement "${next.title}".`);
    },
    [commit, handleStop, pushToast]
  );

  const handleResetDemo = useCallback(() => {
    handleStop();
    resetToDemo();
    setSelectedBar(null);
    pushToast(
      'info',
      'Demo Ballad restored',
      'Loaded the two-hand 92 BPM C major arrangement with melody and patterns.'
    );
  }, [handleStop, resetToDemo, pushToast]);

  // @dnd-kit sensors and custom collision strategy
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const collisionDetection: CollisionDetection = useCallback((args) => {
    const activeType = args.active.data.current?.type;

    if (activeType === 'section') {
      const sectionContainers = args.droppableContainers.filter(
        (c) => c.data.current?.type === 'section'
      );
      return closestCenter({ ...args, droppableContainers: sectionContainers });
    }

    const barTargets = args.droppableContainers.filter((c) => {
      const t = c.data.current?.type;
      return t === 'bar' || t === 'section-drop';
    });

    const pointerCollisions = pointerWithin({ ...args, droppableContainers: barTargets });
    if (pointerCollisions.length > 0) {
      return pointerCollisions;
    }
    return closestCorners({ ...args, droppableContainers: barTargets });
  }, []);

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const data = event.active.data.current;
      if (!data) return;

      preDragSnapshotRef.current = arrangement;

      if (data.type === 'palette-chord') {
        setActiveDrag({ type: 'palette-chord', chord: data.chord as string });
      } else if (data.type === 'bar') {
        setActiveDrag({
          type: 'bar',
          bar: data.bar as Bar,
          sectionId: data.sectionId as string,
        });
      } else if (data.type === 'section') {
        setActiveDrag({ type: 'section', section: data.section as Section });
      }
    },
    [arrangement]
  );

  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      const { active, over } = event;
      const activeData = active.data.current;
      const overData = over?.data.current;

      if (!activeData || !over || !overData) {
        setHoveredBarIdForPalette(null);
        return;
      }

      if (activeData.type === 'palette-chord') {
        if (overData.type === 'bar') {
          setHoveredBarIdForPalette(overData.barId as string);
        } else {
          setHoveredBarIdForPalette(null);
        }
        return;
      }

      // Live cross-section bar movement preview during drag
      if (activeData.type === 'bar') {
        const activeBarId = String(active.id);
        const overType = overData.type;
        if (overType !== 'bar' && overType !== 'section-drop') return;

        const targetSectionId = overData.sectionId as string;

        replacePresent((curr) => {
          const sourceLoc = findBarLocation(curr.sections, activeBarId);
          if (!sourceLoc) return curr;

          const sourceSec = curr.sections[sourceLoc.sectionIndex];
          if (sourceSec.id === targetSectionId) {
            return curr;
          }

          const targetSecIndex = curr.sections.findIndex((s) => s.id === targetSectionId);
          if (targetSecIndex === -1) return curr;

          const movingBar = sourceSec.bars[sourceLoc.barIndex];
          const nextSections = curr.sections.map((sec, idx) => {
            if (idx === sourceLoc.sectionIndex) {
              return { ...sec, bars: sec.bars.filter((b) => b.id !== activeBarId) };
            }
            if (idx === targetSecIndex) {
              const nextBars = [...sec.bars];
              if (overType === 'bar') {
                const overIdx = nextBars.findIndex((b) => b.id === String(over.id));
                const insertIdx = overIdx >= 0 ? overIdx : nextBars.length;
                nextBars.splice(insertIdx, 0, movingBar);
              } else {
                nextBars.push(movingBar);
              }
              return { ...sec, bars: nextBars };
            }
            return sec;
          });

          return { ...curr, sections: nextSections };
        });
      }
    },
    [replacePresent]
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      const activeData = active.data.current;
      const overData = over?.data.current;
      const snapshot = preDragSnapshotRef.current;

      setActiveDrag(null);
      setHoveredBarIdForPalette(null);
      preDragSnapshotRef.current = null;

      if (!activeData || !over || !overData) {
        if (snapshot) {
          replacePresent(() => snapshot);
        }
        return;
      }

      // 1. Palette chord dropped on existing bar or section drop slot
      if (activeData.type === 'palette-chord') {
        const chord = activeData.chord as string;
        if (overData.type === 'bar') {
          const targetBarId = overData.barId as string;
          const targetSectionId = overData.sectionId as string;
          commit((curr) => ({
            ...curr,
            sections: curr.sections.map((sec) =>
              sec.id !== targetSectionId
                ? sec
                : {
                    ...sec,
                    bars: sec.bars.map((b) => {
                      if (b.id !== targetBarId) return b;
                      const updated: Bar = { ...b, chord };
                      delete updated.notes;
                      return updated;
                    }),
                  }
            ),
          }));
          const barObj = overData.bar as Bar | undefined;
          handleAuditionChord(chord, barObj?.voicing ?? 'open');
        } else if (overData.type === 'section-drop') {
          const targetSectionId = overData.sectionId as string;
          handleAddBar(targetSectionId, chord);
        }
        return;
      }

      // 2. Section reordered vertically
      if (activeData.type === 'section' && overData.type === 'section') {
        const activeSecId = String(active.id);
        const overSecId = String(over.id);
        if (activeSecId !== overSecId) {
          commit((curr) => {
            const oldIndex = curr.sections.findIndex((s) => s.id === activeSecId);
            const newIndex = curr.sections.findIndex((s) => s.id === overSecId);
            if (oldIndex === -1 || newIndex === -1) return curr;
            return {
              ...curr,
              sections: arrayMove(curr.sections, oldIndex, newIndex),
            };
          });
        }
        return;
      }

      // 3. Bar reordered within section or finalized after cross-section move
      if (activeData.type === 'bar') {
        const activeBarId = String(active.id);
        const overBarId = String(over.id);
        const currentLoc = findBarLocation(arrangement.sections, activeBarId);
        const originalLoc = snapshot ? findBarLocation(snapshot.sections, activeBarId) : null;

        if (currentLoc && overData.type === 'bar' && activeBarId !== overBarId) {
          const overLoc = findBarLocation(arrangement.sections, overBarId);
          if (overLoc && overLoc.sectionIndex === currentLoc.sectionIndex) {
            if (snapshot) {
              pushSnapshot(snapshot);
            }
            replacePresent((curr) => ({
              ...curr,
              sections: curr.sections.map((sec, idx) =>
                idx !== currentLoc.sectionIndex
                  ? sec
                  : { ...sec, bars: arrayMove(sec.bars, currentLoc.barIndex, overLoc.barIndex) }
              ),
            }));
            if (selectedBar?.barId === activeBarId) {
              setSelectedBar({
                sectionId: arrangement.sections[currentLoc.sectionIndex].id,
                barId: activeBarId,
              });
            }
            return;
          }
        }

        if (
          snapshot &&
          currentLoc &&
          originalLoc &&
          (currentLoc.sectionIndex !== originalLoc.sectionIndex ||
            currentLoc.barIndex !== originalLoc.barIndex)
        ) {
          pushSnapshot(snapshot);
          if (selectedBar?.barId === activeBarId) {
            setSelectedBar({
              sectionId: arrangement.sections[currentLoc.sectionIndex].id,
              barId: activeBarId,
            });
          }
        }
      }
    },
    [
      arrangement.sections,
      commit,
      handleAddBar,
      handleAuditionChord,
      pushSnapshot,
      replacePresent,
      selectedBar,
    ]
  );

  const handleDragCancel = useCallback(() => {
    if (preDragSnapshotRef.current) {
      replacePresent(() => preDragSnapshotRef.current!);
    }
    setActiveDrag(null);
    setHoveredBarIdForPalette(null);
    preDragSnapshotRef.current = null;
  }, [replacePresent]);

  const sectionStartBars = useMemo(() => {
    const starts: number[] = [];
    let running = 1;
    for (const sec of arrangement.sections) {
      starts.push(running);
      running += sec.bars.length;
    }
    return starts;
  }, [arrangement.sections]);

  const totalBars = useMemo(
    () => arrangement.sections.reduce((acc, s) => acc + s.bars.length, 0),
    [arrangement.sections]
  );
  const totalBeats = useMemo(
    () =>
      arrangement.sections.reduce(
        (acc, s) => acc + s.bars.reduce((bAcc, b) => bAcc + b.beats, 0),
        0
      ),
    [arrangement.sections]
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100">
      <TopToolbar
        arrangement={arrangement}
        playbackStatus={playbackStatus}
        loopMode={loopMode}
        metronomeEnabled={metronomeEnabled}
        transposeOnKeyChange={transposeOnKeyChange}
        sampleState={sampleState}
        canUndo={canUndo}
        canRedo={canRedo}
        onTitleChange={handleTitleChange}
        onPlayPause={() => void handlePlayPause()}
        onStop={handleStop}
        onLoopModeChange={setLoopMode}
        onMetronomeToggle={() => setMetronomeEnabled((v) => !v)}
        onBpmInput={handleBpmInput}
        onBpmSliderStart={handleBpmSliderStart}
        onTimeSignatureChange={handleTimeSignatureChange}
        onKeyChange={handleKeyChange}
        onTransposeToggle={() => setTransposeOnKeyChange((v) => !v)}
        onUndo={undo}
        onRedo={redo}
        onImportMidiFile={handleImportMidiFile}
        onImportFile={handleImportFile}
        onExportJson={handleExportJson}
        onOpenJsonModal={() => setIsJsonModalOpen(true)}
        onResetDemo={handleResetDemo}
        onToggleMobilePalette={() => setIsMobilePaletteOpen((v) => !v)}
      />

      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <ChordPalette
            songKey={arrangement.key}
            mode={arrangement.mode}
            isOpenMobile={isMobilePaletteOpen}
            onCloseMobile={() => setIsMobilePaletteOpen(false)}
            onAuditionChord={(chord) => handleAuditionChord(chord, 'open')}
            onQuickAddChord={handleQuickAddChordFromPalette}
          />

          {/* Main Arrangement Timeline */}
          <main className="flex-1 overflow-y-auto bg-zinc-950 px-4 py-5 lg:px-7 lg:py-6">
            <div className="mx-auto max-w-6xl space-y-5">
              {/* Timeline Header Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-lg font-semibold tracking-tight text-zinc-100">
                    Arrangement Timeline
                  </h1>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400 tabular-nums">
                    <span>
                      {arrangement.sections.length}{' '}
                      {arrangement.sections.length === 1 ? 'section' : 'sections'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {totalBars} {totalBars === 1 ? 'bar' : 'bars'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{totalBeats} beats</span>
                    <span aria-hidden="true">·</span>
                    <span>Two-hand solo piano</span>
                  </div>
                </div>

                {/* Add Section Preset Strip */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs text-zinc-500">Add section:</span>
                  {SECTION_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleAddSection(preset)}
                      className="flex h-8 items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900/80 px-2.5 text-xs font-medium text-zinc-300 transition-colors hover:border-amber-500/45 hover:bg-zinc-900 hover:text-amber-300 whitespace-nowrap"
                    >
                      <Plus className="h-3 w-3 text-amber-400" />
                      <span>{preset}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Sortable Vertical Section Stack */}
              <SortableContext
                items={arrangement.sections.map((s) => s.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-4">
                  {arrangement.sections.map((section, idx) => (
                    <SectionCard
                      key={section.id}
                      section={section}
                      startBarNumber={sectionStartBars[idx]}
                      songKey={arrangement.key}
                      mode={arrangement.mode}
                      isActiveSection={activeSectionId === section.id}
                      loopMode={loopMode}
                      playingBarId={playingBarId}
                      activeBeat={activeBeat}
                      selectedBarId={
                        selectedBar?.sectionId === section.id ? selectedBar.barId : null
                      }
                      selectedMelodyIndex={
                        selectedBar?.sectionId === section.id ? selectedMelodyIndex : null
                      }
                      pianoClickEntry={
                        selectedBar?.sectionId === section.id ? pianoClickEntry : false
                      }
                      hoveredBarIdForPalette={hoveredBarIdForPalette}
                      isDraggingChordOrBar={
                        activeDrag?.type === 'palette-chord' || activeDrag?.type === 'bar'
                      }
                      canDeleteSection={arrangement.sections.length > 1}
                      onSelectSection={setActiveSectionId}
                      onRenameSection={handleRenameSection}
                      onDuplicateSection={handleDuplicateSection}
                      onDeleteSection={handleDeleteSection}
                      onAddBar={(secId) => handleAddBar(secId)}
                      onSelectBar={(secId, barId) => {
                        setSelectedMelodyIndex(null);
                        setSelectedBar((prev) =>
                          prev?.barId === barId ? null : { sectionId: secId, barId }
                        );
                      }}
                      onCloseInspector={() => {
                        setSelectedBar(null);
                        setSelectedMelodyIndex(null);
                        setPianoClickEntry(false);
                      }}
                      onSelectMelodyIndex={setSelectedMelodyIndex}
                      onTogglePianoClickEntry={() => setPianoClickEntry((v) => !v)}
                      onUpdateBar={handleUpdateBar}
                      onDuplicateBar={handleDuplicateBar}
                      onDeleteBar={handleDeleteBar}
                      onAuditionBar={handleAuditionBar}
                      onAuditionNote={handleAuditionNote}
                    />
                  ))}
                </div>
              </SortableContext>
            </div>
          </main>
        </div>

        {/* Crisp Drag Overlay */}
        <DragOverlay dropAnimation={null}>
          {activeDrag?.type === 'palette-chord' && (
            <div className="flex w-36 items-center gap-2 rounded-lg border border-amber-500 bg-zinc-900 px-3 py-2.5 shadow-2xl">
              <GripVertical className="h-3.5 w-3.5 text-amber-400" />
              <div>
                <div className="font-display text-base font-bold text-amber-300">
                  {activeDrag.chord}
                </div>
                <div className="text-[11px] text-zinc-400">Drop onto bar</div>
              </div>
            </div>
          )}

          {activeDrag?.type === 'bar' && (
            <div className="w-40 rounded-lg border border-amber-500 bg-zinc-900 p-3 shadow-2xl">
              <div className="font-display text-lg font-bold text-amber-300">
                {activeDrag.bar.chord}
              </div>
              <div className="mt-1 font-mono text-[11px] text-zinc-400">
                {activeDrag.bar.pattern ?? DEFAULT_LEFT_HAND_PATTERN} · {activeDrag.bar.beats}b
              </div>
            </div>
          )}

          {activeDrag?.type === 'section' && (
            <div className="flex w-72 items-center justify-between rounded-xl border border-amber-500 bg-zinc-900 px-4 py-3 shadow-2xl">
              <div className="flex items-center gap-2">
                <GripVertical className="h-4 w-4 text-amber-400" />
                <span className="font-display text-sm font-semibold text-zinc-100">
                  {activeDrag.section.name}
                </span>
              </div>
              <span className="font-mono text-xs text-zinc-400 tabular-nums">
                {activeDrag.section.bars.length} bars
              </span>
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {/* Collapsible Two-Hand Live Mini Piano Strip */}
      <LivePianoStrip
        activeHandNotes={activeHandNotes}
        isExpanded={isPianoExpanded}
        pianoClickEntryActive={pianoClickEntry && selectedBar !== null}
        onToggleExpand={() => setIsPianoExpanded((v) => !v)}
        onKeyClick={handlePianoKeyClick}
      />

      {/* View/Edit JSON Modal */}
      <JsonModal
        isOpen={isJsonModalOpen}
        arrangement={arrangement}
        onClose={() => setIsJsonModalOpen(false)}
        onApplyArrangement={handleApplyJsonFromModal}
        onValidationError={(msg) => pushToast('error', 'Invalid JSON arrangement', msg)}
      />

      {/* Inline Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
