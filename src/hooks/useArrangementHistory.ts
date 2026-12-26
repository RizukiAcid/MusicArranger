import { useCallback, useEffect, useReducer } from 'react';
import type { Arrangement } from '../types/arrangement';
import { validateArrangementJson } from '../lib/arrangementValidation';
import { createDemoBallad } from '../lib/demoSong';

const STORAGE_KEY = 'piano-arranger:draft:v1';
const MAX_HISTORY = 60;

interface HistoryState {
  past: Arrangement[];
  present: Arrangement;
  future: Arrangement[];
}

type HistoryAction =
  | { type: 'COMMIT'; updater: (current: Arrangement) => Arrangement }
  | { type: 'REPLACE_PRESENT'; updater: (current: Arrangement) => Arrangement }
  | { type: 'PUSH_SNAPSHOT'; snapshot: Arrangement }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'RESET'; next: Arrangement };

function isUntouchedLegacyDemo(arr: Arrangement): boolean {
  if (arr.title !== 'Demo Ballad' || arr.bpm !== 92 || arr.key !== 'C' || arr.sections.length !== 2) {
    return false;
  }
  const [sec1, sec2] = arr.sections;
  if (sec1.name !== 'Verse' || sec2.name !== 'Chorus') return false;
  const vChords = sec1.bars.map((b) => b.chord).join('-');
  const cChords = sec2.bars.map((b) => b.chord).join('-');
  const hasAnyTwoHand = [...sec1.bars, ...sec2.bars].some(
    (b) => b.pattern !== undefined || (b.melody && b.melody.length > 0)
  );
  return vChords === 'C-Am-F-G' && cChords === 'F-G-Em-Am' && !hasAnyTwoHand;
}

function loadInitialArrangement(): Arrangement {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const validated = validateArrangementJson(saved);
      if (validated.ok) {
        if (isUntouchedLegacyDemo(validated.data)) {
          return createDemoBallad();
        }
        return validated.data;
      }
    }
  } catch {
    // Ignore storage read errors and fall back to Demo Ballad
  }
  return createDemoBallad();
}

function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case 'COMMIT': {
      const next = action.updater(state.present);
      if (next === state.present) return state;
      const past = [...state.past, state.present].slice(-MAX_HISTORY);
      return { past, present: next, future: [] };
    }
    case 'REPLACE_PRESENT': {
      const next = action.updater(state.present);
      if (next === state.present) return state;
      return { ...state, present: next };
    }
    case 'PUSH_SNAPSHOT': {
      const past = [...state.past, action.snapshot].slice(-MAX_HISTORY);
      return { ...state, past, future: [] };
    }
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const newPast = state.past.slice(0, -1);
      return {
        past: newPast,
        present: previous,
        future: [state.present, ...state.future].slice(0, MAX_HISTORY),
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      const newFuture = state.future.slice(1);
      return {
        past: [...state.past, state.present].slice(-MAX_HISTORY),
        present: next,
        future: newFuture,
      };
    }
    case 'RESET': {
      const past = [...state.past, state.present].slice(-MAX_HISTORY);
      return { past, present: action.next, future: [] };
    }
    default:
      return state;
  }
}

export function useArrangementHistory() {
  const [state, dispatch] = useReducer(historyReducer, undefined, () => ({
    past: [],
    present: loadInitialArrangement(),
    future: [],
  }));

  // Auto-save working draft to local browser storage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.present));
    } catch {
      // Ignore quota errors
    }
  }, [state.present]);

  const commit = useCallback((updater: (current: Arrangement) => Arrangement) => {
    dispatch({ type: 'COMMIT', updater });
  }, []);

  const replacePresent = useCallback((updater: (current: Arrangement) => Arrangement) => {
    dispatch({ type: 'REPLACE_PRESENT', updater });
  }, []);

  const pushSnapshot = useCallback((snapshot: Arrangement) => {
    dispatch({ type: 'PUSH_SNAPSHOT', snapshot });
  }, []);

  const undo = useCallback(() => {
    dispatch({ type: 'UNDO' });
  }, []);

  const redo = useCallback(() => {
    dispatch({ type: 'REDO' });
  }, []);

  const resetToDemo = useCallback(() => {
    dispatch({ type: 'RESET', next: createDemoBallad() });
  }, []);

  return {
    arrangement: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    commit,
    replacePresent,
    pushSnapshot,
    undo,
    redo,
    resetToDemo,
  };
}
