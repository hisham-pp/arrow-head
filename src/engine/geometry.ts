import type { Arrow, Coord, Direction } from '../types/game';
import { DIRECTION_VECTORS, isWithinBounds } from './directions';

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export const CELL_SIZE = 100;
export const SHAFT_STROKE_WIDTH = 24;
export const CORNER_RADIUS = 26;
export const HEAD_TRIM_CELLS = 0.16;

/**
 * Returns every grid coordinate directly ahead of an arrow's head along its
 * exit direction until leaving the board bounds.
 */
export function getExitRay(
  head: Coord,
  direction: Direction,
  width: number,
  height: number,
): Coord[] {
  const delta = DIRECTION_VECTORS[direction];
  const ray: Coord[] = [];
  let cx = head.x + delta.x;
  let cy = head.y + delta.y;

  while (isWithinBounds({ x: cx, y: cy }, width, height)) {
    ray.push({ x: cx, y: cy });
    cx += delta.x;
    cy += delta.y;
  }

  return ray;
}

/**
 * Computes how many cells remain from the arrow's head to the board edge along
 * its exit direction (equals getExitRay length).
 */
export function getDistanceToBoardEdge(
  head: Coord,
  direction: Direction,
  width: number,
  height: number,
): number {
  switch (direction) {
    case 'up':
      return head.y;
    case 'right':
      return width - 1 - head.x;
    case 'down':
      return height - 1 - head.y;
    case 'left':
      return head.x;
  }
}

/**
 * Converts a grid coordinate into SVG user-space center coordinates.
 */
export function cellCenter(coord: Coord, cellSize = CELL_SIZE): Point2D {
  return {
    x: coord.x * cellSize + cellSize / 2,
    y: coord.y * cellSize + cellSize / 2,
  };
}

/**
 * Extends an arrow's cell polyline straight outward along its head direction so
 * the arrow can slide continuously off the board along its own rails.
 */
export function buildExtendedCells(arrow: Arrow, extraSteps: number): Coord[] {
  const delta = DIRECTION_VECTORS[arrow.direction];
  const head = arrow.cells[arrow.cells.length - 1];
  if (!head) return [];

  const extended = [...arrow.cells];
  for (let i = 1; i <= extraSteps; i += 1) {
    extended.push({
      x: head.x + delta.x * i,
      y: head.y + delta.y * i,
    });
  }
  return extended;
}

function interpolatePoint(a: Point2D, b: Point2D, t: number): Point2D {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

function pointsClose(a: Point2D, b: Point2D, epsilon = 0.01): boolean {
  return Math.abs(a.x - b.x) < epsilon && Math.abs(a.y - b.y) < epsilon;
}

/**
 * Samples a contiguous sub-polyline of length `endDist - startDist` (in grid cell
 * units) along an orthogonal sequence of grid coordinates.
 */
export function slicePolyline(
  extendedCells: readonly Coord[],
  startDist: number,
  endDist: number,
  cellSize = CELL_SIZE,
): Point2D[] {
  if (extendedCells.length === 0 || endDist <= startDist) {
    return [];
  }

  const maxIdx = extendedCells.length - 1;
  const clampedStart = Math.max(0, Math.min(startDist, maxIdx));
  const clampedEnd = Math.max(clampedStart, Math.min(endDist, maxIdx));

  const startIdx = Math.min(Math.floor(clampedStart), maxIdx - 1);
  const startFrac = clampedStart - startIdx;

  const endIdx = Math.min(Math.floor(clampedEnd), maxIdx - 1);
  const endFrac = clampedEnd - endIdx;

  const startA = extendedCells[startIdx];
  const startB = extendedCells[startIdx + 1];
  const endA = extendedCells[endIdx];
  const endB = extendedCells[endIdx + 1];

  if (!startA || !startB || !endA || !endB) {
    return [];
  }

  const points: Point2D[] = [];
  const pushUnique = (pt: Point2D) => {
    const prev = points[points.length - 1];
    if (!prev || !pointsClose(prev, pt)) {
      points.push(pt);
    }
  };

  pushUnique(interpolatePoint(cellCenter(startA, cellSize), cellCenter(startB, cellSize), startFrac));

  for (let i = startIdx + 1; i <= endIdx; i += 1) {
    const c = extendedCells[i];
    if (c) {
      pushUnique(cellCenter(c, cellSize));
    }
  }

  pushUnique(interpolatePoint(cellCenter(endA, cellSize), cellCenter(endB, cellSize), endFrac));

  return points;
}

/**
 * Generates an SVG path string with smooth quadratic corners at bends.
 */
export function buildRoundedSvgPath(
  points: readonly Point2D[],
  cornerRadius = CORNER_RADIUS,
): string {
  const first = points[0];
  if (!first) return '';
  if (points.length === 1) {
    return `M ${first.x.toFixed(1)} ${first.y.toFixed(1)}`;
  }

  const parts: string[] = [`M ${first.x.toFixed(1)} ${first.y.toFixed(1)}`];

  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];
    if (!prev || !curr || !next) continue;

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 0.01 || len2 < 0.01) {
      continue;
    }

    // Collinear segments do not need a corner curve.
    const cross = Math.abs(v1x * v2y - v1y * v2x);
    if (cross < 0.01) {
      parts.push(`L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`);
      continue;
    }

    const r = Math.min(cornerRadius, len1 * 0.48, len2 * 0.48);
    const before: Point2D = {
      x: curr.x - (v1x / len1) * r,
      y: curr.y - (v1y / len1) * r,
    };
    const after: Point2D = {
      x: curr.x + (v2x / len2) * r,
      y: curr.y + (v2y / len2) * r,
    };

    parts.push(`L ${before.x.toFixed(1)} ${before.y.toFixed(1)}`);
    parts.push(
      `Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${after.x.toFixed(1)} ${after.y.toFixed(1)}`,
    );
  }

  const last = points[points.length - 1];
  if (last) {
    parts.push(`L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`);
  }

  return parts.join(' ');
}

export interface ArrowRenderGeometry {
  readonly shaftPath: string;
  readonly fullHitPath: string;
  readonly headCenter: Point2D;
  readonly tailPoint: Point2D;
}

/**
 * Computes both the visible shaft path (trimmed slightly behind the arrowhead)
 * and the arrowhead anchor position for an arrow at a given slide `offset`
 * (measured in grid cell units along its exit trajectory).
 */
export function computeArrowRenderGeometry(
  arrow: Arrow,
  offsetCells = 0,
  boardWidth = 10,
  boardHeight = 10,
): ArrowRenderGeometry {
  const lengthCells = Math.max(1, arrow.cells.length - 1);
  const extraSteps = Math.max(boardWidth, boardHeight) + arrow.cells.length + 4;
  const extended = buildExtendedCells(arrow, extraSteps);

  const startDist = Math.max(0, offsetCells);
  const headDist = startDist + lengthCells;
  const shaftEndDist = Math.max(startDist + 0.05, headDist - HEAD_TRIM_CELLS);

  const shaftPoints = slicePolyline(extended, startDist, shaftEndDist);
  const fullPoints = slicePolyline(extended, startDist, headDist);
  const headCenter = fullPoints[fullPoints.length - 1] ?? cellCenter(arrow.cells[arrow.cells.length - 1] ?? { x: 0, y: 0 });
  const tailPoint = shaftPoints[0] ?? headCenter;

  return {
    shaftPath: buildRoundedSvgPath(shaftPoints),
    fullHitPath: buildRoundedSvgPath(fullPoints),
    headCenter,
    tailPoint,
  };
}
