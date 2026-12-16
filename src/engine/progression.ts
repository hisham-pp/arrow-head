import type { Difficulty } from '../types/game';

export const DIFFICULTIES: readonly Difficulty[] = [
  'easy',
  'normal',
  'hard',
  'mastery',
  'extreme',
];

export interface DifficultyMeta {
  readonly id: Difficulty;
  readonly label: string;
  readonly weight: number;
  readonly minGrid: number;
  readonly maxGrid: number;
  readonly minLengthStart: number;
  readonly minLengthEnd: number;
  readonly maxLengthStart: number;
  readonly maxLengthEnd: number;
  readonly minDepthStart: number;
  readonly minDepthEnd: number;
  readonly maxFreeRatioStart: number;
  readonly maxFreeRatioEnd: number;
  readonly turnBiasStart: number;
  readonly turnBiasEnd: number;
  readonly obstacleRatio: number;
  readonly armorRatio: number;
  readonly maxLockPairs: number;
  readonly sampleCandidates: number;
}

/**
 * Difficulty bands scaling from 30x30 minimum up to 500x500 labyrinths.
 * Spread across unlimited sequential levels:
 * Normal (40%) + Hard (38%) = 78% majority, Easy (13%) rare,
 * Mastery (5%) + Extreme (4%) very rare.
 */
export const DIFFICULTY_META: Readonly<Record<Difficulty, DifficultyMeta>> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    weight: 0.13,
    minGrid: 30,
    maxGrid: 55,
    minLengthStart: 3,
    minLengthEnd: 4,
    maxLengthStart: 14,
    maxLengthEnd: 20,
    minDepthStart: 6,
    minDepthEnd: 24,
    maxFreeRatioStart: 0.24,
    maxFreeRatioEnd: 0.1,
    turnBiasStart: 1.9,
    turnBiasEnd: 2.9,
    obstacleRatio: 0.002,
    armorRatio: 0.04,
    maxLockPairs: 1,
    sampleCandidates: 2,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    weight: 0.4,
    minGrid: 32,
    maxGrid: 120,
    minLengthStart: 3,
    minLengthEnd: 5,
    maxLengthStart: 16,
    maxLengthEnd: 24,
    minDepthStart: 10,
    minDepthEnd: 34,
    maxFreeRatioStart: 0.17,
    maxFreeRatioEnd: 0.06,
    turnBiasStart: 2.4,
    turnBiasEnd: 3.5,
    obstacleRatio: 0.005,
    armorRatio: 0.08,
    maxLockPairs: 2,
    sampleCandidates: 2,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    weight: 0.38,
    minGrid: 38,
    maxGrid: 200,
    minLengthStart: 4,
    minLengthEnd: 6,
    maxLengthStart: 18,
    maxLengthEnd: 28,
    minDepthStart: 15,
    minDepthEnd: 48,
    maxFreeRatioStart: 0.12,
    maxFreeRatioEnd: 0.04,
    turnBiasStart: 3.0,
    turnBiasEnd: 4.2,
    obstacleRatio: 0.008,
    armorRatio: 0.11,
    maxLockPairs: 3,
    sampleCandidates: 2,
  },
  mastery: {
    id: 'mastery',
    label: 'Mastery',
    weight: 0.05,
    minGrid: 100,
    maxGrid: 320,
    minLengthStart: 4,
    minLengthEnd: 6,
    maxLengthStart: 20,
    maxLengthEnd: 32,
    minDepthStart: 22,
    minDepthEnd: 64,
    maxFreeRatioStart: 0.08,
    maxFreeRatioEnd: 0.025,
    turnBiasStart: 3.5,
    turnBiasEnd: 4.8,
    obstacleRatio: 0.01,
    armorRatio: 0.14,
    maxLockPairs: 4,
    sampleCandidates: 1,
  },
  extreme: {
    id: 'extreme',
    label: 'Extreme',
    weight: 0.04,
    minGrid: 200,
    maxGrid: 500,
    minLengthStart: 5,
    minLengthEnd: 7,
    maxLengthStart: 24,
    maxLengthEnd: 36,
    minDepthStart: 28,
    minDepthEnd: 85,
    maxFreeRatioStart: 0.05,
    maxFreeRatioEnd: 0.015,
    turnBiasStart: 4.0,
    turnBiasEnd: 5.4,
    obstacleRatio: 0.012,
    armorRatio: 0.16,
    maxLockPairs: 5,
    sampleCandidates: 1,
  },
};

export interface LevelSpec {
  readonly levelNumber: number;
  readonly difficulty: Difficulty;
  readonly seed: number;
  readonly width: number;
  readonly height: number;
  readonly minLength: number;
  readonly maxLength: number;
  readonly minChainDepth: number;
  readonly maxInitialFreeRatio: number;
  readonly turnBias: number;
  readonly obstacleRatio: number;
  readonly armorRatio: number;
  readonly maxLockPairs: number;
  readonly sampleCandidates: number;
}

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

/**
 * Deterministic 32-bit mix of a level number for consistent unlimited generation.
 */
export function deriveLevelSeed(levelNumber: number): number {
  let h = (0x9e3779b9 ^ (levelNumber >>> 0)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0 || 1;
}

/**
 * Deterministically assigns a weighted random difficulty for any level >= 1:
 * - Normal: 40%
 * - Hard: 38%
 * - Easy: 13%
 * - Mastery: 5%
 * - Extreme: 4%
 */
export function getDifficultyForLevel(levelNumber: number): Difficulty {
  const safeLevel = normalizeLevelNumber(levelNumber);
  let h = (0x6d2b79f5 ^ Math.imul(safeLevel, 0x45d9f3b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h ^= h >>> 16;
  const u = (h >>> 0) / 4294967296;

  if (u < 0.4) return 'normal';
  if (u < 0.78) return 'hard';
  if (u < 0.91) return 'easy';
  if (u < 0.96) return 'mastery';
  return 'extreme';
}

export function normalizeLevelNumber(levelNumber: number): number {
  if (!Number.isFinite(levelNumber)) return 1;
  return Math.max(1, Math.floor(levelNumber));
}

/**
 * Computes consistent escalating puzzle parameters for any unlimited level >= 1.
 */
export function getLevelSpec(
  levelNumber: number,
  overrideDifficulty?: Difficulty,
): LevelSpec {
  const level = normalizeLevelNumber(levelNumber);
  const difficulty = overrideDifficulty ?? getDifficultyForLevel(level);
  const meta = DIFFICULTY_META[difficulty];

  const t = Math.min(1, Math.log1p(level - 1) / Math.log1p(25000));

  const grid = Math.round(lerp(meta.minGrid, meta.maxGrid, t));
  const minLength = Math.round(lerp(meta.minLengthStart, meta.minLengthEnd, t));
  const maxLength = Math.round(lerp(meta.maxLengthStart, meta.maxLengthEnd, t));
  const minChainDepth = Math.round(
    lerp(meta.minDepthStart, meta.minDepthEnd, t),
  );
  const maxInitialFreeRatio = lerp(
    meta.maxFreeRatioStart,
    meta.maxFreeRatioEnd,
    t,
  );
  const turnBias = lerp(meta.turnBiasStart, meta.turnBiasEnd, t);

  return {
    levelNumber: level,
    difficulty,
    seed: deriveLevelSeed(level),
    width: grid,
    height: grid,
    minLength,
    maxLength: Math.max(minLength + 2, maxLength),
    minChainDepth,
    maxInitialFreeRatio,
    turnBias,
    obstacleRatio: meta.obstacleRatio,
    armorRatio: meta.armorRatio,
    maxLockPairs: meta.maxLockPairs,
    sampleCandidates: grid >= 120 ? 1 : meta.sampleCandidates,
  };
}
