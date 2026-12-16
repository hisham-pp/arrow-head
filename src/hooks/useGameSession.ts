import { useCallback, useEffect, useMemo, useReducer } from 'react';
import { findFirstBlocker, pickBestHintArrow } from '../engine/solver';
import type {
  ActiveSessionSnapshot,
  Arrow,
  BlockedFeedback,
  ExitingArrow,
  GameMode,
  GameStatus,
  PuzzleDefinition,
} from '../types/game';

export const MAX_CLASSIC_HEARTS = 3;

export interface GameSessionState {
  readonly puzzle: PuzzleDefinition;
  readonly mode: GameMode;
  readonly clearedIds: readonly string[];
  readonly crackedIds: readonly string[];
  readonly exitingArrows: readonly ExitingArrow[];
  readonly blockedFeedback: BlockedFeedback | null;
  readonly hintArrowId: string | null;
  readonly mistakes: number;
  readonly hintsUsed: number;
  readonly hearts: number;
  readonly streak: number;
  readonly status: GameStatus;
  readonly startedAt: number | null;
  readonly baseElapsedMs: number;
  readonly elapsedMs: number;
  readonly feedbackNonce: number;
}

type SessionAction =
  | {
      type: 'LOAD_PUZZLE';
      puzzle: PuzzleDefinition;
      mode: GameMode;
      snapshot?: ActiveSessionSnapshot | null;
    }
  | { type: 'RESTART' }
  | { type: 'SET_MODE'; mode: GameMode }
  | { type: 'CRACK_ARMOR'; arrowId: string; now: number }
  | { type: 'CLEAR_ARROW'; arrow: Arrow; now: number }
  | {
      type: 'LOCKED_ARROW';
      arrowId: string;
      keyArrowId: string;
      impactCell: { readonly x: number; readonly y: number };
      now: number;
    }
  | {
      type: 'BLOCKED_ARROW';
      arrowId: string;
      blockerArrowId: string;
      impactCell: { readonly x: number; readonly y: number };
      travelCells: number;
      now: number;
    }
  | { type: 'UNDO' }
  | { type: 'SET_HINT'; arrowId: string }
  | { type: 'PRUNE_EXITS'; activeIds: readonly string[] }
  | { type: 'CLEAR_BLOCKED_FEEDBACK'; nonce: number }
  | { type: 'TICK_TIMER'; now: number };

function createInitialState(
  puzzle: PuzzleDefinition,
  mode: GameMode,
  snapshot?: ActiveSessionSnapshot | null,
): GameSessionState {
  if (
    snapshot &&
    snapshot.levelNumber === puzzle.levelNumber &&
    snapshot.status !== 'won'
  ) {
    const validIds = new Set(puzzle.arrows.map((a) => a.id));
    const clearedIds = snapshot.clearedIds.filter((id) => validIds.has(id));
    const crackedIds = (snapshot.crackedIds ?? []).filter((id) =>
      validIds.has(id),
    );
    const restoredMode = snapshot.mode ?? mode;
    const restoredStatus: GameStatus =
      restoredMode === 'classic' && snapshot.hearts <= 0 ? 'lost' : 'playing';

    return {
      puzzle,
      mode: restoredMode,
      clearedIds,
      crackedIds,
      exitingArrows: [],
      blockedFeedback: null,
      hintArrowId: null,
      mistakes: snapshot.mistakes,
      hintsUsed: snapshot.hintsUsed,
      hearts: Math.min(MAX_CLASSIC_HEARTS, Math.max(0, snapshot.hearts)),
      streak: snapshot.streak,
      status: restoredStatus,
      startedAt: null,
      baseElapsedMs: snapshot.elapsedMs,
      elapsedMs: snapshot.elapsedMs,
      feedbackNonce: 0,
    };
  }

  return {
    puzzle,
    mode,
    clearedIds: [],
    crackedIds: [],
    exitingArrows: [],
    blockedFeedback: null,
    hintArrowId: null,
    mistakes: 0,
    hintsUsed: 0,
    hearts: MAX_CLASSIC_HEARTS,
    streak: 0,
    status: 'playing',
    startedAt: null,
    baseElapsedMs: 0,
    elapsedMs: 0,
    feedbackNonce: 0,
  };
}

function sessionReducer(
  state: GameSessionState,
  action: SessionAction,
): GameSessionState {
  switch (action.type) {
    case 'LOAD_PUZZLE':
      return createInitialState(action.puzzle, action.mode, action.snapshot);

    case 'RESTART':
      return createInitialState(state.puzzle, state.mode, null);

    case 'SET_MODE': {
      if (action.mode === state.mode) return state;
      const shouldResumeFromLoss =
        action.mode === 'zen' && state.status === 'lost';
      return {
        ...state,
        mode: action.mode,
        hearts:
          action.mode === 'classic' && state.status === 'playing'
            ? Math.max(1, MAX_CLASSIC_HEARTS - Math.min(state.mistakes, 2))
            : state.hearts,
        status: shouldResumeFromLoss ? 'playing' : state.status,
      };
    }

    case 'CRACK_ARMOR': {
      if (state.status !== 'playing') return state;
      if (state.crackedIds.includes(action.arrowId)) return state;
      const startedAt = state.startedAt ?? action.now;
      const elapsedMs = state.baseElapsedMs + (action.now - startedAt);
      return {
        ...state,
        crackedIds: [...state.crackedIds, action.arrowId],
        blockedFeedback: null,
        startedAt,
        elapsedMs,
      };
    }

    case 'CLEAR_ARROW': {
      if (state.status !== 'playing') return state;
      if (state.clearedIds.includes(action.arrow.id)) return state;

      const startedAt = state.startedAt ?? action.now;
      const nextCleared = [...state.clearedIds, action.arrow.id];
      const won = nextCleared.length === state.puzzle.arrows.length;
      const elapsedMs = state.baseElapsedMs + (action.now - startedAt);

      return {
        ...state,
        clearedIds: nextCleared,
        exitingArrows: [
          ...state.exitingArrows.filter((e) => e.arrow.id !== action.arrow.id),
          { arrow: action.arrow, startedAt: action.now },
        ],
        blockedFeedback: null,
        hintArrowId:
          state.hintArrowId === action.arrow.id ? null : state.hintArrowId,
        streak: state.streak + 1,
        status: won ? 'won' : 'playing',
        startedAt,
        elapsedMs,
      };
    }

    case 'LOCKED_ARROW': {
      if (state.status !== 'playing') return state;
      const startedAt = state.startedAt ?? action.now;
      const nextNonce = state.feedbackNonce + 1;
      const elapsedMs = state.baseElapsedMs + (action.now - startedAt);

      return {
        ...state,
        startedAt,
        elapsedMs,
        feedbackNonce: nextNonce,
        blockedFeedback: {
          arrowId: action.arrowId,
          reason: 'locked',
          keyArrowId: action.keyArrowId,
          impactCell: action.impactCell,
          travelCells: 0,
          startedAt: action.now,
          nonce: nextNonce,
        },
      };
    }

    case 'BLOCKED_ARROW': {
      if (state.status !== 'playing') return state;
      const startedAt = state.startedAt ?? action.now;
      const nextMistakes = state.mistakes + 1;
      const nextHearts =
        state.mode === 'classic' ? Math.max(0, state.hearts - 1) : state.hearts;
      const lost = state.mode === 'classic' && nextHearts === 0;
      const nextNonce = state.feedbackNonce + 1;
      const elapsedMs = state.baseElapsedMs + (action.now - startedAt);

      return {
        ...state,
        mistakes: nextMistakes,
        hearts: nextHearts,
        streak: 0,
        status: lost ? 'lost' : 'playing',
        startedAt,
        elapsedMs,
        feedbackNonce: nextNonce,
        blockedFeedback: {
          arrowId: action.arrowId,
          reason: 'ray',
          blockerArrowId: action.blockerArrowId,
          impactCell: action.impactCell,
          travelCells: action.travelCells,
          startedAt: action.now,
          nonce: nextNonce,
        },
      };
    }

    case 'UNDO': {
      if (state.status !== 'playing' || state.clearedIds.length === 0) {
        return state;
      }
      const restoredId = state.clearedIds[state.clearedIds.length - 1];
      return {
        ...state,
        clearedIds: state.clearedIds.slice(0, -1),
        exitingArrows: state.exitingArrows.filter((e) => e.arrow.id !== restoredId),
        blockedFeedback: null,
        hintArrowId: null,
        streak: 0,
      };
    }

    case 'SET_HINT':
      if (state.status !== 'playing') return state;
      return {
        ...state,
        hintArrowId: action.arrowId,
        hintsUsed:
          state.hintArrowId === action.arrowId
            ? state.hintsUsed
            : state.hintsUsed + 1,
      };

    case 'PRUNE_EXITS': {
      const keep = new Set(action.activeIds);
      const next = state.exitingArrows.filter((e) => keep.has(e.arrow.id));
      if (next.length === state.exitingArrows.length) return state;
      return { ...state, exitingArrows: next };
    }

    case 'CLEAR_BLOCKED_FEEDBACK':
      if (!state.blockedFeedback || state.blockedFeedback.nonce !== action.nonce) {
        return state;
      }
      return { ...state, blockedFeedback: null };

    case 'TICK_TIMER':
      if (state.status !== 'playing' || state.startedAt === null) {
        return state;
      }
      return {
        ...state,
        elapsedMs: state.baseElapsedMs + Math.max(0, action.now - state.startedAt),
      };
  }
}

export type LaunchOutcome =
  | {
      kind: 'cleared';
      arrow: Arrow;
      unlockedAny: boolean;
      won: boolean;
      streak: number;
      nextElapsedMs: number;
    }
  | { kind: 'cracked'; arrow: Arrow; nextElapsedMs: number }
  | { kind: 'locked'; keyArrowId: string; nextElapsedMs: number }
  | { kind: 'blocked'; blockerId: string; lost: boolean; nextElapsedMs: number }
  | { kind: 'ignored' };

export function useGameSession(
  initialPuzzle: PuzzleDefinition,
  initialMode: GameMode,
  initialSnapshot?: ActiveSessionSnapshot | null,
) {
  const [state, dispatch] = useReducer(sessionReducer, undefined, () =>
    createInitialState(initialPuzzle, initialMode, initialSnapshot),
  );

  const clearedSet = useMemo(() => new Set(state.clearedIds), [state.clearedIds]);
  const crackedSet = useMemo(() => new Set(state.crackedIds), [state.crackedIds]);

  const remainingArrows = useMemo(
    () => state.puzzle.arrows.filter((a) => !clearedSet.has(a.id)),
    [state.puzzle.arrows, clearedSet],
  );

  useEffect(() => {
    if (state.status !== 'playing' || state.startedAt === null) return;
    const interval = window.setInterval(() => {
      dispatch({ type: 'TICK_TIMER', now: performance.now() });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [state.status, state.startedAt]);

  useEffect(() => {
    const fb = state.blockedFeedback;
    if (!fb) return;
    const timer = window.setTimeout(() => {
      dispatch({ type: 'CLEAR_BLOCKED_FEEDBACK', nonce: fb.nonce });
    }, 520);
    return () => window.clearTimeout(timer);
  }, [state.blockedFeedback]);

  const attemptLaunchArrow = useCallback(
    (arrowId: string): LaunchOutcome => {
      if (state.status !== 'playing') return { kind: 'ignored' };
      const arrow = remainingArrows.find((a) => a.id === arrowId);
      if (!arrow) return { kind: 'ignored' };

      const now = performance.now();
      const startedAt = state.startedAt ?? now;
      const nextElapsedMs = state.baseElapsedMs + Math.max(0, now - startedAt);

      // Check padlock first so player doesn't waste armor crack or heart on a locked arrow.
      if (arrow.lockedByArrowId && !clearedSet.has(arrow.lockedByArrowId)) {
        const head = arrow.cells[arrow.cells.length - 1] ?? { x: 0, y: 0 };
        dispatch({
          type: 'LOCKED_ARROW',
          arrowId: arrow.id,
          keyArrowId: arrow.lockedByArrowId,
          impactCell: head,
          now,
        });
        return {
          kind: 'locked',
          keyArrowId: arrow.lockedByArrowId,
          nextElapsedMs,
        };
      }

      // Armored arrows require cracking their shield on tap 1 before launching.
      if (arrow.armor === 2 && !crackedSet.has(arrow.id)) {
        dispatch({ type: 'CRACK_ARMOR', arrowId: arrow.id, now });
        return { kind: 'cracked', arrow, nextElapsedMs };
      }

      const blocker = findFirstBlocker(
        arrow,
        remainingArrows,
        state.puzzle.width,
        state.puzzle.height,
        undefined,
        state.puzzle.obstacles,
      );

      if (!blocker) {
        const won = state.clearedIds.length + 1 === state.puzzle.arrows.length;
        const nextStreak = state.streak + 1;
        const unlockedAny =
          Boolean(arrow.isKey) &&
          remainingArrows.some((a) => a.lockedByArrowId === arrow.id);
        dispatch({ type: 'CLEAR_ARROW', arrow, now });
        return {
          kind: 'cleared',
          arrow,
          unlockedAny,
          won,
          streak: nextStreak,
          nextElapsedMs,
        };
      }

      if (blocker.reason === 'locked') {
        dispatch({
          type: 'LOCKED_ARROW',
          arrowId: arrow.id,
          keyArrowId: blocker.blockerArrow.id,
          impactCell: blocker.impactCell,
          now,
        });
        return {
          kind: 'locked',
          keyArrowId: blocker.blockerArrow.id,
          nextElapsedMs,
        };
      }

      const lost = state.mode === 'classic' && state.hearts <= 1;
      dispatch({
        type: 'BLOCKED_ARROW',
        arrowId: arrow.id,
        blockerArrowId: blocker.blockerArrow.id,
        impactCell: blocker.impactCell,
        travelCells: blocker.travelCells,
        now,
      });
      return {
        kind: 'blocked',
        blockerId: blocker.blockerArrow.id,
        lost,
        nextElapsedMs,
      };
    },
    [
      state.status,
      state.startedAt,
      state.baseElapsedMs,
      state.puzzle.width,
      state.puzzle.height,
      state.puzzle.obstacles,
      state.puzzle.arrows.length,
      state.clearedIds.length,
      state.streak,
      state.mode,
      state.hearts,
      remainingArrows,
      clearedSet,
      crackedSet,
    ],
  );

  const undo = useCallback(() => {
    dispatch({ type: 'UNDO' });
  }, []);

  const requestHint = useCallback((): { arrow: Arrow; isNewHint: boolean } | null => {
    if (state.status !== 'playing') return null;
    const best = pickBestHintArrow(
      remainingArrows,
      state.puzzle.width,
      state.puzzle.height,
      state.puzzle.obstacles,
    );
    if (!best) return null;
    const isNewHint = state.hintArrowId !== best.id;
    dispatch({ type: 'SET_HINT', arrowId: best.id });
    return { arrow: best, isNewHint };
  }, [
    state.status,
    state.hintArrowId,
    remainingArrows,
    state.puzzle.width,
    state.puzzle.height,
    state.puzzle.obstacles,
  ]);

  const restart = useCallback(() => {
    dispatch({ type: 'RESTART' });
  }, []);

  const loadPuzzle = useCallback(
    (
      puzzle: PuzzleDefinition,
      mode: GameMode,
      snapshot?: ActiveSessionSnapshot | null,
    ) => {
      dispatch({ type: 'LOAD_PUZZLE', puzzle, mode, snapshot });
    },
    [],
  );

  const setMode = useCallback((mode: GameMode) => {
    dispatch({ type: 'SET_MODE', mode });
  }, []);

  const pruneExits = useCallback((activeIds: readonly string[]) => {
    dispatch({ type: 'PRUNE_EXITS', activeIds });
  }, []);

  return {
    state,
    remainingArrows,
    clearedSet,
    crackedSet,
    attemptLaunchArrow,
    undo,
    requestHint,
    restart,
    loadPuzzle,
    setMode,
    pruneExits,
  } as const;
}
