import * as Tone from 'tone';
import {
  DEFAULT_LEFT_HAND_PATTERN,
  type Arrangement,
  type Bar,
  type LoopMode,
  type SampleLoadState,
  type TimeSignatureType,
  type VoicingType,
} from '../types/arrangement';
import {
  buildLeftHandPatternEvents,
  chordToNotes,
  noteNameToMidi,
} from './musicTheory';

const SALAMANDER_BASE_URL = 'https://tonejs.github.io/audio/salamander/';

const SALAMANDER_URLS: Record<string, string> = {
  A1: 'A1.mp3',
  C2: 'C2.mp3',
  'D#2': 'Ds2.mp3',
  'F#2': 'Fs2.mp3',
  A2: 'A2.mp3',
  C3: 'C3.mp3',
  'D#3': 'Ds3.mp3',
  'F#3': 'Fs3.mp3',
  A3: 'A3.mp3',
  C4: 'C4.mp3',
  'D#4': 'Ds4.mp3',
  'F#4': 'Fs4.mp3',
  A4: 'A4.mp3',
  C5: 'C5.mp3',
  'D#5': 'Ds5.mp3',
  'F#5': 'Fs5.mp3',
  A5: 'A5.mp3',
  C6: 'C6.mp3',
};

export interface PlaybackCallbacks {
  onActiveBarChange: (barId: string | null, beatIndex: number) => void;
  onHandNotesChange: (hand: 'left' | 'right', midiNotes: number[]) => void;
}

class PianoAudioEngine {
  private sampler: Tone.Sampler | null = null;
  private fallbackSynth: Tone.PolySynth | null = null;
  private metronomeHigh: Tone.Synth | null = null;
  private metronomeLow: Tone.Synth | null = null;
  private reverb: Tone.Reverb | null = null;
  private limiter: Tone.Limiter | null = null;

  private sampleState: SampleLoadState = 'idle';
  private useFallback = false;
  private metronomeEnabled = false;
  private initStarted = false;
  private scheduleGeneration = 0;

  private sampleListeners = new Set<(state: SampleLoadState) => void>();

  public subscribeSampleState(listener: (state: SampleLoadState) => void): () => void {
    this.sampleListeners.add(listener);
    listener(this.sampleState);
    return () => {
      this.sampleListeners.delete(listener);
    };
  }

  private setSampleState(next: SampleLoadState) {
    this.sampleState = next;
    this.sampleListeners.forEach((fn) => fn(next));
  }

  public setMetronomeEnabled(enabled: boolean) {
    this.metronomeEnabled = enabled;
  }

  public initializeInstruments(): void {
    if (this.initStarted) return;
    this.initStarted = true;
    this.setSampleState('loading');

    this.limiter = new Tone.Limiter(-1.5).toDestination();

    // Subtle concert hall reverb for natural acoustic piano bloom
    this.reverb = new Tone.Reverb({
      decay: 2.8,
      preDelay: 0.022,
      wet: 0.24,
    }).connect(this.limiter);

    // Warm piano-like fallback synth with natural sustain-pedal release
    this.fallbackSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: {
        type: 'fmsine',
        modulationType: 'triangle',
        harmonicity: 2,
        modulationIndex: 1.05,
      },
      envelope: {
        attack: 0.012,
        decay: 0.75,
        sustain: 0.24,
        release: 2.1,
      },
    });
    this.fallbackSynth.maxPolyphony = 48;
    this.fallbackSynth.volume.value = -7;
    this.fallbackSynth.connect(this.reverb);

    // Subtle acoustic-style studio metronome clicks
    this.metronomeHigh = new Tone.Synth({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.02 },
    }).connect(this.limiter);
    this.metronomeHigh.volume.value = -10;

    this.metronomeLow = new Tone.Synth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.035, sustain: 0, release: 0.02 },
    }).connect(this.limiter);
    this.metronomeLow.volume.value = -14;

    // Network load guard for Salamander CDN samples (non-musical HTTP fallback timeout)
    let settled = false;
    const loadTimeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        this.useFallback = true;
        this.setSampleState('fallback');
      }
    }, 10000);

    try {
      this.sampler = new Tone.Sampler({
        urls: SALAMANDER_URLS,
        baseUrl: SALAMANDER_BASE_URL,
        // Generous sustain-pedal release so arpeggios and polyphonic passages blend naturally
        release: 2.2,
        onload: () => {
          if (!settled) {
            settled = true;
            window.clearTimeout(loadTimeout);
            this.useFallback = false;
            this.setSampleState('loaded');
          }
        },
        onerror: () => {
          if (!settled) {
            settled = true;
            window.clearTimeout(loadTimeout);
            this.useFallback = true;
            this.setSampleState('fallback');
          }
        },
      }).connect(this.reverb);
      this.sampler.volume.value = -1.5;
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(loadTimeout);
        this.useFallback = true;
        this.setSampleState('fallback');
      }
    }
  }

  private getActiveInstrument(): Tone.Sampler | Tone.PolySynth | null {
    if (!this.initStarted) {
      this.initializeInstruments();
    }
    if (!this.useFallback && this.sampler && this.sampler.loaded) {
      return this.sampler;
    }
    return this.fallbackSynth;
  }

  public async unlockAudio(): Promise<void> {
    if (!this.initStarted) {
      this.initializeInstruments();
    }
    if (Tone.getContext().state !== 'running') {
      await Tone.start();
    }
  }

  public releaseAll(): void {
    try {
      this.sampler?.releaseAll();
      this.fallbackSynth?.releaseAll();
    } catch {
      // ignore if audio context not yet active
    }
  }

  /**
   * Auditions a chord from the Chord Palette.
   */
  public async auditionChord(
    chordSymbol: string,
    voicing: VoicingType,
    onNotes?: (hand: 'left' | 'right', midiNotes: number[]) => void
  ): Promise<void> {
    await this.unlockAudio();
    const instrument = this.getActiveInstrument();
    if (!instrument) return;

    const now = Tone.now();
    const notes = chordToNotes(chordSymbol, voicing);
    const midis = notes.map((n) => noteNameToMidi(n)).filter((m): m is number => m !== null);
    notes.forEach((note, idx) => {
      instrument.triggerAttackRelease(note, '2n', now + idx * 0.015, idx === 0 ? 0.68 : 0.6);
    });
    onNotes?.('left', midis);
  }

  /**
   * Auditions a single bar: uses exact polyphonic MIDI `bar.notes` when present,
   * otherwise previews the bar's two-hand chord pattern + opening melody.
   */
  public async auditionBar(
    bar: Bar,
    bpm: number,
    timeSignature: TimeSignatureType,
    onHandNotes?: (hand: 'left' | 'right', midiNotes: number[]) => void
  ): Promise<void> {
    await this.unlockAudio();
    const instrument = this.getActiveInstrument();
    if (!instrument) return;

    const now = Tone.now();
    const beatSec = timeSignature === '6/8' ? 60 / bpm / 2 : 60 / bpm;

    // Exact polyphonic MIDI bar preview
    if (bar.notes && bar.notes.length > 0) {
      const lhMidis: number[] = [];
      const rhMidis: number[] = [];
      for (const n of bar.notes) {
        const midi = noteNameToMidi(n.pitch);
        if (midi === null) continue;
        const startTime = now + n.startBeat * beatSec;
        const dur = Math.max(0.16, n.durationBeats * beatSec);
        const vel = Math.max(0.12, Math.min(1, n.velocity));
        instrument.triggerAttackRelease(n.pitch, dur, startTime, vel);
        if (n.hand === 'right') {
          rhMidis.push(midi);
        } else {
          lhMidis.push(midi);
        }
      }
      if (lhMidis.length > 0) onHandNotes?.('left', Array.from(new Set(lhMidis)));
      if (rhMidis.length > 0) onHandNotes?.('right', Array.from(new Set(rhMidis)));
      return;
    }

    // Standard chord + left-hand pattern + melody preview
    const pattern = bar.pattern ?? DEFAULT_LEFT_HAND_PATTERN;
    const previewBeats = Math.min(bar.beats, timeSignature === '6/8' ? 6 : 2.5);

    const lhEvents = buildLeftHandPatternEvents(
      bar.chord,
      bar.voicing,
      pattern,
      previewBeats,
      timeSignature
    );
    const lhMidis: number[] = [];
    lhEvents.forEach((ev) => {
      const startTime = now + ev.beatOffset * beatSec;
      const dur = Math.max(0.35, ev.durationBeats * beatSec);
      ev.notes.forEach((note, idx) => {
        const roll = (ev.rollOffsetSec ?? 0) * idx;
        instrument.triggerAttackRelease(note, dur, startTime + roll, ev.velocity);
      });
      lhMidis.push(...ev.midis);
    });
    onHandNotes?.('left', Array.from(new Set(lhMidis)));

    if (bar.melody && bar.melody.length > 0) {
      let mCursor = 0;
      const rhMidis: number[] = [];
      for (const m of bar.melody) {
        if (mCursor >= previewBeats) break;
        if (m.note.toLowerCase() !== 'rest') {
          const midi = noteNameToMidi(m.note);
          if (midi !== null) {
            const startTime = now + mCursor * beatSec;
            const dur = Math.max(0.25, m.beats * beatSec * 0.96);
            instrument.triggerAttackRelease(m.note, dur, startTime, 0.88);
            rhMidis.push(midi);
          }
        }
        mCursor += m.beats;
      }
      if (rhMidis.length > 0) {
        onHandNotes?.('right', Array.from(new Set(rhMidis)));
      }
    }
  }

  public async auditionNote(
    note: string,
    onNotes?: (hand: 'left' | 'right', midiNotes: number[]) => void
  ): Promise<void> {
    await this.unlockAudio();
    const instrument = this.getActiveInstrument();
    if (!instrument) return;
    instrument.triggerAttackRelease(note, '4n', Tone.now(), 0.84);
    const midi = noteNameToMidi(note);
    if (midi !== null) {
      onNotes?.(midi >= 60 ? 'right' : 'left', [midi]);
    }
  }

  public setBpm(bpm: number): void {
    const clamped = Math.max(40, Math.min(220, bpm));
    Tone.getTransport().bpm.rampTo(clamped, 0.04);
  }

  /**
   * Schedules exact polyphonic `bar.notes` when present, or falls back to
   * two-hand `chord` + `pattern` + `melody` scheduling, all exclusively on Tone.Transport.
   */
  public scheduleArrangement(
    arrangement: Arrangement,
    loopMode: LoopMode,
    activeSectionId: string | null,
    callbacks: PlaybackCallbacks
  ): { totalBars: number } {
    if (!this.initStarted) {
      this.initializeInstruments();
    }

    this.scheduleGeneration += 1;
    const gen = this.scheduleGeneration;

    const transport = Tone.getTransport();
    transport.cancel(0);
    transport.bpm.value = Math.max(40, Math.min(220, arrangement.bpm));

    const ppq = transport.PPQ; // 192 ticks per quarter note
    const isCompoundEighth = arrangement.timeSignature === '6/8';
    const ticksPerBeat = isCompoundEighth ? ppq / 2 : ppq;

    if (arrangement.timeSignature === '3/4') {
      transport.timeSignature = [3, 4];
    } else if (arrangement.timeSignature === '6/8') {
      transport.timeSignature = [6, 8];
    } else {
      transport.timeSignature = [4, 4];
    }

    let barsToPlay: Bar[] = [];
    if (loopMode === 'section' && activeSectionId) {
      const target = arrangement.sections.find((s) => s.id === activeSectionId);
      if (target && target.bars.length > 0) {
        barsToPlay = target.bars;
      }
    }
    if (barsToPlay.length === 0) {
      barsToPlay = arrangement.sections.flatMap((s) => s.bars);
    }

    if (barsToPlay.length === 0) {
      transport.loop = false;
      return { totalBars: 0 };
    }

    // Track polyphonic note-on / note-off counts per hand for exact MIDI bars
    const activePolyCounts: Record<'left' | 'right', Map<number, number>> = {
      left: new Map(),
      right: new Map(),
    };

    const resetPolyVisuals = () => {
      activePolyCounts.left.clear();
      activePolyCounts.right.clear();
    };

    let cursorTicks = 0;

    for (const bar of barsToPlay) {
      const safeBeats = Math.max(1, Number(bar.beats) || 4);
      const barStartTick = cursorTicks;
      const barTicks = Math.round(safeBeats * ticksPerBeat);

      const hasExactNotes = Array.isArray(bar.notes) && bar.notes.length > 0;

      if (hasExactNotes && bar.notes) {
        // Clear any lingering poly visual state cleanly on bar boundary
        transport.schedule((time) => {
          Tone.getDraw().schedule(() => {
            if (gen !== this.scheduleGeneration) return;
            resetPolyVisuals();
            callbacks.onHandNotesChange('left', []);
            callbacks.onHandNotesChange('right', []);
          }, time);
        }, `${barStartTick}i`);

        for (const note of bar.notes) {
          const midi = noteNameToMidi(note.pitch);
          if (midi === null) continue;

          const startOffsetTicks = Math.max(0, Math.round(note.startBeat * ticksPerBeat));
          const noteStartTick = barStartTick + startOffsetTicks;
          if (noteStartTick >= barStartTick + barTicks) continue;

          const durTicks = Math.max(16, Math.round(note.durationBeats * ticksPerBeat));
          // Keep visual release inside the bar boundary so looped playback never leaves stuck keys
          const visualEndTick = Math.min(
            barStartTick + barTicks - 4,
            noteStartTick + Math.max(16, Math.round(durTicks * 0.92))
          );

          const hand = note.hand;
          const vel = Math.max(0.12, Math.min(1, note.velocity));

          transport.schedule((time) => {
            const inst = this.getActiveInstrument();
            if (inst) {
              const durSec = Math.max(0.1, Tone.Time(`${durTicks}i`).toSeconds());
              inst.triggerAttackRelease(note.pitch, durSec, time, vel);
            }

            Tone.getDraw().schedule(() => {
              if (gen !== this.scheduleGeneration) return;
              const map = activePolyCounts[hand];
              map.set(midi, (map.get(midi) ?? 0) + 1);
              callbacks.onHandNotesChange(hand, Array.from(map.keys()));
            }, time);
          }, `${noteStartTick}i`);

          if (visualEndTick > noteStartTick) {
            transport.schedule((time) => {
              Tone.getDraw().schedule(() => {
                if (gen !== this.scheduleGeneration) return;
                const map = activePolyCounts[hand];
                const prev = map.get(midi) ?? 0;
                if (prev <= 1) {
                  map.delete(midi);
                } else {
                  map.set(midi, prev - 1);
                }
                callbacks.onHandNotesChange(hand, Array.from(map.keys()));
              }, time);
            }, `${visualEndTick}i`);
          }
        }
      } else {
        // Fallback: standard two-hand chord + left-hand pattern + right-hand melody playback
        const pattern = bar.pattern ?? DEFAULT_LEFT_HAND_PATTERN;

        const lhEvents = buildLeftHandPatternEvents(
          bar.chord,
          bar.voicing,
          pattern,
          safeBeats,
          arrangement.timeSignature
        );

        lhEvents.forEach((ev) => {
          const eventTick = barStartTick + Math.round(ev.beatOffset * ticksPerBeat);
          if (eventTick >= barStartTick + barTicks) return;

          const durTicks = Math.max(24, Math.round(ev.durationBeats * ticksPerBeat));

          transport.schedule((time) => {
            const inst = this.getActiveInstrument();
            if (!inst) return;
            const holdSec = Math.max(0.24, Tone.Time(`${durTicks}i`).toSeconds());

            ev.notes.forEach((note, idx) => {
              const roll = (ev.rollOffsetSec ?? 0) * idx;
              const vel = Math.max(0.35, Math.min(0.7, ev.velocity));
              inst.triggerAttackRelease(note, holdSec, time + roll, vel);
            });

            Tone.getDraw().schedule(() => {
              if (gen !== this.scheduleGeneration) return;
              callbacks.onHandNotesChange('left', ev.midis);
            }, time);
          }, `${eventTick}i`);
        });

        if (bar.melody && bar.melody.length > 0) {
          let melodyBeatCursor = 0;

          bar.melody.forEach((mNote, idx) => {
            if (melodyBeatCursor >= safeBeats) return;
            const noteDurationBeats = Math.min(mNote.beats, safeBeats - melodyBeatCursor);
            const noteStartTick = barStartTick + Math.round(melodyBeatCursor * ticksPerBeat);
            const noteDurTicks = Math.max(24, Math.round(noteDurationBeats * ticksPerBeat * 0.96));
            const isRest = mNote.note.trim().toLowerCase() === 'rest';
            const midi = isRest ? null : noteNameToMidi(mNote.note);

            transport.schedule((time) => {
              if (!isRest && midi !== null) {
                const inst = this.getActiveInstrument();
                if (inst) {
                  const durSec = Math.max(0.18, Tone.Time(`${noteDurTicks}i`).toSeconds());
                  const velocity = idx === 0 ? 0.92 : 0.86;
                  inst.triggerAttackRelease(mNote.note, durSec, time, velocity);
                }
              }

              Tone.getDraw().schedule(() => {
                if (gen !== this.scheduleGeneration) return;
                callbacks.onHandNotesChange('right', !isRest && midi !== null ? [midi] : []);
              }, time);
            }, `${noteStartTick}i`);

            melodyBeatCursor += mNote.beats;
          });

          if (melodyBeatCursor < safeBeats) {
            const endTick = barStartTick + Math.round(melodyBeatCursor * ticksPerBeat);
            transport.schedule((time) => {
              Tone.getDraw().schedule(() => {
                if (gen !== this.scheduleGeneration) return;
                callbacks.onHandNotesChange('right', []);
              }, time);
            }, `${endTick}i`);
          }
        } else {
          transport.schedule((time) => {
            Tone.getDraw().schedule(() => {
              if (gen !== this.scheduleGeneration) return;
              callbacks.onHandNotesChange('right', []);
            }, time);
          }, `${barStartTick}i`);
        }
      }

      // Per-beat playhead updates & optional metronome clicks
      const wholeBeats = Math.max(1, Math.floor(safeBeats));
      for (let b = 0; b < wholeBeats; b++) {
        const beatTick = barStartTick + Math.round(b * ticksPerBeat);
        const barId = bar.id;
        const beatIdx = b;
        const isAccent = beatIdx === 0 || (isCompoundEighth && beatIdx === 3);

        transport.schedule((time) => {
          if (this.metronomeEnabled) {
            if (isAccent) {
              this.metronomeHigh?.triggerAttackRelease('C6', '32n', time, 0.72);
            } else {
              this.metronomeLow?.triggerAttackRelease('G5', '32n', time, 0.42);
            }
          }

          Tone.getDraw().schedule(() => {
            if (gen !== this.scheduleGeneration) return;
            callbacks.onActiveBarChange(barId, beatIdx);
          }, time);
        }, `${beatTick}i`);
      }

      cursorTicks += barTicks;
    }

    transport.loopStart = 0;
    transport.loopEnd = `${cursorTicks}i`;
    transport.loop = true;

    return { totalBars: barsToPlay.length };
  }

  public async play(): Promise<void> {
    await this.unlockAudio();
    const transport = Tone.getTransport();
    if (transport.state !== 'started') {
      transport.start('+0.03');
    }
  }

  public pause(): void {
    const transport = Tone.getTransport();
    if (transport.state === 'started') {
      transport.pause();
    }
    this.releaseAll();
  }

  public stop(): void {
    this.scheduleGeneration += 1;
    const transport = Tone.getTransport();
    transport.stop();
    transport.position = 0;
    this.releaseAll();
  }

  public getTransportTicks(): number {
    return Tone.getTransport().ticks;
  }

  public setTransportTicks(ticks: number): void {
    const transport = Tone.getTransport();
    const loopEndTicks = Tone.Time(transport.loopEnd).toTicks();
    if (loopEndTicks > 0) {
      transport.ticks = ticks % loopEndTicks;
    } else {
      transport.ticks = 0;
    }
  }
}

export const audioEngine = new PianoAudioEngine();
