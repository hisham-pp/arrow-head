export type Direction = 'up' | 'right' | 'down' | 'left';

export interface Coord {
  readonly x: number;
  readonly y: number;
}

export type ArrowPaletteId =
  | 'coral'
  | 'cobalt'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'cyan';

export type ArrowStyle = 'slim' | 'standard' | 'bold';

export type TailStyle = 'round' | 'notch' | 'cap';

export interface Arrow {
  readonly id: string;
  /** Ordered grid coordinates from tail (index 0) to head (last index). Minimum length 2. */
  readonly cells: readonly Coord[];
  /** Direct cardinal exit direction of the arrowhead. */
  readonly direction: Direction;
  /** Visual color identifier assigned via adjacency graph coloring. */
  readonly color: ArrowPaletteId;
  /** Visual stroke weight class for item variety. */
  readonly style: ArrowStyle;
  /** Tail ornament style for visual variety. */
  readonly tailStyle: TailStyle;
  /** Taps required to launch: 1 = standard, 2 = armored (crack then launch). */
  readonly armor: 1 | 2;
  /** Optional ID of a Key arrow that must be released before this arrow unlocks. */
  readonly lockedByArrowId?: string;
  /** True when releasing this arrow unlocks a padlocked arrow. */
  readonly isKey?: boolean;
}

export type Difficulty = 'easy' | 'normal' | 'hard' | 'mastery' | 'extreme';

export type GameMode = 'classic' | 'zen';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface PuzzleMetrics {
  readonly arrowCount: number;
  readonly obstacleCount: number;
  readonly fillRatio: number;
  readonly maxChainDepth: number;
  readonly initialFreeCount: number;
}

export interface PuzzleDefinition {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly width: number;
  readonly height: number;
  readonly difficulty: Difficulty;
  readonly levelNumber: number;
  readonly seed: number;
  readonly arrows: readonly Arrow[];
  readonly obstacles: readonly Coord[];
  readonly metrics: PuzzleMetrics;
}

export type GameStatus = 'playing' | 'won' | 'lost';

export interface BlockedFeedback {
  readonly arrowId: string;
  readonly reason: 'ray' | 'locked';
  readonly blockerArrowId?: string;
  readonly keyArrowId?: string;
  readonly impactCell: Coord;
  readonly travelCells: number;
  readonly startedAt: number;
  readonly nonce: number;
}

export interface ExitingArrow {
  readonly arrow: Arrow;
  readonly startedAt: number;
}

export interface ActiveSessionSnapshot {
  readonly levelNumber: number;
  readonly mode: GameMode;
  readonly clearedIds: readonly string[];
  readonly crackedIds: readonly string[];
  readonly mistakes: number;
  readonly hintsUsed: number;
  readonly hearts: number;
  readonly streak: number;
  readonly elapsedMs: number;
  readonly status: GameStatus;
}

export interface GlobalAnalytics {
  readonly totalArrowsReleased: number;
  readonly totalLevelsCompleted: number;
  readonly totalMistakes: number;
  readonly totalHintsUsed: number;
  readonly totalPlayTimeMs: number;
  readonly currentWinStreak: number;
  readonly bestWinStreak: number;
  readonly cleanSolves: number;
  readonly largestGridCleared: number;
  readonly completedByDifficulty: Readonly<Record<Difficulty, number>>;
}

export interface PersistedAppState {
  readonly version: number;
  readonly currentLevel: number;
  readonly mode: GameMode;
  readonly soundEnabled: boolean;
  readonly analytics: GlobalAnalytics;
  readonly activeSession: ActiveSessionSnapshot | null;
}
