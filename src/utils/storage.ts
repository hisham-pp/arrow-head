import { normalizeLevelNumber } from '../engine/progression';
import type {
  ActiveSessionSnapshot,
  Difficulty,
  GameMode,
  GlobalAnalytics,
  PersistedAppState,
} from '../types/game';

const STATE_STORAGE_KEY = 'arrow-knot:state:v3';
const CURRENT_VERSION = 3;

function createEmptyCompletedByDifficulty(): Record<Difficulty, number> {
  return {
    easy: 0,
    normal: 0,
    hard: 0,
    mastery: 0,
    extreme: 0,
  };
}

export function createDefaultPersistedState(): PersistedAppState {
  return {
    version: CURRENT_VERSION,
    currentLevel: 1,
    mode: 'classic',
    soundEnabled: true,
    analytics: {
      totalArrowsReleased: 0,
      totalLevelsCompleted: 0,
      totalMistakes: 0,
      totalHintsUsed: 0,
      totalPlayTimeMs: 0,
      currentWinStreak: 0,
      bestWinStreak: 0,
      cleanSolves: 0,
      largestGridCleared: 0,
      completedByDifficulty: createEmptyCompletedByDifficulty(),
    },
    activeSession: null,
  };
}

function sanitizeSession(raw: unknown): ActiveSessionSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<ActiveSessionSnapshot>;
  if (typeof s.levelNumber !== 'number' || !Array.isArray(s.clearedIds)) {
    return null;
  }

  const clearedIds = s.clearedIds.filter((id): id is string => typeof id === 'string');
  const crackedIds = Array.isArray(s.crackedIds)
    ? s.crackedIds.filter((id): id is string => typeof id === 'string')
    : [];
  const mode: GameMode = s.mode === 'zen' ? 'zen' : 'classic';
  const status =
    s.status === 'won' || s.status === 'lost' ? s.status : 'playing';

  return {
    levelNumber: normalizeLevelNumber(s.levelNumber),
    mode,
    clearedIds,
    crackedIds,
    mistakes: typeof s.mistakes === 'number' && s.mistakes >= 0 ? s.mistakes : 0,
    hintsUsed: typeof s.hintsUsed === 'number' && s.hintsUsed >= 0 ? s.hintsUsed : 0,
    hearts: typeof s.hearts === 'number' && s.hearts >= 0 ? s.hearts : 3,
    streak: typeof s.streak === 'number' && s.streak >= 0 ? s.streak : 0,
    elapsedMs: typeof s.elapsedMs === 'number' && s.elapsedMs >= 0 ? s.elapsedMs : 0,
    status,
  };
}

export function loadAppState(): PersistedAppState {
  const defaults = createDefaultPersistedState();
  try {
    const raw = window.localStorage.getItem(STATE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedAppState> | null;
    if (!parsed || parsed.version !== CURRENT_VERSION) {
      return defaults;
    }

    const rawAnalytics = parsed.analytics;
    const num = (val: unknown, fallback = 0) =>
      typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : fallback;

    const rawByDiff = rawAnalytics?.completedByDifficulty;
    const completedByDifficulty: Record<Difficulty, number> = {
      easy: num(rawByDiff?.easy),
      normal: num(rawByDiff?.normal),
      hard: num(rawByDiff?.hard),
      mastery: num(rawByDiff?.mastery),
      extreme: num(rawByDiff?.extreme),
    };

    const analytics: GlobalAnalytics = {
      totalArrowsReleased: num(rawAnalytics?.totalArrowsReleased),
      totalLevelsCompleted: num(rawAnalytics?.totalLevelsCompleted),
      totalMistakes: num(rawAnalytics?.totalMistakes),
      totalHintsUsed: num(rawAnalytics?.totalHintsUsed),
      totalPlayTimeMs: num(rawAnalytics?.totalPlayTimeMs),
      currentWinStreak: num(rawAnalytics?.currentWinStreak),
      bestWinStreak: num(rawAnalytics?.bestWinStreak),
      cleanSolves: num(rawAnalytics?.cleanSolves),
      largestGridCleared: num(rawAnalytics?.largestGridCleared),
      completedByDifficulty,
    };

    return {
      version: CURRENT_VERSION,
      currentLevel:
        typeof parsed.currentLevel === 'number'
          ? normalizeLevelNumber(parsed.currentLevel)
          : 1,
      mode: parsed.mode === 'zen' ? 'zen' : 'classic',
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      analytics,
      activeSession: sanitizeSession(parsed.activeSession),
    };
  } catch {
    return defaults;
  }
}

export function saveAppState(state: PersistedAppState): void {
  try {
    window.localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore restricted/full storage gracefully.
  }
}

export function computeStars(mistakes: number, hintsUsed: number): 1 | 2 | 3 {
  if (mistakes === 0 && hintsUsed === 0) return 3;
  if (mistakes + hintsUsed <= 2) return 2;
  return 1;
}
