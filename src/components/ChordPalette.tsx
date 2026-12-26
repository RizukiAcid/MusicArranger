import React, { useMemo, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { GripVertical, Plus, Volume2, X } from 'lucide-react';
import { COMMON_EXTENSIONS, type ModeType } from '../types/arrangement';
import {
  applyExtensionToChord,
  getDiatonicChords,
  isValidChordSymbol,
} from '../lib/musicTheory';

interface DraggableChordItemProps {
  id: string;
  chord: string;
  sublabel: string;
  onAudition: (chord: string) => void;
  onQuickAdd: (chord: string) => void;
}

const DraggableChordItem: React.FC<DraggableChordItemProps> = ({
  id,
  chord,
  sublabel,
  onAudition,
  onQuickAdd,
}) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id,
    data: {
      type: 'palette-chord',
      chord,
    },
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={() => onAudition(chord)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onAudition(chord);
        }
      }}
      className={`group flex cursor-grab items-center justify-between rounded-md border px-2.5 py-2 transition-all active:cursor-grabbing ${
        isDragging
          ? 'border-amber-500/70 bg-amber-500/15 opacity-55'
          : 'border-zinc-800 bg-zinc-900/75 hover:border-amber-500/45 hover:bg-zinc-900'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-600 transition-colors group-hover:text-zinc-400" />
        <div className="min-w-0">
          <div className="font-display truncate text-sm font-semibold text-zinc-100">{chord}</div>
          <div className="font-mono text-[11px] text-zinc-500">{sublabel}</div>
        </div>
      </div>

      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onQuickAdd(chord);
        }}
        title={`Append ${chord} to active section`}
        aria-label={`Append ${chord} to active section`}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-zinc-500 opacity-0 transition-all hover:bg-zinc-800 hover:text-amber-400 group-hover:opacity-100 focus:opacity-100"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};

interface ChordPaletteProps {
  songKey: string;
  mode: ModeType;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onAuditionChord: (chord: string) => void;
  onQuickAddChord: (chord: string) => void;
}

export const ChordPalette: React.FC<ChordPaletteProps> = ({
  songKey,
  mode,
  isOpenMobile,
  onCloseMobile,
  onAuditionChord,
  onQuickAddChord,
}) => {
  const [selectedExt, setSelectedExt] = useState<string>('base');
  const [customInput, setCustomInput] = useState<string>('Cmaj9');

  const diatonic = useMemo(() => getDiatonicChords(songKey, mode), [songKey, mode]);

  const paletteChords = useMemo(() => {
    return diatonic.map((item) => {
      const displayChord =
        selectedExt === 'base' ? item.chord : applyExtensionToChord(item.chord, selectedExt);
      return {
        ...item,
        displayChord,
      };
    });
  }, [diatonic, selectedExt]);

  const trimmedCustom = customInput.trim();
  const isCustomValid = trimmedCustom.length > 0 && isValidChordSymbol(trimmedCustom);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-zinc-950">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-zinc-100">Chord Palette</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            {songKey} {mode === 'major' ? 'Major' : 'Minor'} · Click to hear, drag to bar
          </p>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close chord palette"
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* Extension Modifier */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Chord Extension</span>
            {selectedExt !== 'base' && (
              <button
                type="button"
                onClick={() => setSelectedExt('base')}
                className="text-xs text-amber-400 hover:text-amber-300"
              >
                Reset
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedExt('base')}
              className={`h-8 rounded-md border font-mono text-xs font-medium transition-colors whitespace-nowrap ${
                selectedExt === 'base'
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
              }`}
            >
              Triad
            </button>
            {COMMON_EXTENSIONS.map((ext) => (
              <button
                key={ext}
                type="button"
                onClick={() => setSelectedExt(ext)}
                className={`h-8 rounded-md border font-mono text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedExt === ext
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                {ext}
              </button>
            ))}
          </div>
        </div>

        {/* Diatonic Chords */}
        <div>
          <div className="mb-2 flex items-center justify-between text-xs text-zinc-400">
            <span className="font-medium">Diatonic Scale Degrees</span>
            <span className="font-mono text-[11px] text-zinc-500">I – vii°</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {paletteChords.map((item) => (
              <DraggableChordItem
                key={`${item.degree}-${item.displayChord}`}
                id={`palette-${item.degree}-${item.displayChord}`}
                chord={item.displayChord}
                sublabel={item.roman}
                onAudition={onAuditionChord}
                onQuickAdd={onQuickAddChord}
              />
            ))}
          </div>
        </div>

        {/* Custom Chord Builder */}
        <div className="border-t border-zinc-800/80 pt-4">
          <label htmlFor="custom-chord-input" className="mb-2 block text-xs font-medium text-zinc-400">
            Custom Chord
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="custom-chord-input"
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && isCustomValid) {
                  onAuditionChord(trimmedCustom);
                }
              }}
              placeholder="e.g. G/B, F#m7, Bbmaj7"
              className="h-9 min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
            />
            <button
              type="button"
              disabled={!isCustomValid}
              onClick={() => isCustomValid && onAuditionChord(trimmedCustom)}
              title="Audition custom chord"
              aria-label="Audition custom chord"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 transition-colors hover:border-amber-500/50 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>

          {trimmedCustom.length > 0 && !isCustomValid && (
            <p className="mt-1.5 text-xs text-red-400">
              Try symbols like C, Dm7, Gsus4, F#dim, or C/E.
            </p>
          )}

          {isCustomValid && (
            <div className="mt-2.5">
              <DraggableChordItem
                id={`palette-custom-${trimmedCustom}`}
                chord={trimmedCustom}
                sublabel="Custom · Drag to bar"
                onAudition={onAuditionChord}
                onQuickAdd={onQuickAddChord}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent left sidebar */}
      <aside className="hidden w-[276px] shrink-0 border-r border-zinc-800 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[290px] max-w-[85vw] border-r border-zinc-800 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
