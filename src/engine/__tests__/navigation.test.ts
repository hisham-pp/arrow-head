import { describe, expect, it } from 'vitest';
import type { Arrow } from '../../types/game';
import { findNearestArrow, findNextArrowInDirection } from '../navigation';

function dummyArrow(id: string, x: number, y: number): Arrow {
  return {
    id,
    cells: [
      { x: Math.max(0, x - 1), y },
      { x, y },
    ],
    direction: 'right',
    color: 'coral',
    style: 'standard',
    tailStyle: 'round',
    armor: 1,
  };
}

describe('spatial keyboard navigation', () => {
  const arrows = [
    dummyArrow('top-left', 2, 2),
    dummyArrow('top-right', 12, 2),
    dummyArrow('bottom-left', 2, 12),
    dummyArrow('bottom-right', 12, 12),
  ];

  it('moves selection smoothly across arrows in cardinal directions', () => {
    const start = findNextArrowInDirection(null, arrows, 'right', 20, 20);
    expect(start).not.toBeNull();

    const right = findNextArrowInDirection('top-left', arrows, 'right', 20, 20);
    expect(right?.id).toBe('top-right');

    const down = findNextArrowInDirection('top-right', arrows, 'down', 20, 20);
    expect(down?.id).toBe('bottom-right');

    const left = findNextArrowInDirection('bottom-right', arrows, 'left', 20, 20);
    expect(left?.id).toBe('bottom-left');

    const up = findNextArrowInDirection('bottom-left', arrows, 'up', 20, 20);
    expect(up?.id).toBe('top-left');
  });

  it('finds the nearest remaining arrow after clearing one', () => {
    const nearest = findNearestArrow({ x: 10, y: 11 }, arrows);
    expect(nearest?.id).toBe('bottom-right');
  });
});
