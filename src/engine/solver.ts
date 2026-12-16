import type { Arrow, Coord, PuzzleDefinition, PuzzleMetrics } from '../types/game';
import {
  areAdjacent,
  DIRECTION_VECTORS,
  directionFromStep,
  isWithinBounds,
} from './directions';
import { getExitRay } from './geometry';

export const OBSTACLE_CELL = -2;

export interface BlockerHit {
  readonly reason: 'ray' | 'locked';
  readonly blockerArrow: Arrow;
  readonly impactCell: Coord;
  readonly travelCells: number;
}

export interface ValidationResult {
  readonly valid: boolean;
  readonly reason?: string;
  readonly eliminationOrder: readonly string[];
  readonly metrics: PuzzleMetrics;
}

export interface BlockingGraph {
  /** arrowId -> IDs of arrows whose bodies (or key locks) must clear first */
  readonly blockedBy: ReadonlyMap<string, ReadonlySet<string>>;
  /** arrowId -> IDs of arrows blocked by this arrow */
  readonly blocks: ReadonlyMap<string, ReadonlySet<string>>;
  /** arrowIds whose own exit ray intersects their own body or an obstacle */
  readonly selfIntersectingIds: readonly string[];
}

export function buildCellOwnerGrid(
  arrows: readonly Arrow[],
  width: number,
  height: number,
  obstacles: readonly Coord[] = [],
): Int32Array {
  const grid = new Int32Array(width * height).fill(-1);
  for (let i = 0; i < obstacles.length; i += 1) {
    const obs = obstacles[i]!;
    if (isWithinBounds(obs, width, height)) {
      grid[obs.y * width + obs.x] = OBSTACLE_CELL;
    }
  }
  for (let i = 0; i < arrows.length; i += 1) {
    const arrow = arrows[i]!;
    for (let j = 0; j < arrow.cells.length; j += 1) {
      const c = arrow.cells[j]!;
      if (isWithinBounds(c, width, height)) {
        grid[c.y * width + c.x] = i;
      }
    }
  }
  return grid;
}

/**
 * Checks whether an arrow can immediately launch along its head's direct ray.
 * Returns lock/ray blocker info, or `null` if unlocked and unobstructed.
 */
export function findFirstBlocker(
  arrow: Arrow,
  remainingArrows: readonly Arrow[],
  width: number,
  height: number,
  precomputedGrid?: Int32Array,
  obstacles: readonly Coord[] = [],
): BlockerHit | null {
  if (arrow.lockedByArrowId) {
    const keyArrow = remainingArrows.find((a) => a.id === arrow.lockedByArrowId);
    if (keyArrow) {
      const head = arrow.cells[arrow.cells.length - 1] ?? { x: 0, y: 0 };
      return {
        reason: 'locked',
        blockerArrow: keyArrow,
        impactCell: head,
        travelCells: 0,
      };
    }
  }

  const head = arrow.cells[arrow.cells.length - 1];
  if (!head) return null;

  const grid =
    precomputedGrid ?? buildCellOwnerGrid(remainingArrows, width, height, obstacles);
  const delta = DIRECTION_VECTORS[arrow.direction];
  let rx = head.x + delta.x;
  let ry = head.y + delta.y;
  let steps = 1;

  while (rx >= 0 && rx < width && ry >= 0 && ry < height) {
    const ownerIdx = grid[ry * width + rx] ?? -1;
    if (ownerIdx >= 0) {
      const hit = remainingArrows[ownerIdx];
      if (hit) {
        return {
          reason: 'ray',
          blockerArrow: hit,
          impactCell: { x: rx, y: ry },
          travelCells: steps,
        };
      }
    }
    rx += delta.x;
    ry += delta.y;
    steps += 1;
  }

  return null;
}

/**
 * Computes the complete directed blocking graph using flat Int32Array indexing.
 */
export function computeBlockingGraph(
  arrows: readonly Arrow[],
  width: number,
  height: number,
  obstacles: readonly Coord[] = [],
): BlockingGraph {
  const grid = buildCellOwnerGrid(arrows, width, height, obstacles);
  const idToIdx = new Map<string, number>();
  for (let i = 0; i < arrows.length; i += 1) {
    idToIdx.set(arrows[i]!.id, i);
  }

  const blockedBy = new Map<string, Set<string>>();
  const blocks = new Map<string, Set<string>>();
  const selfIntersectingIds: string[] = [];

  for (const arrow of arrows) {
    blockedBy.set(arrow.id, new Set<string>());
    blocks.set(arrow.id, new Set<string>());
  }

  for (let i = 0; i < arrows.length; i += 1) {
    const arrow = arrows[i]!;
    if (arrow.lockedByArrowId && idToIdx.has(arrow.lockedByArrowId)) {
      blockedBy.get(arrow.id)?.add(arrow.lockedByArrowId);
      blocks.get(arrow.lockedByArrowId)?.add(arrow.id);
    }

    const head = arrow.cells[arrow.cells.length - 1];
    if (!head) continue;

    const delta = DIRECTION_VECTORS[arrow.direction];
    let rx = head.x + delta.x;
    let ry = head.y + delta.y;
    let hitsSelfOrObstacle = false;

    while (rx >= 0 && rx < width && ry >= 0 && ry < height) {
      const ownerIdx = grid[ry * width + rx] ?? -1;
      if (ownerIdx === i || ownerIdx === OBSTACLE_CELL) {
        hitsSelfOrObstacle = true;
      } else if (ownerIdx >= 0) {
        const hitArrow = arrows[ownerIdx]!;
        blockedBy.get(arrow.id)?.add(hitArrow.id);
        blocks.get(hitArrow.id)?.add(arrow.id);
      }
      rx += delta.x;
      ry += delta.y;
    }

    if (hitsSelfOrObstacle) {
      selfIntersectingIds.push(arrow.id);
    }
  }

  return { blockedBy, blocks, selfIntersectingIds };
}

/**
 * Returns IDs of all arrows in `remainingArrows` that are currently unlocked
 * and unobstructed along their head's direct ray.
 */
export function getFreeArrowIds(
  remainingArrows: readonly Arrow[],
  width: number,
  height: number,
  obstacles: readonly Coord[] = [],
): string[] {
  const grid = buildCellOwnerGrid(remainingArrows, width, height, obstacles);
  const freeIds: string[] = [];

  for (const arrow of remainingArrows) {
    if (
      findFirstBlocker(arrow, remainingArrows, width, height, grid, obstacles) ===
      null
    ) {
      freeIds.push(arrow.id);
    }
  }

  return freeIds;
}

/**
 * Selects a high-impact currently free arrow as a hint using O(N) fast grid checks.
 */
export function pickBestHintArrow(
  remainingArrows: readonly Arrow[],
  width: number,
  height: number,
  obstacles: readonly Coord[] = [],
): Arrow | null {
  if (remainingArrows.length === 0) return null;

  const grid = buildCellOwnerGrid(remainingArrows, width, height, obstacles);
  const remainingSet = new Set(remainingArrows.map((a) => a.id));

  let bestArrow: Arrow | null = null;
  let bestScore = -1;

  for (let i = 0; i < remainingArrows.length; i += 1) {
    const candidate = remainingArrows[i]!;
    if (
      candidate.lockedByArrowId &&
      remainingSet.has(candidate.lockedByArrowId)
    ) {
      continue;
    }
    if (
      findFirstBlocker(
        candidate,
        remainingArrows,
        width,
        height,
        grid,
        obstacles,
      ) !== null
    ) {
      continue;
    }

    // Estimate how many nearby arrows wait on this arrow without building full O(N^2) maps.
    let score = (candidate.isKey ? 200 : 0) + candidate.cells.length;
    if (remainingArrows.length <= 800) {
      const graph = computeBlockingGraph(remainingArrows, width, height, obstacles);
      const deps = graph.blocks.get(candidate.id);
      const depCount = deps?.size ?? 0;
      let immediate = 0;
      if (deps) {
        for (const dId of deps) {
          if ((graph.blockedBy.get(dId)?.size ?? 0) === 1) immediate += 1;
        }
      }
      score += immediate * 100 + depCount * 10;
    }

    if (score > bestScore) {
      bestScore = score;
      bestArrow = candidate;
    }
  }

  return bestArrow;
}

/**
 * Validates geometry, obstacles, non-overlap, non-self-blocking rays, and 100%
 * topological solvability for boards from 30x30 up to 500x500+.
 */
export function validateAndAnalyzePuzzle(
  arrows: readonly Arrow[],
  width: number,
  height: number,
  obstacles: readonly Coord[] = [],
): ValidationResult {
  const emptyMetrics: PuzzleMetrics = {
    arrowCount: arrows.length,
    obstacleCount: obstacles.length,
    fillRatio: 0,
    maxChainDepth: 0,
    initialFreeCount: 0,
  };

  if (width < 2 || height < 2) {
    return {
      valid: false,
      reason: 'Board dimensions must be at least 2x2.',
      eliminationOrder: [],
      metrics: emptyMetrics,
    };
  }

  if (arrows.length === 0) {
    return {
      valid: false,
      reason: 'Puzzle must contain at least one arrow.',
      eliminationOrder: [],
      metrics: emptyMetrics,
    };
  }

  const totalCells = width * height;
  const occupied = new Int32Array(totalCells).fill(-1);
  let occupiedCount = 0;

  for (const obs of obstacles) {
    if (!isWithinBounds(obs, width, height)) {
      return {
        valid: false,
        reason: 'Obstacle out of bounds.',
        eliminationOrder: [],
        metrics: emptyMetrics,
      };
    }
    const k = obs.y * width + obs.x;
    if (occupied[k] === -1) {
      occupied[k] = OBSTACLE_CELL;
    }
  }

  const idToIdx = new Map<string, number>();

  for (let i = 0; i < arrows.length; i += 1) {
    const arrow = arrows[i]!;
    if (idToIdx.has(arrow.id)) {
      return {
        valid: false,
        reason: `Duplicate arrow id "${arrow.id}".`,
        eliminationOrder: [],
        metrics: emptyMetrics,
      };
    }
    idToIdx.set(arrow.id, i);

    if (arrow.cells.length < 2) {
      return {
        valid: false,
        reason: `Arrow "${arrow.id}" must have at least 2 cells.`,
        eliminationOrder: [],
        metrics: emptyMetrics,
      };
    }

    for (let j = 0; j < arrow.cells.length; j += 1) {
      const cell = arrow.cells[j];
      if (!cell || !isWithinBounds(cell, width, height)) {
        return {
          valid: false,
          reason: `Arrow "${arrow.id}" has out-of-bounds cell.`,
          eliminationOrder: [],
          metrics: emptyMetrics,
        };
      }

      const key = cell.y * width + cell.x;
      if (occupied[key] !== -1) {
        return {
          valid: false,
          reason: `Overlapping cell at (${cell.x}, ${cell.y}) on arrow "${arrow.id}".`,
          eliminationOrder: [],
          metrics: emptyMetrics,
        };
      }
      occupied[key] = i;
      occupiedCount += 1;

      if (j > 0) {
        const prev = arrow.cells[j - 1];
        if (!prev || !areAdjacent(prev, cell)) {
          return {
            valid: false,
            reason: `Arrow "${arrow.id}" has non-adjacent segments at index ${j}.`,
            eliminationOrder: [],
            metrics: emptyMetrics,
          };
        }
      }
    }

    const preHead = arrow.cells[arrow.cells.length - 2];
    const head = arrow.cells[arrow.cells.length - 1];
    if (!preHead || !head || directionFromStep(preHead, head) !== arrow.direction) {
      return {
        valid: false,
        reason: `Arrow "${arrow.id}" head direction does not match final segment.`,
        eliminationOrder: [],
        metrics: emptyMetrics,
      };
    }
  }

  // Flat adjacency lists by integer arrow index for fast Kahn topological sort.
  const n = arrows.length;
  const outDegrees = new Int32Array(n);
  const blocksList: number[][] = Array.from({ length: n }, () => []);
  const seenStamp = new Int32Array(n);
  let stamp = 1;

  for (let i = 0; i < n; i += 1) {
    const arrow = arrows[i]!;
    stamp += 1;
    const curStamp = stamp;
    let deg = 0;

    if (arrow.lockedByArrowId) {
      const keyIdx = idToIdx.get(arrow.lockedByArrowId);
      if (keyIdx !== undefined && keyIdx !== i) {
        seenStamp[keyIdx] = curStamp;
        blocksList[keyIdx]!.push(i);
        deg += 1;
      }
    }

    const head = arrow.cells[arrow.cells.length - 1]!;
    const ray = getExitRay(head, arrow.direction, width, height);
    for (let r = 0; r < ray.length; r += 1) {
      const rc = ray[r]!;
      const owner = occupied[rc.y * width + rc.x] ?? -1;
      if (owner === i) {
        return {
          valid: false,
          reason: `Arrow "${arrow.id}" points into its own body.`,
          eliminationOrder: [],
          metrics: emptyMetrics,
        };
      }
      if (owner === OBSTACLE_CELL) {
        return {
          valid: false,
          reason: `Arrow "${arrow.id}" points into an obstacle.`,
          eliminationOrder: [],
          metrics: emptyMetrics,
        };
      }
      if (owner >= 0 && seenStamp[owner] !== curStamp) {
        seenStamp[owner] = curStamp;
        blocksList[owner]!.push(i);
        deg += 1;
      }
    }
    outDegrees[i] = deg;
  }

  const queue: number[] = [];
  const depth = new Int32Array(n);

  for (let i = 0; i < n; i += 1) {
    if (outDegrees[i] === 0) {
      queue.push(i);
      depth[i] = 1;
    }
  }

  const initialFreeCount = queue.length;
  const eliminationOrder: string[] = [];
  let cursor = 0;

  while (cursor < queue.length) {
    const curIdx = queue[cursor]!;
    cursor += 1;
    eliminationOrder.push(arrows[curIdx]!.id);
    const curDepth = depth[curIdx] ?? 1;

    const deps = blocksList[curIdx]!;
    for (let j = 0; j < deps.length; j += 1) {
      const depIdx = deps[j]!;
      if (curDepth + 1 > (depth[depIdx] ?? 1)) {
        depth[depIdx] = curDepth + 1;
      }
      outDegrees[depIdx] = (outDegrees[depIdx] ?? 0) - 1;
      if (outDegrees[depIdx] === 0) {
        queue.push(depIdx);
      }
    }
  }

  let maxChainDepth = 0;
  for (let i = 0; i < n; i += 1) {
    const d = depth[i] ?? 0;
    if (d > maxChainDepth) maxChainDepth = d;
  }

  const fillRatio = occupiedCount / totalCells;
  const metrics: PuzzleMetrics = {
    arrowCount: n,
    obstacleCount: obstacles.length,
    fillRatio,
    maxChainDepth,
    initialFreeCount,
  };

  if (eliminationOrder.length !== n) {
    return {
      valid: false,
      reason: 'Puzzle contains a blocking cycle and cannot be untangled.',
      eliminationOrder,
      metrics,
    };
  }

  return {
    valid: true,
    eliminationOrder,
    metrics,
  };
}

export function verifyPuzzleSolvable(puzzle: PuzzleDefinition): ValidationResult {
  return validateAndAnalyzePuzzle(
    puzzle.arrows,
    puzzle.width,
    puzzle.height,
    puzzle.obstacles,
  );
}
