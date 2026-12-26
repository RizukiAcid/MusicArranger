import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Copy, GripVertical, Plus, Repeat, Trash2 } from 'lucide-react';
import {
  SECTION_PRESETS,
  type Bar,
  type LoopMode,
  type ModeType,
  type Section,
} from '../types/arrangement';
import { BarInspector } from './BarInspector';
import { BarSlotCard } from './BarSlotCard';

interface SectionCardProps {
  section: Section;
  startBarNumber: number;
  songKey: string;
  mode: ModeType;
  isActiveSection: boolean;
  loopMode: LoopMode;
  playingBarId: string | null;
  activeBeat: number;
  selectedBarId: string | null;
  selectedMelodyIndex: number | null;
  pianoClickEntry: boolean;
  hoveredBarIdForPalette: string | null;
  isDraggingChordOrBar: boolean;
  canDeleteSection: boolean;
  onSelectSection: (sectionId: string) => void;
  onRenameSection: (sectionId: string, name: string) => void;
  onDuplicateSection: (sectionId: string) => void;
  onDeleteSection: (sectionId: string) => void;
  onAddBar: (sectionId: string) => void;
  onSelectBar: (sectionId: string, barId: string) => void;
  onCloseInspector: () => void;
  onSelectMelodyIndex: (index: number | null) => void;
  onTogglePianoClickEntry: () => void;
  onUpdateBar: (
    sectionId: string,
    barId: string,
    updates: Partial<Pick<Bar, 'chord' | 'voicing' | 'beats' | 'pattern' | 'melody' | 'notes'>>
  ) => void;
  onDuplicateBar: (sectionId: string, barId: string) => void;
  onDeleteBar: (sectionId: string, barId: string) => void;
  onAuditionBar: (bar: Bar) => void;
  onAuditionNote: (noteName: string) => void;
}

export const SectionCard: React.FC<SectionCardProps> = ({
  section,
  startBarNumber,
  songKey,
  mode,
  isActiveSection,
  loopMode,
  playingBarId,
  activeBeat,
  selectedBarId,
  selectedMelodyIndex,
  pianoClickEntry,
  hoveredBarIdForPalette,
  isDraggingChordOrBar,
  canDeleteSection,
  onSelectSection,
  onRenameSection,
  onDuplicateSection,
  onDeleteSection,
  onAddBar,
  onSelectBar,
  onCloseInspector,
  onSelectMelodyIndex,
  onTogglePianoClickEntry,
  onUpdateBar,
  onDuplicateBar,
  onDeleteBar,
  onAuditionBar,
  onAuditionNote,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef: setSortableRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: section.id,
    data: {
      type: 'section',
      sectionId: section.id,
      section,
    },
  });

  const { setNodeRef: setDropRef, isOver: isOverDropSlot } = useDroppable({
    id: `section-drop-${section.id}`,
    data: {
      type: 'section-drop',
      sectionId: section.id,
    },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const totalBeats = section.bars.reduce((sum, b) => sum + b.beats, 0);
  const selectedBarIndex = section.bars.findIndex((b) => b.id === selectedBarId);
  const selectedBar = selectedBarIndex >= 0 ? section.bars[selectedBarIndex] : null;

  const isLoopTarget = loopMode === 'section' && isActiveSection;

  return (
    <section
      ref={setSortableRef}
      style={style}
      onClick={() => onSelectSection(section.id)}
      className={`rounded-xl border transition-colors ${
        isDragging
          ? 'z-30 border-amber-500/80 bg-zinc-900 opacity-50'
          : isLoopTarget
            ? 'border-amber-500/50 bg-zinc-900/75'
            : isActiveSection
              ? 'border-zinc-700 bg-zinc-900/65'
              : 'border-zinc-800 bg-zinc-900/45 hover:border-zinc-700/80'
      }`}
    >
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag section ${section.name}`}
            title="Drag to reorder section"
            className="flex h-7 w-7 shrink-0 cursor-grab items-center justify-center rounded text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-zinc-200 active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4" />
          </button>

          {/* Section Type Quick Preset Selector */}
          <select
            aria-label="Section type preset"
            value={SECTION_PRESETS.includes(section.name as (typeof SECTION_PRESETS)[number]) ? section.name : ''}
            onChange={(e) => {
              if (e.target.value) {
                onRenameSection(section.id, e.target.value);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="h-7 rounded-md border border-zinc-800 bg-zinc-950 px-2 text-xs font-medium text-zinc-300 focus:border-amber-500/60 focus:outline-none"
          >
            <option value="" disabled>
              Type
            </option>
            {SECTION_PRESETS.map((preset) => (
              <option key={preset} value={preset}>
                {preset}
              </option>
            ))}
          </select>

          {/* Editable Section Name */}
          <input
            type="text"
            value={section.name}
            onChange={(e) => onRenameSection(section.id, e.target.value)}
            onClick={(e) => e.stopPropagation()}
            aria-label="Section name"
            className="font-display min-w-[96px] max-w-[180px] rounded-md border border-transparent bg-transparent px-2 py-0.5 text-sm font-semibold text-zinc-100 hover:border-zinc-800 hover:bg-zinc-950/60 focus:border-amber-500/60 focus:bg-zinc-950 focus:outline-none"
          />

          {/* Quiet Unboxed Metadata */}
          <div className="hidden items-center gap-1.5 text-xs text-zinc-500 sm:flex tabular-nums">
            <span>
              {section.bars.length} {section.bars.length === 1 ? 'bar' : 'bars'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{totalBeats} beats</span>
            {isLoopTarget && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-amber-400">Looping</span>
              </>
            )}
          </div>
        </div>

        {/* Section Actions */}
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => onSelectSection(section.id)}
            title="Set as active section for section looping"
            className={`flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              isActiveSection
                ? 'border-amber-500/45 bg-amber-500/12 text-amber-300'
                : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
            }`}
          >
            <Repeat className="h-3 w-3" />
            <span className="hidden sm:inline">{isActiveSection ? 'Active' : 'Focus'}</span>
          </button>

          <button
            type="button"
            onClick={() => onAddBar(section.id)}
            title="Add bar to section"
            className="flex h-7 items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950/70 px-2 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-amber-400" />
            <span>Bar</span>
          </button>

          <button
            type="button"
            onClick={() => onDuplicateSection(section.id)}
            title="Duplicate section"
            aria-label={`Duplicate ${section.name}`}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950/70 text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onDeleteSection(section.id)}
            disabled={!canDeleteSection}
            title={canDeleteSection ? 'Delete section' : 'Keep at least one section'}
            aria-label={`Delete ${section.name}`}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950/70 text-zinc-400 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Horizontal Wrapping Bar Grid */}
      <div className="p-4">
        <SortableContext items={section.bars.map((b) => b.id)} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {section.bars.map((bar, idx) => (
              <BarSlotCard
                key={bar.id}
                bar={bar}
                sectionId={section.id}
                barNumber={startBarNumber + idx}
                isPlaying={playingBarId === bar.id}
                activeBeat={activeBeat}
                isSelected={selectedBarId === bar.id}
                isPaletteHovering={hoveredBarIdForPalette === bar.id}
                onSelect={onSelectBar}
                onAudition={onAuditionBar}
              />
            ))}

            {/* Droppable Add-Bar / Empty Drop Slot */}
            <button
              ref={setDropRef}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAddBar(section.id);
              }}
              className={`flex min-h-[118px] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed p-3 text-center transition-colors ${
                isOverDropSlot
                  ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                  : isDraggingChordOrBar
                    ? 'border-amber-500/45 bg-amber-500/5 text-amber-300/90'
                    : 'border-zinc-800 bg-zinc-950/40 text-zinc-500 hover:border-zinc-700 hover:bg-zinc-900/60 hover:text-zinc-300'
              }`}
            >
              <Plus className="h-4 w-4" />
              <span className="text-xs font-medium">
                {isOverDropSlot
                  ? 'Drop chord here'
                  : section.bars.length === 0
                    ? 'Drop chord or add bar'
                    : 'Add bar'}
              </span>
            </button>
          </div>
        </SortableContext>

        {/* Compact Inline Bar Inspector */}
        {selectedBar && (
          <BarInspector
            bar={selectedBar}
            sectionName={section.name}
            barNumber={startBarNumber + selectedBarIndex}
            songKey={songKey}
            mode={mode}
            pianoClickEntry={pianoClickEntry}
            selectedMelodyIndex={selectedMelodyIndex}
            onSelectMelodyIndex={onSelectMelodyIndex}
            onTogglePianoClickEntry={onTogglePianoClickEntry}
            onUpdateBar={(updates) => onUpdateBar(section.id, selectedBar.id, updates)}
            onAuditionBar={(override) => onAuditionBar(override ?? selectedBar)}
            onAuditionNote={onAuditionNote}
            onDuplicate={() => onDuplicateBar(section.id, selectedBar.id)}
            onDelete={() => onDeleteBar(section.id, selectedBar.id)}
            onClose={onCloseInspector}
          />
        )}
      </div>
    </section>
  );
};
