import { describe, expect, it } from 'vitest';
import type { Arrow } from '../../types/game';
import {
  buildExtendedCells,
  computeArrowRenderGeometry,
  getExitRay,
  slicePolyline,
} from '../geometry';

describe('geometry', () => {
  it('computes direct cardinal exit rays stopping at board boundaries', () => {
    expect(getExitRay({ x: 2, y: 1 }, 'right', 5, 5)).toEqual([
      { x: 3, y: 1 },
      { x: 4, y: 1 },
    ]);
    expect(getExitRay({ x: 2, y: 1 }, 'up', 5, 5)).toEqual([{ x: 2, y: 0 }]);
    expect(getExitRay({ x: 0, y: 2 }, 'left', 5, 5)).toEqual([]);
    expect(getExitRay({ x: 1, y: 2 }, 'down', 5, 4)).toEqual([{ x: 1, y: 3 }]);
  });

  it('slices extended polylines along rails without drifting from exit direction', () => {
    const arrow: Arrow = {
      id: 'a1',
      cells: [
        { x: 1, y: 2 },
        { x: 1, y: 1 },
        { x: 2, y: 1 },
      ],
      direction: 'right',
      color: 'coral',
      style: 'standard',
      tailStyle: 'round',
      armor: 1,
    };

    const extended = buildExtendedCells(arrow, 4);
    expect(extended.slice(0, 5)).toEqual([
      { x: 1, y: 2 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 4, y: 1 },
    ]);

    // At offset 1, tail advances from (1,2) to (1,1) and head advances straight to (3,1).
    const shifted = slicePolyline(extended, 1, 3, 100);
    expect(shifted[0]).toEqual({ x: 150, y: 150 });
    expect(shifted[shifted.length - 1]).toEqual({ x: 350, y: 150 });

    const geom = computeArrowRenderGeometry(arrow, 0, 5, 5);
    expect(geom.headCenter).toEqual({ x: 250, y: 150 });
    expect(geom.shaftPath.startsWith('M 150.0 250.0')).toBe(true);
  });
});
