import React, { useMemo } from 'react';
import { ChevronDown, ChevronUp, Piano } from 'lucide-react';
import type { ActiveHandNotes } from '../types/arrangement';
import { midiToNoteName } from '../lib/musicTheory';

interface LivePianoStripProps {
  activeHandNotes: ActiveHandNotes;
  isExpanded: boolean;
  pianoClickEntryActive: boolean;
  onToggleExpand: () => void;
  onKeyClick: (noteName: string) => void;
}

interface PianoKeyDef {
  midi: number;
  noteName: string;
  isBlack: boolean;
  whiteIndex: number;
}

const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

// Span C2 (MIDI 36) through C6 (MIDI 84) — covers deep left-hand bass and high right-hand melody
function buildKeyboardRange(startMidi = 36, endMidi = 84): {
  whiteKeys: PianoKeyDef[];
  blackKeys: PianoKeyDef[];
} {
  const whiteKeys: PianoKeyDef[] = [];
  const blackKeys: PianoKeyDef[] = [];
  let whiteCount = 0;

  for (let midi = startMidi; midi <= endMidi; midi++) {
    const pc = midi % 12;
    const isBlack = BLACK_PCS.has(pc);
    const noteName = midiToNoteName(midi, true);
    if (isBlack) {
      blackKeys.push({ midi, noteName, isBlack: true, whiteIndex: whiteCount - 1 });
    } else {
      whiteKeys.push({ midi, noteName, isBlack: false, whiteIndex: whiteCount });
      whiteCount += 1;
    }
  }
  return { whiteKeys, blackKeys };
}

export const LivePianoStrip: React.FC<LivePianoStripProps> = ({
  activeHandNotes,
  isExpanded,
  pianoClickEntryActive,
  onToggleExpand,
  onKeyClick,
}) => {
  const { whiteKeys, blackKeys } = useMemo(() => buildKeyboardRange(36, 84), []);
  const leftSet = useMemo(() => new Set(activeHandNotes.leftHand), [activeHandNotes.leftHand]);
  const rightSet = useMemo(() => new Set(activeHandNotes.rightHand), [activeHandNotes.rightHand]);

  const leftLabels = useMemo(
    () =>
      Array.from(new Set(activeHandNotes.leftHand))
        .sort((a, b) => a - b)
        .map((m) => midiToNoteName(m, true)),
    [activeHandNotes.leftHand]
  );

  const rightLabels = useMemo(
    () =>
      Array.from(new Set(activeHandNotes.rightHand))
        .sort((a, b) => a - b)
        .map((m) => midiToNoteName(m, true)),
    [activeHandNotes.rightHand]
  );

  const whiteWidthPercent = 100 / whiteKeys.length;
  const hasAnyNotes = leftLabels.length > 0 || rightLabels.length > 0;

  return (
    <div
      className={`shrink-0 border-t bg-zinc-950 transition-colors ${
        pianoClickEntryActive ? 'border-amber-500/60' : 'border-zinc-800'
      }`}
    >
      {/* Collapsible Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 lg:px-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={isExpanded}
            className="flex items-center gap-2 text-xs font-medium text-zinc-300 transition-colors hover:text-zinc-100 whitespace-nowrap"
          >
            <Piano className="h-3.5 w-3.5 text-amber-400" />
            <span className="font-display font-semibold">Live Piano Keyboard</span>
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 text-zinc-500" />
            )}
          </button>

          {/* Clean Two-Hand Legend */}
          <div className="hidden items-center gap-3 text-[11px] text-zinc-400 sm:flex">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-[2px] bg-sky-400" aria-hidden="true" />
              <span>LH Accompaniment</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-[2px] bg-amber-400" aria-hidden="true" />
              <span>RH Melody</span>
            </span>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-3 text-xs">
          {pianoClickEntryActive ? (
            <span className="truncate font-medium text-amber-300">
              Piano Entry armed — click any key to add melody note
            </span>
          ) : hasAnyNotes ? (
            <div className="flex items-center gap-3 truncate font-mono tabular-nums">
              {leftLabels.length > 0 && (
                <span className="text-sky-300">LH: {leftLabels.join(' ')}</span>
              )}
              {leftLabels.length > 0 && rightLabels.length > 0 && (
                <span className="text-zinc-700" aria-hidden="true">
                  |
                </span>
              )}
              {rightLabels.length > 0 && (
                <span className="text-amber-300">RH: {rightLabels.join(' ')}</span>
              )}
            </div>
          ) : (
            <span className="text-zinc-500">Click keys or press Play to visualize both hands</span>
          )}
        </div>
      </div>

      {/* Expandable Interactive Piano Keys */}
      {isExpanded && (
        <div className="border-t border-zinc-800/80 bg-zinc-900/50 px-4 py-2.5 lg:px-5">
          <div className="mx-auto max-w-6xl overflow-x-auto pb-0.5">
            <div className="relative h-[88px] min-w-[680px] select-none overflow-hidden rounded-md border border-zinc-800 bg-zinc-950">
              {/* White Keys */}
              <div className="flex h-full w-full">
                {whiteKeys.map((k) => {
                  const isRight = rightSet.has(k.midi);
                  const isLeft = leftSet.has(k.midi);
                  const isC = k.midi % 12 === 0;
                  return (
                    <button
                      key={k.midi}
                      type="button"
                      onClick={() => onKeyClick(k.noteName)}
                      aria-label={`Piano key ${k.noteName}`}
                      style={{ width: `${whiteWidthPercent}%` }}
                      className={`relative flex h-full items-end justify-center border-r border-zinc-800/80 pb-1.5 transition-colors last:border-r-0 ${
                        isRight
                          ? 'bg-amber-400 text-zinc-950'
                          : isLeft
                            ? 'bg-sky-400 text-zinc-950'
                            : 'bg-zinc-200 text-zinc-600 hover:bg-zinc-100 active:bg-amber-300'
                      }`}
                    >
                      {isC && (
                        <span className="font-mono text-[9px] font-semibold leading-none">
                          {k.noteName}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Black Keys */}
              {blackKeys.map((k) => {
                const isRight = rightSet.has(k.midi);
                const isLeft = leftSet.has(k.midi);
                const leftPercent = (k.whiteIndex + 0.67) * whiteWidthPercent;
                const widthPercent = whiteWidthPercent * 0.66;
                return (
                  <button
                    key={k.midi}
                    type="button"
                    onClick={() => onKeyClick(k.noteName)}
                    aria-label={`Piano key ${k.noteName}`}
                    style={{
                      left: `${leftPercent}%`,
                      width: `${widthPercent}%`,
                    }}
                    className={`absolute top-0 z-10 h-[58%] rounded-b-[3px] border border-zinc-950 transition-colors ${
                      isRight
                        ? 'bg-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.55)]'
                        : isLeft
                          ? 'bg-sky-500 shadow-[0_0_10px_rgba(56,189,248,0.45)]'
                          : 'bg-zinc-900 hover:bg-zinc-800 active:bg-amber-500'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
