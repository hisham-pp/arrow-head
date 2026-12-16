import type { Arrow, Coord, Direction } from '../types/game';
import { DIRECTION_VECTORS } from './directions';

function arrowHead(arrow: Arrow): Coord {
  return arrow.cells[arrow.cells.length - 1] ?? { x: 0, y: 0 };
}

/**
 * Finds the nearest remaining arrow relative to an anchor grid coordinate.
 */
export function findNearestArrow(
  anchor: Coord,
  remainingArrows: readonly Arrow[],
): Arrow | null {
  let best: Arrow | null = null;
  let bestDistSq = Infinity;

  for (let i = 0; i < remainingArrows.length; i += 1) {
    const cand = remainingArrows[i]!;
    const head = arrowHead(cand);
    const dSq = (head.x - anchor.x) ** 2 + (head.y - anchor.y) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = cand;
    }
  }

  return best;
}

/**
 * Moves keyboard selection spatially in a cardinal direction (`ArrowUp`,
 * `ArrowRight`, `ArrowDown`, `ArrowLeft`) across remaining arrows.
 */
export function findNextArrowInDirection(
  currentArrowId: string | null,
  remainingArrows: readonly Arrow[],
  direction: Direction,
  boardWidth: number,
  boardHeight: number,
): Arrow | null {
  if (remainingArrows.length === 0) return null;

  const current = currentArrowId
    ? remainingArrows.find((a) => a.id === currentArrowId)
    : undefined;

  if (!current) {
    return findNearestArrow(
      { x: boardWidth / 2, y: boardHeight / 2 },
      remainingArrows,
    );
  }

  const anchor = arrowHead(current);
  const vec = DIRECTION_VECTORS[direction];

  let best: Arrow | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < remainingArrows.length; i += 1) {
    const cand = remainingArrows[i]!;
    if (cand.id === current.id) continue;

    const head = arrowHead(cand);
    const dx = head.x - anchor.x;
    const dy = head.y - anchor.y;
    const forward = dx * vec.x + dy * vec.y;
    if (forward <= 0.2) continue;

    const perp = Math.abs(dx * vec.y - dy * vec.x);
    const score = forward + perp * 2.1;
    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best ?? current;
}
