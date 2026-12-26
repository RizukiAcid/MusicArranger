import type { Arrangement } from '../types/arrangement';

let idCounter = 1;

export function createId(prefix: 'sec' | 'bar'): string {
  const rand = Math.random().toString(36).slice(2, 7);
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}-${rand}`;
}

export function createDemoBallad(): Arrangement {
  return {
    version: '1.0',
    title: 'Demo Ballad',
    key: 'C',
    mode: 'major',
    bpm: 92,
    timeSignature: '4/4',
    sections: [
      {
        id: 'sec-1',
        name: 'Verse',
        bars: [
          {
            id: 'bar-1',
            chord: 'C',
            voicing: 'open',
            beats: 4,
            pattern: 'ballad-arpeggio',
            melody: [
              { note: 'E5', beats: 1.5 },
              { note: 'G5', beats: 0.5 },
              { note: 'E5', beats: 1 },
              { note: 'D5', beats: 1 },
            ],
          },
          {
            id: 'bar-2',
            chord: 'Am',
            voicing: 'open',
            beats: 4,
            pattern: 'ballad-arpeggio',
            melody: [
              { note: 'C5', beats: 2 },
              { note: 'E5', beats: 1 },
              { note: 'D5', beats: 1 },
            ],
          },
          {
            id: 'bar-3',
            chord: 'F',
            voicing: 'open',
            beats: 4,
            pattern: 'ballad-arpeggio',
            melody: [
              { note: 'A4', beats: 1.5 },
              { note: 'C5', beats: 0.5 },
              { note: 'F5', beats: 1 },
              { note: 'E5', beats: 1 },
            ],
          },
          {
            id: 'bar-4',
            chord: 'G',
            voicing: 'open',
            beats: 4,
            pattern: 'ballad-arpeggio',
            melody: [
              { note: 'D5', beats: 2.5 },
              { note: 'rest', beats: 0.5 },
              { note: 'G4', beats: 1 },
            ],
          },
        ],
      },
      {
        id: 'sec-2',
        name: 'Chorus',
        bars: [
          {
            id: 'bar-5',
            chord: 'F',
            voicing: 'open',
            beats: 4,
            pattern: 'cinematic-roll',
            melody: [
              { note: 'A5', beats: 1.5 },
              { note: 'G5', beats: 0.5 },
              { note: 'F5', beats: 1 },
              { note: 'E5', beats: 1 },
            ],
          },
          {
            id: 'bar-6',
            chord: 'G',
            voicing: 'open',
            beats: 4,
            pattern: 'cinematic-roll',
            melody: [
              { note: 'G5', beats: 2 },
              { note: 'D5', beats: 1 },
              { note: 'F5', beats: 1 },
            ],
          },
          {
            id: 'bar-7',
            chord: 'Em',
            voicing: 'open',
            beats: 4,
            pattern: 'cinematic-roll',
            melody: [
              { note: 'E5', beats: 1.5 },
              { note: 'G5', beats: 0.5 },
              { note: 'B5', beats: 1 },
              { note: 'G5', beats: 1 },
            ],
          },
          {
            id: 'bar-8',
            chord: 'Am',
            voicing: 'open',
            beats: 4,
            pattern: 'cinematic-roll',
            melody: [
              { note: 'A5', beats: 2 },
              { note: 'E5', beats: 1.5 },
              { note: 'rest', beats: 0.5 },
            ],
          },
        ],
      },
    ],
  };
}
