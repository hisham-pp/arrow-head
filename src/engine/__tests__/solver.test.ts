import { describe, expect, it } from 'vitest';
import type { Arrow } from '../../types/game';
import {
  findFirstBlocker,
  getFreeArrowIds,
  pickBestHintArrow,
  validateAndAnalyzePuzzle,
} from '../solver';

function makeArrow(
  partial: Omit<Arrow, 'style' | 'tailStyle' | 'armor'> &
    Partial<Pick<Arrow, 'style' | 'tailStyle' | 'armor'>>,
): Arrow {
  return {
    style: 'standard',
    tailStyle: 'round',
    armor: 1,
    ...partial,
  };
}

describe('solver', () => {
  it('identifies blockers along the direct ray and frees arrows once cleared', () => {
    const blocker = makeArrow({
      id: 'blocker',
      cells: [
        { x: 3, y: 2 },
        { x: 3, y: 1 },
        { x: 3, y: 0 },
      ],
      direction: 'up',
      color: 'cobalt',
    });
    const waiting = makeArrow({
      id: 'waiting',
      cells: [
        { x: 0, y: 1 },
        { x: 1, y: 1 },
      ],
      direction: 'right',
      color: 'coral',
    });

    const hit = findFirstBlocker(waiting, [blocker, waiting], 5, 5);
    expect(hit).not.toBeNull();
    expect(hit?.reason).toBe('ray');
    expect(hit?.blockerArrow.id).toBe('blocker');
    expect(hit?.impactCell).toEqual({ x: 3, y: 1 });
    expect(hit?.travelCells).toBe(2);

    expect(getFreeArrowIds([blocker, waiting], 5, 5)).toEqual(['blocker']);
    expect(getFreeArrowIds([waiting], 5, 5)).toEqual(['waiting']);
  });

  it('enforces Key/Lock dependencies and prioritizes Key arrows in hints', () => {
    const keyArrow = makeArrow({
      id: 'key',
      cells: [
        { x: 4, y: 4 },
        { x: 4, y: 3 },
      ],
      direction: 'up',
      color: 'amber',
      isKey: true,
    });
    const lockedArrow = makeArrow({
      id: 'locked',
      cells: [
        { x: 1, y: 0 },
        { x: 0, y: 0 },
      ],
      direction: 'left',
      color: 'coral',
      lockedByArrowId: 'key',
    });

    const lockHit = findFirstBlocker(lockedArrow, [keyArrow, lockedArrow], 5, 5);
    expect(lockHit?.reason).toBe('locked');
    expect(lockHit?.blockerArrow.id).toBe('key');

    const hint = pickBestHintArrow([lockedArrow, keyArrow], 5, 5);
    expect(hint?.id).toBe('key');

    // Once key is cleared, lockedArrow is unblocked.
    expect(findFirstBlocker(lockedArrow, [lockedArrow], 5, 5)).toBeNull();
  });

  it('rejects puzzles with deadlock cycles', () => {
    const c1 = makeArrow({
      id: 'c1',
      cells: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ],
      direction: 'right',
      color: 'coral',
    });
    const c2 = makeArrow({
      id: 'c2',
      cells: [
        { x: 2, y: 0 },
        { x: 2, y: 1 },
      ],
      direction: 'down',
      color: 'cobalt',
    });
    const c3 = makeArrow({
      id: 'c3',
      cells: [
        { x: 2, y: 2 },
        { x: 1, y: 2 },
      ],
      direction: 'left',
      color: 'emerald',
    });
    const c4 = makeArrow({
      id: 'c4',
      cells: [
        { x: 0, y: 2 },
        { x: 0, y: 1 },
      ],
      direction: 'up',
      color: 'amber',
    });

    const cycleResult = validateAndAnalyzePuzzle([c1, c2, c3, c4], 3, 3);
    expect(cycleResult.valid).toBe(false);
    expect(cycleResult.reason).toContain('cycle');
  });

  it('rejects self-blocking arrows and obstacle collisions', () => {
    const spiral = makeArrow({
      id: 'spiral',
      cells: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: 1 },
        { x: 2, y: 2 },
        { x: 1, y: 2 },
        { x: 1, y: 1 },
      ],
      direction: 'up',
      color: 'violet',
    });

    const selfRes = validateAndAnalyzePuzzle([spiral], 4, 4);
    expect(selfRes.valid).toBe(false);
    expect(selfRes.reason).toContain('own body');

    const straight = makeArrow({
      id: 'hit-obs',
      cells: [
        { x: 0, y: 1 },
        { x: 1, y: 1 },
      ],
      direction: 'right',
      color: 'cyan',
    });
    const obsRes = validateAndAnalyzePuzzle([straight], 4, 4, [{ x: 3, y: 1 }]);
    expect(obsRes.valid).toBe(false);
    expect(obsRes.reason).toContain('obstacle');
  });
});
