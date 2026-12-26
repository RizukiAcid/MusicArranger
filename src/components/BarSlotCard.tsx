import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Volume2 } from 'lucide-react';
import {
  DEFAULT_LEFT_HAND_PATTERN,
  LEFT_HAND_PATTERN_OPTIONS,
  type Bar,
} from '../types/arrangement';

interface BarSlotCardProps {
  bar: Bar;
  sectionId: string;
  barNumber: number;
  isPlaying: boolean;
  activeBeat: number;
  isSelected: boolean;
  isPaletteHovering: boolean;
  onSelect: (sectionId: string, barId: string) => void;
  onAudition: (bar: Bar) => void;
}

export const BarSlotCard: React.FC<BarSlotCardProps> = ({
  bar,
  sectionId,
  barNumber,
  isPlaying,
  activeBeat,
  isSelected,
  isPaletteHovering,
  onSelect,
  onAudition,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: bar.id,
    data: {
      type: 'bar',
      barId: bar.id,
      sectionId,
      bar,
    },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const activePattern = bar.pattern ?? DEFAULT_LEFT_HAND_PATTERN;
  const patternMeta = LEFT_HAND_PATTERN_OPTIONS.find((p) => p.value === activePattern);
  const beatCount = Math.max(1, Math.min(8, Math.floor(bar.beats)));
  const hasMidiNotes = Array.isArray(bar.notes) && bar.notes.length > 0;

  const rightHandPreview = hasMidiNotes
    ? bar.notes!
        .filter((n) => n.hand === 'right')
        .slice(0, 5)
        .map((n) => n.pitch)
        .join(' ')
    : null;

  const melodyPreview = hasMidiNotes
    ? rightHandPreview || `${bar.notes!.length} LH notes`
    : bar.melody && bar.melody.length > 0
      ? bar.melody
          .map((m) => (m.note.toLowerCase() === 'rest' ? '–' : m.note))
          .join(' ')
      : null;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onSelect(sectionId, bar.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(sectionId, bar.id);
        }
      }}
      className={`group relative flex min-h-[118px] cursor-grab flex-col justify-between rounded-lg border p-3 transition-colors active:cursor-grabbing ${
        isDragging
          ? 'z-20 border-amber-500/80 bg-zinc-900 opacity-40'
          : isPaletteHovering
            ? 'border-dashed border-amber-400 bg-amber-500/15'
            : isPlaying
              ? 'border-amber-500 bg-amber-500/12 shadow-[0_0_24px_rgba(245,158,11,0.16)]'
              : isSelected
                ? 'border-amber-400/70 bg-zinc-800/90'
                : 'border-zinc-800 bg-zinc-950/90 hover:border-zinc-700 hover:bg-zinc-900/90'
      }`}
    >
      {/* Top row: Bar index + Audition button */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`font-mono text-[11px] tabular-nums ${
            isPlaying ? 'font-semibold text-amber-400' : 'text-zinc-500'
          }`}
        >
          Bar {barNumber}
        </span>

        {isPaletteHovering ? (
          <span className="text-[11px] font-medium text-amber-300">Replace</span>
        ) : (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onAudition(bar);
            }}
            title={`Audition Bar ${barNumber} (${bar.chord})`}
            aria-label={`Audition Bar ${barNumber}`}
            className="flex h-6 w-6 items-center justify-center rounded text-zinc-500 opacity-0 transition-opacity hover:bg-zinc-800 hover:text-amber-400 group-hover:opacity-100 focus:opacity-100"
          >
            <Volume2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Center: Primary Chord Symbol + Compact Melody / MIDI Preview */}
      <div className="my-1 space-y-0.5">
        <div
          className={`font-display truncate text-xl font-bold tracking-tight ${
            isPlaying ? 'text-amber-300' : 'text-zinc-100'
          }`}
        >
          {bar.chord}
        </div>
        {melodyPreview ? (
          <div
            className={`truncate font-mono text-[11px] ${
              hasMidiNotes ? 'text-sky-300/85' : 'text-amber-300/85'
            }`}
            title={hasMidiNotes ? `MIDI Notes: ${melodyPreview}` : `Melody: ${melodyPreview}`}
          >
            {melodyPreview}
          </div>
        ) : (
          <div className="truncate text-[11px] text-zinc-600">No melody</div>
        )}
      </div>

      {/* Bottom: Unboxed metadata + beat step indicators */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
          <span className="truncate">
            {hasMidiNotes
              ? `MIDI · ${bar.notes!.length}n`
              : (patternMeta?.shortLabel ?? activePattern)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0 font-mono tabular-nums">{bar.beats}b</span>
        </div>

        <div className="flex items-center gap-1" aria-hidden="true">
          {Array.from({ length: beatCount }).map((_, idx) => {
            const beatLit = isPlaying && activeBeat === idx;
            const beatPassed = isPlaying && activeBeat > idx;
            return (
              <span
                key={idx}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  beatLit
                    ? 'bg-amber-400'
                    : beatPassed
                      ? 'bg-amber-500/45'
                      : 'bg-zinc-800'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
