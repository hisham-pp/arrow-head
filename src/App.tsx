import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ControlDock } from './components/ControlDock/ControlDock';
import { HowToPlayDialog } from './components/Dialogs/HowToPlayDialog';
import { ResultDialog } from './components/Dialogs/ResultDialog';
import { SettingsDialog } from './components/Dialogs/SettingsDialog';
import { GameBoard } from './components/GameBoard/GameBoard';
import { Header } from './components/Header/Header';
import { HomePage } from './components/HomePage/HomePage';
import { HudBar } from './components/HudBar/HudBar';
import { DIRECTION_LABELS } from './engine/directions';
import { generateLevelPuzzle } from './engine/generator';
import {
  findNearestArrow,
  findNextArrowInDirection,
} from './engine/navigation';
import { DIFFICULTY_META } from './engine/progression';
import { useAppRoute, type AppPage } from './hooks/useAppRoute';
import { MAX_CLASSIC_HEARTS, useGameSession } from './hooks/useGameSession';
import { useSound } from './hooks/useSound';
import { useTheme } from './hooks/useTheme';
import type {
  ActiveSessionSnapshot,
  Direction,
  GameMode,
  PersistedAppState,
  PuzzleDefinition,
} from './types/game';
import { loadAppState, saveAppState } from './utils/storage';

type ActiveModal = 'help' | 'settings' | null;

export function App() {
  const [persisted, setPersisted] = useState<PersistedAppState>(() => loadAppState());

  const initialContext = useMemo(() => {
    const lvl = persisted.currentLevel;
    const puzzle = generateLevelPuzzle(lvl);
    const matchingSnapshot =
      persisted.activeSession &&
      persisted.activeSession.levelNumber === lvl &&
      persisted.activeSession.status !== 'won'
        ? persisted.activeSession
        : null;
    return { puzzle, matchingSnapshot };
    // Compute once on mount from persisted progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const {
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
  } = useGameSession(
    initialContext.puzzle,
    persisted.mode,
    initialContext.matchingSnapshot,
  );

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [resultVisible, setResultVisible] = useState(false);
  const [focusedArrowId, setFocusedArrowId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const handlePopPage = useCallback(
    (nextPage: AppPage) => {
      setActiveModal(null);
      setResultVisible(false);
      setFocusedArrowId(null);
      if (nextPage === 'play' && state.puzzle.levelNumber !== persisted.currentLevel) {
        const puzzle = generateLevelPuzzle(persisted.currentLevel);
        const snap =
          persisted.activeSession &&
          persisted.activeSession.levelNumber === persisted.currentLevel &&
          persisted.activeSession.status !== 'won'
            ? persisted.activeSession
            : null;
        loadPuzzle(puzzle, persisted.mode, snap);
      }
    },
    [
      state.puzzle.levelNumber,
      persisted.currentLevel,
      persisted.activeSession,
      persisted.mode,
      loadPuzzle,
    ],
  );

  const { page, navigateHome, navigatePlay } = useAppRoute(handlePopPage);

  const theme = useTheme();
  const sound = useSound(persisted.soundEnabled);
  const winDialogTimerRef = useRef<number | null>(null);

  const cancelWinDialogTimer = useCallback(() => {
    if (winDialogTimerRef.current !== null) {
      window.clearTimeout(winDialogTimerRef.current);
      winDialogTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => cancelWinDialogTimer(), [cancelWinDialogTimer]);

  const updatePersisted = useCallback(
    (updater: (prev: PersistedAppState) => PersistedAppState) => {
      setPersisted((prev) => {
        const next = updater(prev);
        saveAppState(next);
        return next;
      });
    },
    [],
  );

  useEffect(() => {
    if (page === 'home') {
      document.title = 'Arrow Knot — Untangle the Arrows';
    } else {
      const diffLabel = DIFFICULTY_META[state.puzzle.difficulty].label;
      document.title = `Level ${state.puzzle.levelNumber} (${diffLabel}) | Arrow Knot`;
    }
  }, [page, state.puzzle.levelNumber, state.puzzle.difficulty]);

  useEffect(() => {
    const flushSession = () => {
      if (page !== 'play' || state.status === 'won') return;
      const snapshot: ActiveSessionSnapshot = {
        levelNumber: state.puzzle.levelNumber,
        mode: state.mode,
        clearedIds: state.clearedIds,
        crackedIds: state.crackedIds,
        mistakes: state.mistakes,
        hintsUsed: state.hintsUsed,
        hearts: state.hearts,
        streak: state.streak,
        elapsedMs:
          state.startedAt !== null
            ? state.baseElapsedMs + Math.max(0, performance.now() - state.startedAt)
            : state.elapsedMs,
        status: state.status,
      };
      updatePersisted((prev) => ({
        ...prev,
        activeSession: snapshot,
      }));
    };

    window.addEventListener('beforeunload', flushSession);
    return () => window.removeEventListener('beforeunload', flushSession);
  }, [
    page,
    state.puzzle.levelNumber,
    state.mode,
    state.clearedIds,
    state.crackedIds,
    state.mistakes,
    state.hintsUsed,
    state.hearts,
    state.streak,
    state.startedAt,
    state.baseElapsedMs,
    state.elapsedMs,
    state.status,
    updatePersisted,
  ]);

  const startCurrentLevelOnPlay = useCallback(
    (targetLevel: number) => {
      cancelWinDialogTimer();
      setResultVisible(false);
      setActiveModal(null);
      setFocusedArrowId(null);

      const puzzle = generateLevelPuzzle(targetLevel);
      const matchingSnapshot =
        persisted.activeSession &&
        persisted.activeSession.levelNumber === targetLevel &&
        persisted.activeSession.status !== 'won'
          ? persisted.activeSession
          : null;

      if (
        state.puzzle.levelNumber !== targetLevel ||
        state.status === 'won'
      ) {
        loadPuzzle(puzzle, persisted.mode, matchingSnapshot);
      }

      navigatePlay();
      setAnnouncement(
        `Level ${puzzle.levelNumber}, ${DIFFICULTY_META[puzzle.difficulty].label}, ${puzzle.width} by ${puzzle.height}, ${puzzle.arrows.length} arrows.`,
      );
    },
    [
      cancelWinDialogTimer,
      persisted.activeSession,
      persisted.mode,
      state.puzzle.levelNumber,
      state.status,
      loadPuzzle,
      navigatePlay,
    ],
  );

  const handlePlayFromHome = useCallback(() => {
    sound.playTap();
    startCurrentLevelOnPlay(persisted.currentLevel);
  }, [sound, startCurrentLevelOnPlay, persisted.currentLevel]);

  const handleGoHome = useCallback(() => {
    cancelWinDialogTimer();
    setResultVisible(false);
    setFocusedArrowId(null);
    sound.playTap();

    if (page === 'play' && state.status !== 'won') {
      const snapshot: ActiveSessionSnapshot = {
        levelNumber: state.puzzle.levelNumber,
        mode: state.mode,
        clearedIds: state.clearedIds,
        crackedIds: state.crackedIds,
        mistakes: state.mistakes,
        hintsUsed: state.hintsUsed,
        hearts: state.hearts,
        streak: state.streak,
        elapsedMs:
          state.startedAt !== null
            ? state.baseElapsedMs + Math.max(0, performance.now() - state.startedAt)
            : state.elapsedMs,
        status: state.status,
      };
      updatePersisted((prev) => ({
        ...prev,
        activeSession: snapshot,
      }));
    }

    navigateHome();
  }, [
    cancelWinDialogTimer,
    sound,
    page,
    state,
    updatePersisted,
    navigateHome,
  ]);

  const recordLevelVictory = useCallback(
    (puzzle: PuzzleDefinition, finalElapsedMs: number, mistakes: number, hintsUsed: number) => {
      const nextLevel = puzzle.levelNumber + 1;
      const diff = puzzle.difficulty;

      updatePersisted((prev) => {
        const nextStreak = prev.analytics.currentWinStreak + 1;
        const nextBestStreak = Math.max(prev.analytics.bestWinStreak, nextStreak);
        const isClean = mistakes === 0 && hintsUsed === 0;

        return {
          ...prev,
          currentLevel: nextLevel,
          analytics: {
            ...prev.analytics,
            totalArrowsReleased: prev.analytics.totalArrowsReleased + 1,
            totalLevelsCompleted: prev.analytics.totalLevelsCompleted + 1,
            totalPlayTimeMs: prev.analytics.totalPlayTimeMs + finalElapsedMs,
            currentWinStreak: nextStreak,
            bestWinStreak: nextBestStreak,
            cleanSolves: prev.analytics.cleanSolves + (isClean ? 1 : 0),
            largestGridCleared: Math.max(
              prev.analytics.largestGridCleared,
              puzzle.width,
            ),
            completedByDifficulty: {
              ...prev.analytics.completedByDifficulty,
              [diff]: prev.analytics.completedByDifficulty[diff] + 1,
            },
          },
          activeSession: null,
        };
      });
    },
    [updatePersisted],
  );

  const handleActivateArrow = useCallback(
    (arrowId: string) => {
      const outcome = attemptLaunchArrow(arrowId);
      if (outcome.kind === 'ignored') return;

      if (outcome.kind === 'cracked') {
        sound.playCrack();
        setAnnouncement(
          `Armor cracked on ${outcome.arrow.color} arrow. Activate again to launch.`,
        );
        const nextCracked = [...state.crackedIds, outcome.arrow.id];
        const snapshot: ActiveSessionSnapshot = {
          levelNumber: state.puzzle.levelNumber,
          mode: state.mode,
          clearedIds: state.clearedIds,
          crackedIds: nextCracked,
          mistakes: state.mistakes,
          hintsUsed: state.hintsUsed,
          hearts: state.hearts,
          streak: state.streak,
          elapsedMs: outcome.nextElapsedMs,
          status: 'playing',
        };
        updatePersisted((prev) => ({
          ...prev,
          activeSession: snapshot,
        }));
        return;
      }

      if (outcome.kind === 'locked') {
        sound.playLocked();
        setAnnouncement(
          'Arrow is padlocked. Release its matching golden key arrow first.',
        );
        return;
      }

      if (outcome.kind === 'cleared') {
        // Advance keyboard focus smoothly to the nearest remaining arrow.
        const remainingAfter = remainingArrows.filter((a) => a.id !== outcome.arrow.id);
        const clearedHead =
          outcome.arrow.cells[outcome.arrow.cells.length - 1] ?? { x: 0, y: 0 };
        const nextFocus = findNearestArrow(clearedHead, remainingAfter);
        setFocusedArrowId(nextFocus?.id ?? null);

        if (outcome.won) {
          sound.playWin();
          setAnnouncement(
            `All ${state.puzzle.arrows.length} arrows released! Level ${state.puzzle.levelNumber} complete.`,
          );
          recordLevelVictory(
            state.puzzle,
            outcome.nextElapsedMs,
            state.mistakes,
            state.hintsUsed,
          );
          cancelWinDialogTimer();
          winDialogTimerRef.current = window.setTimeout(() => {
            setResultVisible(true);
            winDialogTimerRef.current = null;
          }, 380);
        } else {
          if (outcome.unlockedAny) {
            sound.playUnlock();
          } else {
            sound.playClear();
          }
          const left = remainingAfter.length;
          setAnnouncement(
            outcome.unlockedAny
              ? `${outcome.arrow.color} key arrow released! A padlocked arrow unlocked. ${left} remaining.`
              : `${outcome.arrow.color} arrow released. ${left} remaining.`,
          );
          const nextCleared = [...state.clearedIds, outcome.arrow.id];
          const snapshot: ActiveSessionSnapshot = {
            levelNumber: state.puzzle.levelNumber,
            mode: state.mode,
            clearedIds: nextCleared,
            crackedIds: state.crackedIds,
            mistakes: state.mistakes,
            hintsUsed: state.hintsUsed,
            hearts: state.hearts,
            streak: outcome.streak,
            elapsedMs: outcome.nextElapsedMs,
            status: 'playing',
          };
          updatePersisted((prev) => ({
            ...prev,
            analytics: {
              ...prev.analytics,
              totalArrowsReleased: prev.analytics.totalArrowsReleased + 1,
            },
            activeSession: snapshot,
          }));
        }
        return;
      }

      const blocker = remainingArrows.find((a) => a.id === outcome.blockerId);
      setAnnouncement(
        blocker
          ? `Path blocked by ${blocker.color} arrow.`
          : 'Path is blocked by another arrow.',
      );

      const nextMistakes = state.mistakes + 1;
      const nextHearts =
        state.mode === 'classic' ? Math.max(0, state.hearts - 1) : state.hearts;
      const snapshot: ActiveSessionSnapshot = {
        levelNumber: state.puzzle.levelNumber,
        mode: state.mode,
        clearedIds: state.clearedIds,
        crackedIds: state.crackedIds,
        mistakes: nextMistakes,
        hintsUsed: state.hintsUsed,
        hearts: nextHearts,
        streak: 0,
        elapsedMs: outcome.nextElapsedMs,
        status: outcome.lost ? 'lost' : 'playing',
      };

      updatePersisted((prev) => ({
        ...prev,
        analytics: {
          ...prev.analytics,
          totalMistakes: prev.analytics.totalMistakes + 1,
          currentWinStreak: outcome.lost ? 0 : prev.analytics.currentWinStreak,
        },
        activeSession: snapshot,
      }));

      if (outcome.lost) {
        sound.playLoss();
        cancelWinDialogTimer();
        winDialogTimerRef.current = window.setTimeout(() => {
          setResultVisible(true);
          winDialogTimerRef.current = null;
        }, 420);
      } else {
        sound.playBlocked();
      }
    },
    [
      attemptLaunchArrow,
      sound,
      state.puzzle,
      state.mistakes,
      state.hintsUsed,
      state.clearedIds,
      state.crackedIds,
      state.mode,
      state.hearts,
      state.streak,
      remainingArrows,
      recordLevelVictory,
      cancelWinDialogTimer,
      updatePersisted,
    ],
  );

  const handleNavigateDirection = useCallback(
    (dir: Direction) => {
      if (state.status !== 'playing' || remainingArrows.length === 0) return;
      const next = findNextArrowInDirection(
        focusedArrowId,
        remainingArrows,
        dir,
        state.puzzle.width,
        state.puzzle.height,
      );
      if (next && next.id !== focusedArrowId) {
        setFocusedArrowId(next.id);
        sound.playSelect();
        const head = next.cells[next.cells.length - 1];
        setAnnouncement(
          `Selected ${next.color} arrow pointing ${DIRECTION_LABELS[next.direction]}, column ${(head?.x ?? 0) + 1} row ${(head?.y ?? 0) + 1}.`,
        );
      }
    },
    [
      state.status,
      remainingArrows,
      focusedArrowId,
      state.puzzle.width,
      state.puzzle.height,
      sound,
    ],
  );

  const handleUndo = useCallback(() => {
    if (state.status !== 'playing' || state.clearedIds.length === 0) return;
    const restoredId = state.clearedIds[state.clearedIds.length - 1] ?? null;
    undo();
    sound.playUndo();
    if (restoredId) setFocusedArrowId(restoredId);
    setAnnouncement('Last released arrow restored.');

    const nextCleared = state.clearedIds.slice(0, -1);
    const snapshot: ActiveSessionSnapshot = {
      levelNumber: state.puzzle.levelNumber,
      mode: state.mode,
      clearedIds: nextCleared,
      crackedIds: state.crackedIds,
      mistakes: state.mistakes,
      hintsUsed: state.hintsUsed,
      hearts: state.hearts,
      streak: 0,
      elapsedMs: state.elapsedMs,
      status: 'playing',
    };
    updatePersisted((prev) => ({
      ...prev,
      analytics: {
        ...prev.analytics,
        totalArrowsReleased: Math.max(0, prev.analytics.totalArrowsReleased - 1),
      },
      activeSession: snapshot,
    }));
  }, [state, undo, sound, updatePersisted]);

  const handleHint = useCallback(() => {
    const res = requestHint();
    if (!res) return;
    sound.playHint();
    setFocusedArrowId(res.arrow.id);
    setAnnouncement(
      `Hint: ${res.arrow.color} arrow pointing ${DIRECTION_LABELS[res.arrow.direction]}. Press Enter or Space to move.`,
    );
    if (res.isNewHint) {
      const snapshot: ActiveSessionSnapshot = {
        levelNumber: state.puzzle.levelNumber,
        mode: state.mode,
        clearedIds: state.clearedIds,
        crackedIds: state.crackedIds,
        mistakes: state.mistakes,
        hintsUsed: state.hintsUsed + 1,
        hearts: state.hearts,
        streak: state.streak,
        elapsedMs: state.elapsedMs,
        status: 'playing',
      };
      updatePersisted((prev) => ({
        ...prev,
        analytics: {
          ...prev.analytics,
          totalHintsUsed: prev.analytics.totalHintsUsed + 1,
        },
        activeSession: snapshot,
      }));
    }
  }, [requestHint, sound, state, updatePersisted]);

  const handleRestart = useCallback(() => {
    cancelWinDialogTimer();
    setResultVisible(false);
    setFocusedArrowId(null);
    restart();
    sound.playTap();
    setAnnouncement(`Restarted Level ${state.puzzle.levelNumber}.`);

    const freshSnapshot: ActiveSessionSnapshot = {
      levelNumber: state.puzzle.levelNumber,
      mode: state.mode,
      clearedIds: [],
      crackedIds: [],
      mistakes: 0,
      hintsUsed: 0,
      hearts: MAX_CLASSIC_HEARTS,
      streak: 0,
      elapsedMs: 0,
      status: 'playing',
    };
    updatePersisted((prev) => ({
      ...prev,
      activeSession: freshSnapshot,
    }));
  }, [
    cancelWinDialogTimer,
    restart,
    sound,
    state.puzzle.levelNumber,
    state.mode,
    updatePersisted,
  ]);

  const handleNextLevel = useCallback(() => {
    sound.playTap();
    startCurrentLevelOnPlay(persisted.currentLevel);
  }, [sound, startCurrentLevelOnPlay, persisted.currentLevel]);

  const handleChangeMode = useCallback(
    (mode: GameMode) => {
      setMode(mode);
      sound.playTap();
      if (mode === 'zen' && state.status === 'lost') {
        setResultVisible(false);
      }
      updatePersisted((prev) => ({
        ...prev,
        mode,
        activeSession: prev.activeSession
          ? {
              ...prev.activeSession,
              mode,
              status:
                mode === 'zen' && prev.activeSession.status === 'lost'
                  ? 'playing'
                  : prev.activeSession.status,
            }
          : null,
      }));
    },
    [setMode, sound, state.status, updatePersisted],
  );

  const handleToggleSound = useCallback(
    (soundEnabled: boolean) => {
      updatePersisted((prev) => ({ ...prev, soundEnabled }));
    },
    [updatePersisted],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (page !== 'play' || activeModal !== null || resultVisible) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // Let canvas handle its own arrow/Enter/Space events when already focused.
      const isCanvasFocused = target?.classList.contains('board-canvas');

      if (!isCanvasFocused) {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          handleNavigateDirection('up');
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleNavigateDirection('right');
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          handleNavigateDirection('down');
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleNavigateDirection('left');
          return;
        }
        if (e.key === 'Enter' && focusedArrowId && target?.tagName !== 'BUTTON') {
          e.preventDefault();
          handleActivateArrow(focusedArrowId);
          return;
        }
      }

      const key = e.key.toLowerCase();
      if (key === 'u') {
        e.preventDefault();
        handleUndo();
      } else if (key === 'h') {
        e.preventDefault();
        handleHint();
      } else if (key === 'r') {
        e.preventDefault();
        handleRestart();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    page,
    activeModal,
    resultVisible,
    focusedArrowId,
    handleUndo,
    handleHint,
    handleRestart,
    handleNavigateDirection,
    handleActivateArrow,
  ]);

  const headerLevelLabel = `Level ${state.puzzle.levelNumber} · ${DIFFICULTY_META[state.puzzle.difficulty].label}`;

  return (
    <>
      {page === 'home' ? (
        <HomePage
          appState={persisted}
          onPlay={handlePlayFromHome}
          onOpenHelp={() => setActiveModal('help')}
          onOpenSettings={() => setActiveModal('settings')}
        />
      ) : (
        <div className="app-shell">
          <Header
            puzzleTitle={headerLevelLabel}
            onGoHome={handleGoHome}
            onOpenHelp={() => setActiveModal('help')}
            onOpenSettings={() => setActiveModal('settings')}
          />

          <main className="app-main">
            <HudBar
              remainingCount={remainingArrows.length}
              totalCount={state.puzzle.arrows.length}
              mistakes={state.mistakes}
              hearts={state.hearts}
              mode={state.mode}
              difficulty={state.puzzle.difficulty}
              elapsedMs={state.elapsedMs}
              gridLabel={`${state.puzzle.width}×${state.puzzle.height}`}
            />

            <GameBoard
              key={state.puzzle.id}
              puzzle={state.puzzle}
              remainingArrows={remainingArrows}
              clearedSet={clearedSet}
              crackedSet={crackedSet}
              exitingArrows={state.exitingArrows}
              blockedFeedback={state.blockedFeedback}
              hintArrowId={state.hintArrowId}
              focusedArrowId={focusedArrowId}
              interactive={state.status === 'playing'}
              resolvedTheme={theme.resolvedTheme}
              announcement={announcement}
              onFocusArrow={setFocusedArrowId}
              onActivateArrow={handleActivateArrow}
              onNavigateDirection={handleNavigateDirection}
              onPruneExits={pruneExits}
              onZoomTap={sound.playTap}
            />

            <ControlDock
              canUndo={state.clearedIds.length > 0}
              status={state.status}
              hasNextLevel={true}
              onUndo={handleUndo}
              onHint={handleHint}
              onRestart={handleRestart}
              onNextLevel={handleNextLevel}
            />
          </main>
        </div>
      )}

      <HowToPlayDialog
        isOpen={activeModal === 'help'}
        onClose={() => setActiveModal(null)}
      />

      <SettingsDialog
        isOpen={activeModal === 'settings'}
        mode={persisted.mode}
        soundEnabled={persisted.soundEnabled}
        themePreference={theme.preference}
        systemTheme={theme.systemTheme}
        onChangeMode={handleChangeMode}
        onToggleSound={handleToggleSound}
        onChangeTheme={theme.setPreference}
        onClose={() => setActiveModal(null)}
      />

      <ResultDialog
        isOpen={
          page === 'play' &&
          resultVisible &&
          (state.status === 'won' || state.status === 'lost')
        }
        status={state.status}
        puzzleTitle={headerLevelLabel}
        elapsedMs={state.elapsedMs}
        mistakes={state.mistakes}
        hintsUsed={state.hintsUsed}
        arrowCount={state.puzzle.arrows.length}
        hasNextLevel={true}
        onNextLevel={handleNextLevel}
        onReplay={handleRestart}
        onGoHome={handleGoHome}
        onSwitchToZen={() => handleChangeMode('zen')}
        onDismiss={() => setResultVisible(false)}
      />
    </>
  );
}

export default App;
