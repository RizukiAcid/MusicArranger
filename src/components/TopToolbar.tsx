import React, { useRef } from 'react';
import {
  Braces,
  Download,
  FileAudio,
  Loader2,
  Menu,
  Pause,
  Piano,
  Play,
  Redo2,
  Repeat,
  RotateCcw,
  Square,
  Undo2,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  Arrangement,
  LoopMode,
  ModeType,
  PlaybackStatus,
  SampleLoadState,
  TimeSignatureType,
} from '../types/arrangement';
import { CHROMATIC_KEYS, TIME_SIGNATURES } from '../types/arrangement';

interface TopToolbarProps {
  arrangement: Arrangement;
  playbackStatus: PlaybackStatus;
  loopMode: LoopMode;
  metronomeEnabled: boolean;
  transposeOnKeyChange: boolean;
  sampleState: SampleLoadState;
  canUndo: boolean;
  canRedo: boolean;
  onTitleChange: (title: string) => void;
  onPlayPause: () => void;
  onStop: () => void;
  onLoopModeChange: (mode: LoopMode) => void;
  onMetronomeToggle: () => void;
  onBpmInput: (bpm: number) => void;
  onBpmSliderStart: () => void;
  onTimeSignatureChange: (ts: TimeSignatureType) => void;
  onKeyChange: (key: string, mode: ModeType) => void;
  onTransposeToggle: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onImportMidiFile: (file: File) => void;
  onImportFile: (file: File) => void;
  onExportJson: () => void;
  onOpenJsonModal: () => void;
  onResetDemo: () => void;
  onToggleMobilePalette: () => void;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  arrangement,
  playbackStatus,
  loopMode,
  metronomeEnabled,
  transposeOnKeyChange,
  sampleState,
  canUndo,
  canRedo,
  onTitleChange,
  onPlayPause,
  onStop,
  onLoopModeChange,
  onMetronomeToggle,
  onBpmInput,
  onBpmSliderStart,
  onTimeSignatureChange,
  onKeyChange,
  onTransposeToggle,
  onUndo,
  onRedo,
  onImportMidiFile,
  onImportFile,
  onExportJson,
  onOpenJsonModal,
  onResetDemo,
  onToggleMobilePalette,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const midiInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportFile(file);
    }
    e.target.value = '';
  };

  const handleMidiChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportMidiFile(file);
    }
    e.target.value = '';
  };

  const handleBpmNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = parseInt(e.target.value, 10);
    if (!Number.isNaN(parsed)) {
      onBpmInput(Math.max(40, Math.min(220, parsed)));
    }
  };

  return (
    <header className="shrink-0 border-b border-zinc-800 bg-zinc-950">
      {/* Row 1: Brand, Editable Song Title, History & File Actions */}
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 lg:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onToggleMobilePalette}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100 lg:hidden"
            aria-label="Toggle chord palette"
            title="Chord Palette"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex shrink-0 items-center gap-2 text-zinc-100">
            <div className="flex h-7 w-7 items-center justify-center rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Piano className="h-4 w-4" />
            </div>
            <span className="font-display hidden text-sm font-semibold tracking-tight whitespace-nowrap sm:inline">
              Piano Arranger
            </span>
          </div>

          <span className="hidden text-zinc-700 sm:inline" aria-hidden="true">
            /
          </span>

          <input
            type="text"
            value={arrangement.title}
            onChange={(e) => onTitleChange(e.target.value)}
            aria-label="Arrangement title"
            placeholder="Untitled Arrangement"
            className="font-display min-w-[140px] max-w-[280px] truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-zinc-100 transition-colors hover:border-zinc-800 hover:bg-zinc-900/70 focus:border-amber-500/60 focus:bg-zinc-900 focus:outline-none sm:text-base"
          />

          {/* Subtle sample status indicator (only during loading or fallback) */}
          {sampleState === 'loading' && (
            <div className="hidden items-center gap-1.5 text-xs text-zinc-400 xl:flex whitespace-nowrap shrink-0">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
              <span>Loading grand piano...</span>
            </div>
          )}
          {sampleState === 'fallback' && (
            <div className="hidden items-center gap-1.5 text-xs text-amber-400/90 xl:flex whitespace-nowrap shrink-0">
              <Volume2 className="h-3.5 w-3.5" />
              <span>Warm synth fallback</span>
            </div>
          )}
        </div>

        {/* Right: Undo/Redo, Reset, MIDI & JSON tools */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="flex items-center rounded-md border border-zinc-800 bg-zinc-900/80 p-0.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="flex h-7 w-7 items-center justify-center rounded text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className="flex h-7 w-7 items-center justify-center rounded text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onResetDemo}
            title="Restore Demo Ballad"
            className="hidden h-8 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900/80 px-2.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100 whitespace-nowrap shrink-0 md:flex"
          >
            <RotateCcw className="h-3.5 w-3.5 text-zinc-400" />
            <span>Demo</span>
          </button>

          <div className="mx-0.5 hidden h-5 w-px bg-zinc-800 sm:block" />

          <input
            ref={midiInputRef}
            type="file"
            accept=".mid,.midi,audio/midi,audio/x-midi"
            onChange={handleMidiChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => midiInputRef.current?.click()}
            title="Import standard MIDI (.mid) song"
            className="flex h-8 items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 text-xs font-medium text-amber-200 transition-colors hover:border-amber-400/70 hover:bg-amber-500/20 whitespace-nowrap shrink-0"
          >
            <FileAudio className="h-3.5 w-3.5 text-amber-400" />
            <span>Import MIDI</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import JSON file"
            className="flex h-8 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900/80 px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5 text-zinc-400" />
            <span className="hidden sm:inline">Import</span>
          </button>

          <button
            type="button"
            onClick={onExportJson}
            title="Export arrangement as JSON"
            className="flex h-8 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900/80 px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-zinc-400" />
            <span className="hidden sm:inline">Export</span>
          </button>

          <button
            type="button"
            onClick={onOpenJsonModal}
            title="View or edit raw JSON"
            className="flex h-8 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-800/90 px-2.5 text-xs font-medium text-zinc-100 transition-colors hover:border-amber-500/50 hover:text-amber-200 whitespace-nowrap shrink-0"
          >
            <Braces className="h-3.5 w-3.5 text-amber-400" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Row 2: Studio Transport, Tempo, Meter & Key Controls */}
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 border-t border-zinc-800/80 bg-zinc-900/45 px-4 py-2 lg:px-5">
        {/* Left: Transport + Loop + Metronome */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPlayPause}
              aria-label={playbackStatus === 'playing' ? 'Pause playback' : 'Play arrangement'}
              className={`flex h-9 items-center gap-2 rounded-md px-3.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                playbackStatus === 'playing'
                  ? 'bg-amber-400 text-zinc-950 shadow-[0_0_16px_rgba(245,158,11,0.28)] hover:bg-amber-300'
                  : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
              }`}
            >
              {playbackStatus === 'playing' ? (
                <>
                  <Pause className="h-3.5 w-3.5 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onStop}
              disabled={playbackStatus === 'stopped'}
              aria-label="Stop playback"
              title="Stop"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 transition-colors hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          </div>

          {/* Loop Mode Segmented Control */}
          <div
            className="flex items-center rounded-md border border-zinc-800 bg-zinc-950/90 p-0.5"
            role="group"
            aria-label="Loop scope"
          >
            <button
              type="button"
              onClick={() => onLoopModeChange('all')}
              className={`flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                loopMode === 'all'
                  ? 'bg-zinc-800 text-amber-400'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Repeat className="h-3 w-3" />
              <span>Loop All</span>
            </button>
            <button
              type="button"
              onClick={() => onLoopModeChange('section')}
              className={`flex h-7 items-center rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                loopMode === 'section'
                  ? 'bg-zinc-800 text-amber-400'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span>Active Section</span>
            </button>
          </div>

          {/* Metronome Toggle */}
          <button
            type="button"
            onClick={onMetronomeToggle}
            aria-pressed={metronomeEnabled}
            title="Toggle metronome click track"
            className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              metronomeEnabled
                ? 'border-amber-500/50 bg-amber-500/12 text-amber-300'
                : 'border-zinc-800 bg-zinc-950/80 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
            }`}
          >
            <span className="font-mono text-[11px] font-semibold">CLICK</span>
            <span className="text-[11px] opacity-80">{metronomeEnabled ? 'On' : 'Off'}</span>
          </button>
        </div>

        {/* Center/Right: BPM, Time Signature, Key & Transpose */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {/* BPM Control */}
          <div className="flex items-center gap-2">
            <label htmlFor="bpm-number" className="text-xs font-medium text-zinc-400 whitespace-nowrap">
              BPM
            </label>
            <input
              id="bpm-number"
              type="number"
              min={40}
              max={220}
              value={arrangement.bpm}
              onChange={handleBpmNumberChange}
              className="w-14 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-center font-mono text-xs font-semibold text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
            />
            <input
              type="range"
              min={40}
              max={220}
              value={arrangement.bpm}
              onPointerDown={onBpmSliderStart}
              onChange={(e) => onBpmInput(parseInt(e.target.value, 10))}
              aria-label="Tempo slider"
              className="studio-slider hidden w-24 sm:block"
            />
          </div>

          <div className="hidden h-5 w-px bg-zinc-800 sm:block" />

          {/* Time Signature */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-zinc-400 whitespace-nowrap">Meter</span>
            <div className="flex items-center rounded-md border border-zinc-800 bg-zinc-950/90 p-0.5">
              {TIME_SIGNATURES.map((ts) => (
                <button
                  key={ts}
                  type="button"
                  onClick={() => onTimeSignatureChange(ts)}
                  className={`h-7 rounded px-2 font-mono text-xs font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                    arrangement.timeSignature === ts
                      ? 'bg-zinc-800 text-amber-400'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {ts}
                </button>
              ))}
            </div>
          </div>

          <div className="hidden h-5 w-px bg-zinc-800 sm:block" />

          {/* Key & Mode + Transpose Toggle */}
          <div className="flex items-center gap-2">
            <label htmlFor="key-select" className="text-xs font-medium text-zinc-400 whitespace-nowrap">
              Key
            </label>
            <select
              id="key-select"
              value={arrangement.key}
              onChange={(e) => onKeyChange(e.target.value, arrangement.mode)}
              className="h-8 rounded-md border border-zinc-800 bg-zinc-950 px-2 font-mono text-xs font-semibold text-zinc-100 focus:border-amber-500/60 focus:outline-none"
            >
              {CHROMATIC_KEYS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>

            <div className="flex items-center rounded-md border border-zinc-800 bg-zinc-950/90 p-0.5">
              <button
                type="button"
                onClick={() => onKeyChange(arrangement.key, 'major')}
                className={`h-7 rounded px-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  arrangement.mode === 'major'
                    ? 'bg-zinc-800 text-amber-400'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Major
              </button>
              <button
                type="button"
                onClick={() => onKeyChange(arrangement.key, 'minor')}
                className={`h-7 rounded px-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  arrangement.mode === 'minor'
                    ? 'bg-zinc-800 text-amber-400'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Minor
              </button>
            </div>

            <button
              type="button"
              onClick={onTransposeToggle}
              aria-pressed={transposeOnKeyChange}
              title="Automatically transpose all chords when changing key"
              className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                transposeOnKeyChange
                  ? 'border-amber-500/50 bg-amber-500/12 text-amber-300'
                  : 'border-zinc-800 bg-zinc-950/80 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
              }`}
            >
              <span>Transpose Chords</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
