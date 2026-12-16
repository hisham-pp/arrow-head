import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../types/game';
import { generateLevelPuzzle } from '../generator';
import {
  DIFFICULTIES,
  getDifficultyForLevel,
  getLevelSpec,
} from '../progression';
import { verifyPuzzleSolvable } from '../solver';

describe('unlimited weighted-difficulty ladder and 30x30 to 500x500 generator', () => {
  it('spreads difficulties across 10,000+ levels with mostly normal/hard, rare easy, very rare mastery/extreme', () => {
    const counts: Record<Difficulty, number> = {
      easy: 0,
      normal: 0,
      hard: 0,
      mastery: 0,
      extreme: 0,
    };

    const sampleSize = 10000;
    for (let lvl = 1; lvl <= sampleSize; lvl += 1) {
      counts[getDifficultyForLevel(lvl)] += 1;
    }

    expect(counts.normal).toBeGreaterThan(3700);
    expect(counts.hard).toBeGreaterThan(3500);
    expect(counts.easy).toBeGreaterThan(1000);
    expect(counts.easy).toBeLessThan(1700);
    expect(counts.mastery).toBeGreaterThan(350);
    expect(counts.mastery).toBeLessThan(700);
    expect(counts.extreme).toBeGreaterThan(250);
    expect(counts.extreme).toBeLessThan(600);
  });

  it('scales grid sizes from >= 30x30 up to 200x200 and 500x500 across tiers', () => {
    for (const diff of DIFFICULTIES) {
      const earlySpec = getLevelSpec(1, diff);
      const lateSpec = getLevelSpec(25000, diff);

      expect(earlySpec.width).toBeGreaterThanOrEqual(30);
      expect(lateSpec.width).toBeGreaterThan(earlySpec.width);
      expect(lateSpec.minChainDepth).toBeGreaterThan(earlySpec.minChainDepth);
    }

    expect(getLevelSpec(1, 'extreme').width).toBe(200);
    expect(getLevelSpec(25000, 'extreme').width).toBe(500);
  });

  it('generates consistent, solvable 30x30+ puzzles with long 10-20+ cell arrows and items', () => {
    for (const lvl of [1, 10, 100, 10500]) {
      const a = generateLevelPuzzle(lvl);
      const b = generateLevelPuzzle(lvl);
      expect(a).toEqual(b);
      expect(a.width).toBeGreaterThanOrEqual(30);
      expect(verifyPuzzleSolvable(a).valid).toBe(true);
      expect(a.metrics.fillRatio).toBeGreaterThanOrEqual(0.75);

      const longArrows = a.arrows.filter((arr) => arr.cells.length >= 10);
      expect(longArrows.length).toBeGreaterThanOrEqual(10);
    }
  });

  it('generates 200x200 and 500x500 extreme labyrinths cleanly and verifiably solvable', () => {
    const t200 = performance.now();
    const p200 = generateLevelPuzzle(1, undefined, 'extreme');
    const ms200 = performance.now() - t200;

    expect(p200.width).toBe(200);
    expect(verifyPuzzleSolvable(p200).valid).toBe(true);
    expect(p200.arrows.length).toBeGreaterThanOrEqual(1500);
    expect(ms200).toBeLessThan(2000);

    const t500 = performance.now();
    const p500 = generateLevelPuzzle(25000, undefined, 'extreme');
    const ms500 = performance.now() - t500;

    expect(p500.width).toBe(500);
    expect(verifyPuzzleSolvable(p500).valid).toBe(true);
    expect(p500.arrows.length).toBeGreaterThanOrEqual(8000);
    expect(ms500).toBeLessThan(6000);
  });
});
