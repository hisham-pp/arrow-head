import type {
  Arrow,
  ArrowPaletteId,
  ArrowStyle,
  Coord,
  Direction,
  PuzzleDefinition,
  TailStyle,
} from '../types/game';
import {
  ALL_DIRECTIONS,
  DIRECTION_VECTORS,
  directionFromStep,
} from './directions';
import { getLevelSpec, type LevelSpec } from './progression';
import { OBSTACLE_CELL, validateAndAnalyzePuzzle } from './solver';

export const ARROW_PALETTE_IDS: readonly ArrowPaletteId[] = [
  'coral',
  'cobalt',
  'emerald',
  'amber',
  'violet',
  'cyan',
];

const TAIL_STYLES: readonly TailStyle[] = ['round', 'notch', 'cap'];

export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j]!;
    arr[j] = tmp!;
  }
  return arr;
}

function countTurns(cells: readonly Coord[]): number {
  let turns = 0;
  let prevDir: Direction | null = null;
  for (let i = 1; i < cells.length; i += 1) {
    const a = cells[i - 1];
    const b = cells[i];
    if (!a || !b) continue;
    const d = directionFromStep(a, b);
    if (d && prevDir && d !== prevDir) {
      turns += 1;
    }
    prevDir = d;
  }
  return turns;
}

/**
 * Assigns high-contrast colors via flat neighbor pass (scales smoothly to 25k+ arrows).
 */
export function assignBalancedColors(
  rawArrows: readonly Omit<Arrow, 'color'>[],
  width: number,
  height: number,
): Arrow[] {
  const n = rawArrows.length;
  const ownerGrid = new Int32Array(width * height).fill(-1);
  for (let i = 0; i < n; i += 1) {
    const cells = rawArrows[i]!.cells;
    for (let j = 0; j < cells.length; j += 1) {
      const c = cells[j]!;
      ownerGrid[c.y * width + c.x] = i;
    }
  }

  const usageCounts = new Int32Array(ARROW_PALETTE_IDS.length);
  const assignedIdx = new Int32Array(n).fill(-1);

  for (let i = 0; i < n; i += 1) {
    let usedMask = 0;
    const cells = rawArrows[i]!.cells;
    for (let j = 0; j < cells.length; j += 1) {
      const c = cells[j]!;
      for (let d = 0; d < 4; d += 1) {
        const vec = DIRECTION_VECTORS[ALL_DIRECTIONS[d]!];
        const nx = c.x + vec.x;
        const ny = c.y + vec.y;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const other = ownerGrid[ny * width + nx] ?? -1;
        if (other >= 0 && other !== i) {
          const colIdx = assignedIdx[other] ?? -1;
          if (colIdx >= 0) usedMask |= 1 << colIdx;
        }
      }
    }

    let bestColorIdx = 0;
    let minUsage = Infinity;
    let foundUnused = false;

    for (let cIdx = 0; cIdx < ARROW_PALETTE_IDS.length; cIdx += 1) {
      const isUsed = (usedMask & (1 << cIdx)) !== 0;
      if (!isUsed) {
        const usage = usageCounts[cIdx] ?? 0;
        if (!foundUnused || usage < minUsage) {
          foundUnused = true;
          minUsage = usage;
          bestColorIdx = cIdx;
        }
      }
    }

    if (!foundUnused) {
      minUsage = Infinity;
      for (let cIdx = 0; cIdx < ARROW_PALETTE_IDS.length; cIdx += 1) {
        const usage = usageCounts[cIdx] ?? 0;
        if (usage < minUsage) {
          minUsage = usage;
          bestColorIdx = cIdx;
        }
      }
    }

    assignedIdx[i] = bestColorIdx;
    usageCounts[bestColorIdx] = (usageCounts[bestColorIdx] ?? 0) + 1;
  }

  return rawArrows.map((arrow, idx) => ({
    ...arrow,
    color: ARROW_PALETTE_IDS[assignedIdx[idx] ?? 0] ?? 'cobalt',
  }));
}

interface CandidateOrientation {
  readonly cells: readonly Coord[];
  readonly direction: Direction;
  readonly outIds: readonly number[];
  readonly inIds: readonly number[];
  readonly newRank: number;
  readonly needsRebalance: boolean;
  readonly score: number;
}

/**
 * Generates a single puzzle using row/column ray indexing + dynamic topological
 * rank + bounded Pearce-Kelly DFS so 30x30 up to 500x500 (250k cells) stay fast.
 */
function generateSingleCandidate(
  spec: LevelSpec,
  candidateSeed: number,
): PuzzleDefinition | null {
  const {
    width,
    height,
    minLength,
    maxLength,
    turnBias,
    maxInitialFreeRatio,
    obstacleRatio,
    armorRatio,
    maxLockPairs,
  } = spec;

  const rng = createRng(candidateSeed);
  const totalCells = width * height;
  const maxArrows = Math.floor(totalCells / 2) + 8;

  const ownerGrid = new Int32Array(totalCells).fill(-1);
  const rank = new Float64Array(maxArrows);
  const directOut: number[][] = [];
  const directIn: number[][] = [];
  const arrowDepths = new Int32Array(maxArrows);
  const arrowHeadsX = new Int32Array(maxArrows);
  const arrowHeadsY = new Int32Array(maxArrows);
  const rawArrows: Omit<Arrow, 'color'>[] = [];

  // Row/Col spatial index for exit rays -> O(sqrt(N)) memory, ultra-fast on 500x500!
  const rowRight: number[][] = Array.from({ length: height }, () => []);
  const rowLeft: number[][] = Array.from({ length: height }, () => []);
  const colDown: number[][] = Array.from({ length: width }, () => []);
  const colUp: number[][] = Array.from({ length: width }, () => []);

  // Stamp buffers for zero-allocation checks.
  const ownCellStamp = new Int32Array(totalCells);
  const outArrowStamp = new Int32Array(maxArrows);
  const inArrowStamp = new Int32Array(maxArrows);
  const dfsStamp = new Int32Array(maxArrows);
  const tempVisitedStamp = new Int32Array(totalCells);
  let stampSeq = 1;
  let tempVisSeq = 1;
  let initialFreeSoFar = 0;

  const idxOf = (x: number, y: number) => y * width + x;

  // Scatter optional carved stone pillar obstacles (avoiding borders so edge lanes stay open).
  const obstacles: Coord[] = [];
  const targetObstacles = Math.min(90, Math.floor(totalCells * obstacleRatio));
  for (let i = 0; i < targetObstacles * 3 && obstacles.length < targetObstacles; i += 1) {
    const ox = 2 + Math.floor(rng() * Math.max(1, width - 4));
    const oy = 2 + Math.floor(rng() * Math.max(1, height - 4));
    const key = idxOf(ox, oy);
    if (ownerGrid[key] === -1) {
      ownerGrid[key] = OBSTACLE_CELL;
      obstacles.push({ x: ox, y: oy });
    }
  }

  // Checks if `outIds` can reach `inIds` along `directOut`, pruned strictly by rank!
  // Since `a -> b` implies `rank[a] > rank[b]`, any path from `u` to `v` cannot drop below `minInRank`.
  const canReachInIdsBounded = (
    outIds: readonly number[],
    inStampVal: number,
    minInRank: number,
  ): boolean => {
    stampSeq += 1;
    const visMark = stampSeq;
    const stack: number[] = [];

    for (let i = 0; i < outIds.length; i += 1) {
      const u = outIds[i]!;
      if (inArrowStamp[u] === inStampVal) return true;
      if ((rank[u] ?? 0) >= minInRank && dfsStamp[u] !== visMark) {
        dfsStamp[u] = visMark;
        stack.push(u);
      }
    }

    let steps = 0;
    const maxSteps = width >= 120 ? 140 : 400;

    while (stack.length > 0) {
      if (steps >= maxSteps) {
        // Conservatively reject deep cross-band bridge to preserve O(1) generation speed.
        return true;
      }
      steps += 1;
      const curr = stack.pop()!;
      const outs = directOut[curr];
      if (!outs) continue;

      for (let i = 0; i < outs.length; i += 1) {
        const nxt = outs[i]!;
        if (inArrowStamp[nxt] === inStampVal) {
          return true;
        }
        if ((rank[nxt] ?? 0) >= minInRank && dfsStamp[nxt] !== visMark) {
          dfsStamp[nxt] = visMark;
          stack.push(nxt);
        }
      }
    }

    return false;
  };

  // Rebalances ranks locally via forward+backward Pearce-Kelly topological slice when maxOutRank >= minInRank.
  const commitWithDynamicRank = (
    newIdx: number,
    outIds: readonly number[],
    inIds: readonly number[],
    proposedRank: number,
    needsRebalance: boolean,
  ) => {
    if (!needsRebalance) {
      rank[newIdx] = proposedRank;
      return;
    }

    // Collect forward reachable from `outIds` >= minInRank and backward reachable from `inIds` <= maxOutRank.
    let minInRank = Infinity;
    for (let i = 0; i < inIds.length; i += 1) {
      const r = rank[inIds[i]!] ?? 0;
      if (r < minInRank) minInRank = r;
    }
    let maxOutRank = -Infinity;
    for (let i = 0; i < outIds.length; i += 1) {
      const r = rank[outIds[i]!] ?? 0;
      if (r > maxOutRank) maxOutRank = r;
    }

    stampSeq += 1;
    const fwdMark = stampSeq;
    const deltaF: number[] = [];
    const stack: number[] = [];
    for (let i = 0; i < outIds.length; i += 1) {
      const u = outIds[i]!;
      if ((rank[u] ?? 0) >= minInRank && dfsStamp[u] !== fwdMark) {
        dfsStamp[u] = fwdMark;
        stack.push(u);
      }
    }
    while (stack.length > 0) {
      const cur = stack.pop()!;
      deltaF.push(cur);
      const outs = directOut[cur];
      if (!outs) continue;
      for (let i = 0; i < outs.length; i += 1) {
        const nxt = outs[i]!;
        if ((rank[nxt] ?? 0) >= minInRank && dfsStamp[nxt] !== fwdMark) {
          dfsStamp[nxt] = fwdMark;
          stack.push(nxt);
        }
      }
    }

    stampSeq += 1;
    const bwdMark = stampSeq;
    const deltaB: number[] = [];
    for (let i = 0; i < inIds.length; i += 1) {
      const v = inIds[i]!;
      if ((rank[v] ?? 0) <= maxOutRank && dfsStamp[v] !== bwdMark) {
        dfsStamp[v] = bwdMark;
        stack.push(v);
      }
    }
    while (stack.length > 0) {
      const cur = stack.pop()!;
      deltaB.push(cur);
      const ins = directIn[cur];
      if (!ins) continue;
      for (let i = 0; i < ins.length; i += 1) {
        const prev = ins[i]!;
        if ((rank[prev] ?? 0) <= maxOutRank && dfsStamp[prev] !== bwdMark) {
          dfsStamp[prev] = bwdMark;
          stack.push(prev);
        }
      }
    }

    // Sort deltaF descending (since edge a->b requires rank[a] > rank[b]) and deltaB descending.
    deltaF.sort((a, b) => (rank[b] ?? 0) - (rank[a] ?? 0));
    deltaB.sort((a, b) => (rank[b] ?? 0) - (rank[a] ?? 0));

    // Reassign ranks across [deltaB..., newIdx, deltaF...] keeping existing outer order intact!
    // Collect sorted rank slots currently held by deltaB union deltaF, plus room for newIdx.
    const merged = [...deltaB, newIdx, ...deltaF];
    const existingRanks: number[] = [];
    for (let i = 0; i < deltaB.length; i += 1) existingRanks.push(rank[deltaB[i]!] ?? 0);
    for (let i = 0; i < deltaF.length; i += 1) existingRanks.push(rank[deltaF[i]!] ?? 0);
    existingRanks.sort((a, b) => b - a);

    // Insert midpoint rank for newIdx cleanly between deltaB and deltaF.
    const splitPos = deltaB.length;
    const hi = existingRanks[splitPos - 1] ?? (existingRanks[0] ?? 0) + 1024;
    const lo = existingRanks[splitPos] ?? (existingRanks[existingRanks.length - 1] ?? 0) - 1024;
    const mid = (hi + lo) * 0.5;
    existingRanks.splice(splitPos, 0, mid);

    for (let i = 0; i < merged.length; i += 1) {
      rank[merged[i]!] = existingRanks[i] ?? mid;
    }
  };

  const evaluateOrientation = (
    cells: readonly Coord[],
  ): CandidateOrientation | null => {
    if (cells.length < 2) return null;
    const preHead = cells[cells.length - 2];
    const head = cells[cells.length - 1];
    if (!preHead || !head) return null;

    const direction = directionFromStep(preHead, head);
    if (!direction) return null;

    stampSeq += 1;
    const ownStamp = stampSeq;
    for (let i = 0; i < cells.length; i += 1) {
      const c = cells[i]!;
      ownCellStamp[idxOf(c.x, c.y)] = ownStamp;
    }

    // Walk direct ray from head to board border: reject self-blocking & obstacle hits.
    const delta = DIRECTION_VECTORS[direction];
    let rx = head.x + delta.x;
    let ry = head.y + delta.y;
    let rayLen = 0;
    const outIds: number[] = [];

    while (rx >= 0 && rx < width && ry >= 0 && ry < height) {
      const rKey = idxOf(rx, ry);
      if (ownCellStamp[rKey] === ownStamp) {
        return null;
      }
      const owner = ownerGrid[rKey] ?? -1;
      if (owner === OBSTACLE_CELL) {
        return null;
      }
      if (owner >= 0 && outArrowStamp[owner] !== ownStamp) {
        outArrowStamp[owner] = ownStamp;
        outIds.push(owner);
      }
      rayLen += 1;
      rx += delta.x;
      ry += delta.y;
    }

    // Collect existing arrows whose exit rays pass through this arrow's cells using row/col ray lists.
    const inIds: number[] = [];
    for (let i = 0; i < cells.length; i += 1) {
      const c = cells[i]!;
      const rr = rowRight[c.y]!;
      for (let j = 0; j < rr.length; j += 1) {
        const aIdx = rr[j]!;
        if ((arrowHeadsX[aIdx] ?? 0) < c.x && inArrowStamp[aIdx] !== ownStamp) {
          inArrowStamp[aIdx] = ownStamp;
          inIds.push(aIdx);
        }
      }
      const rl = rowLeft[c.y]!;
      for (let j = 0; j < rl.length; j += 1) {
        const aIdx = rl[j]!;
        if ((arrowHeadsX[aIdx] ?? 0) > c.x && inArrowStamp[aIdx] !== ownStamp) {
          inArrowStamp[aIdx] = ownStamp;
          inIds.push(aIdx);
        }
      }
      const cd = colDown[c.x]!;
      for (let j = 0; j < cd.length; j += 1) {
        const aIdx = cd[j]!;
        if ((arrowHeadsY[aIdx] ?? 0) < c.y && inArrowStamp[aIdx] !== ownStamp) {
          inArrowStamp[aIdx] = ownStamp;
          inIds.push(aIdx);
        }
      }
      const cu = colUp[c.x]!;
      for (let j = 0; j < cu.length; j += 1) {
        const aIdx = cu[j]!;
        if ((arrowHeadsY[aIdx] ?? 0) > c.y && inArrowStamp[aIdx] !== ownStamp) {
          inArrowStamp[aIdx] = ownStamp;
          inIds.push(aIdx);
        }
      }
    }

    // Check cycle freedom using topological rank (`a->b => rank[a] > rank[b]`).
    let maxOutRank = -Infinity;
    let maxOutDepth = 0;
    for (let i = 0; i < outIds.length; i += 1) {
      const u = outIds[i]!;
      const r = rank[u] ?? 0;
      if (r > maxOutRank) maxOutRank = r;
      const d = arrowDepths[u] ?? 1;
      if (d > maxOutDepth) maxOutDepth = d;
    }

    let minInRank = Infinity;
    for (let i = 0; i < inIds.length; i += 1) {
      const v = inIds[i]!;
      if (outArrowStamp[v] === ownStamp) {
        return null; // Direct 2-cycle!
      }
      const r = rank[v] ?? 0;
      if (r < minInRank) minInRank = r;
    }

    let newRank = 0;
    let needsRebalance = false;

    if (outIds.length === 0 && inIds.length === 0) {
      newRank = 0;
    } else if (outIds.length === 0) {
      newRank = minInRank - 1048576;
    } else if (inIds.length === 0) {
      newRank = maxOutRank + 1048576;
    } else if (maxOutRank < minInRank) {
      const mid = (maxOutRank + minInRank) * 0.5;
      if (mid > maxOutRank && mid < minInRank) {
        newRank = mid;
      } else if (width >= 80) {
        return null;
      } else {
        needsRebalance = true;
      }
    } else if (width >= 80) {
      // On large grids (80x80 to 500x500), strict rank ordering guarantees O(1) DAG safety.
      return null;
    } else {
      // On smaller grids, run bounded DFS & rebalance.
      if (canReachInIdsBounded(outIds, ownStamp, minInRank)) {
        return null;
      }
      needsRebalance = true;
    }

    const turns = countTurns(cells);
    const inCount = inIds.length;
    const outCount = outIds.length;

    const estimatedTargetArrows = Math.max(25, Math.floor(totalCells / 7));
    const maxFreeBudget = Math.max(
      3,
      Math.floor(estimatedTargetArrows * maxInitialFreeRatio),
    );
    const freeExitPenalty =
      outCount === 0 && initialFreeSoFar >= maxFreeBudget ? -70 : 0;

    const score =
      inCount * 24 +
      (inCount > 0 ? 18 : 0) +
      (outCount > 0 ? 24 : 0) +
      maxOutDepth * 6 +
      turns * 7 +
      cells.length * 3 +
      (rayLen === 0 && outCount === 0 ? -18 : 0) +
      freeExitPenalty +
      rng() * 4;

    return {
      cells,
      direction,
      outIds,
      inIds,
      newRank,
      needsRebalance,
      score,
    };
  };

  const commitArrow = (cand: CandidateOrientation) => {
    const newIdx = rawArrows.length;
    directOut.push([...cand.outIds]);
    directIn.push([...cand.inIds]);

    let d = 1;
    for (let i = 0; i < cand.outIds.length; i += 1) {
      const u = cand.outIds[i]!;
      directIn[u]?.push(newIdx);
      const ud = arrowDepths[u] ?? 1;
      if (ud + 1 > d) d = ud + 1;
    }
    for (let i = 0; i < cand.inIds.length; i += 1) {
      const v = cand.inIds[i]!;
      directOut[v]?.push(newIdx);
    }
    arrowDepths[newIdx] = d;

    commitWithDynamicRank(
      newIdx,
      cand.outIds,
      cand.inIds,
      cand.newRank,
      cand.needsRebalance,
    );

    if (cand.outIds.length === 0) {
      initialFreeSoFar += 1;
    }

    for (let i = 0; i < cand.cells.length; i += 1) {
      const c = cand.cells[i]!;
      ownerGrid[idxOf(c.x, c.y)] = newIdx;
    }

    const head = cand.cells[cand.cells.length - 1]!;
    arrowHeadsX[newIdx] = head.x;
    arrowHeadsY[newIdx] = head.y;

    switch (cand.direction) {
      case 'right':
        rowRight[head.y]?.push(newIdx);
        break;
      case 'left':
        rowLeft[head.y]?.push(newIdx);
        break;
      case 'down':
        colDown[head.x]?.push(newIdx);
        break;
      case 'up':
        colUp[head.x]?.push(newIdx);
        break;
    }

    const len = cand.cells.length;
    const style: ArrowStyle =
      len >= 12 ? 'bold' : len <= 4 ? 'slim' : 'standard';
    const tailStyle: TailStyle = TAIL_STYLES[newIdx % TAIL_STYLES.length]!;
    const armor: 1 | 2 =
      len >= 5 && rng() < armorRatio ? 2 : 1;

    rawArrows.push({
      id: `a${newIdx + 1}`,
      cells: cand.cells,
      direction: cand.direction,
      style,
      tailStyle,
      armor,
    });
  };

  const emptyNeighborCount = (x: number, y: number, visSeq = 0): number => {
    let count = 0;
    for (let d = 0; d < ALL_DIRECTIONS.length; d += 1) {
      const vec = DIRECTION_VECTORS[ALL_DIRECTIONS[d]!];
      const nx = x + vec.x;
      const ny = y + vec.y;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const key = idxOf(nx, ny);
      if (ownerGrid[key] === -1 && (visSeq === 0 || tempVisitedStamp[key] !== visSeq)) {
        count += 1;
      }
    }
    return count;
  };

  const growPathFrom = (
    start: Coord,
    targetLength: number,
    shapeMode: 'sweep' | 'staircase' | 'coil' | 'serpent',
  ): Coord[] => {
    tempVisSeq += 1;
    const visSeq = tempVisSeq;
    const path: Coord[] = [start];
    tempVisitedStamp[idxOf(start.x, start.y)] = visSeq;
    let lastDir: Direction | null = null;
    let stepsSinceTurn = 0;
    const coilSign = rng() < 0.5 ? 1 : -1;

    const dirIndex = (dir: Direction): number =>
      dir === 'up' ? 0 : dir === 'right' ? 1 : dir === 'down' ? 2 : 3;

    while (path.length < targetLength) {
      const curr = path[path.length - 1]!;
      let bestDir: Direction | null = null;
      let bestCoord: Coord | null = null;
      let bestWeight = -Infinity;
      let secondCoord: Coord | null = null;
      let secondDir: Direction | null = null;
      let secondWeight = -Infinity;

      for (let d = 0; d < ALL_DIRECTIONS.length; d += 1) {
        const dir = ALL_DIRECTIONS[d]!;
        const vec = DIRECTION_VECTORS[dir];
        const nx = curr.x + vec.x;
        const ny = curr.y + vec.y;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const key = idxOf(nx, ny);
        if (ownerGrid[key] !== -1 || tempVisitedStamp[key] === visSeq) continue;

        const deg = emptyNeighborCount(nx, ny, visSeq);

        let shapeBonus = 0;
        if (lastDir !== null) {
          const isTurn = lastDir !== dir;
          if (shapeMode === 'sweep') {
            shapeBonus =
              stepsSinceTurn < 4
                ? isTurn
                  ? -1.2
                  : 4.8
                : isTurn
                  ? 4.4
                  : 0.4;
          } else if (shapeMode === 'staircase') {
            shapeBonus = isTurn ? turnBias * 1.45 : -0.7;
          } else if (shapeMode === 'coil') {
            const deltaIdx = (dirIndex(dir) - dirIndex(lastDir) + 4) % 4;
            const preferredTurn = coilSign === 1 ? 1 : 3;
            shapeBonus =
              deltaIdx === preferredTurn
                ? turnBias * 1.6
                : isTurn
                  ? 1.1
                  : stepsSinceTurn < 2
                    ? 2.1
                    : -0.5;
          } else {
            shapeBonus = isTurn ? turnBias : 1.1;
          }
        }

        const warnsdorff = (4 - deg) * 2.2;
        const deadEndPenalty =
          deg === 0 && path.length + 1 < targetLength ? -6.0 : 0;
        const weight = shapeBonus + warnsdorff + deadEndPenalty + rng() * 1.6;

        if (weight > bestWeight) {
          secondWeight = bestWeight;
          secondCoord = bestCoord;
          secondDir = bestDir;
          bestWeight = weight;
          bestCoord = { x: nx, y: ny };
          bestDir = dir;
        } else if (weight > secondWeight) {
          secondWeight = weight;
          secondCoord = { x: nx, y: ny };
          secondDir = dir;
        }
      }

      if (!bestCoord || !bestDir) break;

      const useSecond = secondCoord !== null && secondDir !== null && rng() < 0.22;
      const chosenCoord = useSecond && secondCoord ? secondCoord : bestCoord;
      const chosenDir = useSecond && secondDir ? secondDir : bestDir;

      if (lastDir === chosenDir) {
        stepsSinceTurn += 1;
      } else {
        stepsSinceTurn = 0;
      }

      path.push(chosenCoord);
      tempVisitedStamp[idxOf(chosenCoord.x, chosenCoord.y)] = visSeq;
      lastDir = chosenDir;
    }

    return path;
  };

  let occupiedCells = obstacles.length;

  const tryPickBestCandidateFromPath = (
    path: readonly Coord[],
    minAcceptLen: number,
  ): CandidateOrientation | null => {
    const pickBetter = (
      current: CandidateOrientation | null,
      candidate: CandidateOrientation | null,
    ): CandidateOrientation | null => {
      if (!candidate) return current;
      if (!current || candidate.score > current.score) return candidate;
      return current;
    };

    const maxLen = path.length;
    const lengthsToTry: number[] = [maxLen];
    if (maxLen - 3 > minAcceptLen) lengthsToTry.push(maxLen - 3);
    const midLen = Math.floor((maxLen + minAcceptLen) * 0.5);
    if (midLen > minAcceptLen && midLen < maxLen - 3) lengthsToTry.push(midLen);
    if (minAcceptLen < maxLen) lengthsToTry.push(minAcceptLen);

    for (let li = 0; li < lengthsToTry.length; li += 1) {
      const len = lengthsToTry[li]!;
      let bestAtLen: CandidateOrientation | null = null;
      const maxStart = maxLen - len;
      const starts = maxStart === 0 ? [0] : [0, maxStart];

      for (let si = 0; si < starts.length; si += 1) {
        const s = starts[si]!;
        const sub = path.slice(s, s + len);
        bestAtLen = pickBetter(bestAtLen, evaluateOrientation(sub));
        bestAtLen = pickBetter(
          bestAtLen,
          evaluateOrientation([...sub].reverse()),
        );
      }

      if (bestAtLen) {
        return bestAtLen;
      }
    }

    return null;
  };

  const pickAnchorCell = (preferCenter: boolean): Coord | null => {
    let chosenStart: Coord | null = null;
    let bestAnchorScore = -Infinity;
    const probeSamples = width >= 200 ? 12 : 20;

    for (let p = 0; p < probeSamples; p += 1) {
      const rIdx = Math.floor(rng() * totalCells);
      if (ownerGrid[rIdx] !== -1) continue;
      const x = rIdx % width;
      const y = (rIdx - x) / width;
      const deg = emptyNeighborCount(x, y);
      if (deg === 0) continue;

      const centerDist =
        Math.abs(x - (width - 1) / 2) + Math.abs(y - (height - 1) / 2);
      const anchorScore =
        (4 - deg) * 2.5 +
        (preferCenter ? -centerDist * 0.08 : 0) +
        rng() * 3;
      if (anchorScore > bestAnchorScore) {
        bestAnchorScore = anchorScore;
        chosenStart = { x, y };
      }
    }
    return chosenStart;
  };

  const shapeModes: readonly ('sweep' | 'staircase' | 'coil' | 'serpent')[] = [
    'sweep',
    'staircase',
    'coil',
    'serpent',
  ];

  // Pass 1: Long sweeping/coiled/staircase arrows (~52% of grid cells).
  const longTargetCells = Math.floor(totalCells * 0.52);
  const longMinAccept = Math.min(10, Math.max(7, Math.floor(maxLength * 0.45)));
  let idlePass1 = 0;
  const maxIdlePass1 = width >= 150 ? 120 : 220;

  for (
    let attempt = 0;
    attempt < totalCells &&
    occupiedCells < longTargetCells &&
    idlePass1 < maxIdlePass1;
    attempt += 1
  ) {
    const start = pickAnchorCell(true);
    if (!start) {
      idlePass1 += 1;
      continue;
    }

    const shapeMode = shapeModes[Math.floor(rng() * shapeModes.length)]!;
    const minLong = Math.max(longMinAccept, Math.floor(maxLength * 0.55));
    const desiredLen =
      minLong + Math.floor(rng() * (maxLength - minLong + 1));
    const path = growPathFrom(start, desiredLen, shapeMode);

    if (path.length < longMinAccept) {
      idlePass1 += 1;
      continue;
    }

    const chosen = tryPickBestCandidateFromPath(path, longMinAccept);
    if (chosen) {
      commitArrow(chosen);
      occupiedCells += chosen.cells.length;
      idlePass1 = 0;
    } else {
      idlePass1 += 1;
    }
  }

  // Pass 2: Medium interlocking arrows (~78% cumulative fill).
  const medTargetCells = Math.floor(totalCells * 0.78);
  const medMax = Math.min(13, maxLength);
  const medMin = Math.max(4, minLength);
  let idlePass2 = 0;
  const maxIdlePass2 = width >= 150 ? 100 : 180;

  for (
    let attempt = 0;
    attempt < totalCells &&
    occupiedCells < medTargetCells &&
    idlePass2 < maxIdlePass2;
    attempt += 1
  ) {
    const start = pickAnchorCell(false);
    if (!start) {
      idlePass2 += 1;
      continue;
    }

    const shapeMode = shapeModes[Math.floor(rng() * shapeModes.length)]!;
    const desiredLen = medMin + Math.floor(rng() * (medMax - medMin + 1));
    const path = growPathFrom(start, desiredLen, shapeMode);
    if (path.length < 4) {
      idlePass2 += 1;
      continue;
    }

    const chosen = tryPickBestCandidateFromPath(path, 4);
    if (chosen) {
      commitArrow(chosen);
      occupiedCells += chosen.cells.length;
      idlePass2 = 0;
    } else {
      idlePass2 += 1;
    }
  }

  // Pass 3: Compact sweep to pack remaining small pockets.
  const remainingCoords: Coord[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (ownerGrid[idxOf(x, y)] === -1 && emptyNeighborCount(x, y) > 0) {
        remainingCoords.push({ x, y });
      }
    }
  }
  shuffleInPlace(remainingCoords, rng);

  for (let i = 0; i < remainingCoords.length; i += 1) {
    const start = remainingCoords[i]!;
    if (ownerGrid[idxOf(start.x, start.y)] !== -1) continue;
    const path = growPathFrom(start, Math.min(5, maxLength), 'serpent');
    const chosen = tryPickBestCandidateFromPath(path, 2);
    if (chosen) {
      commitArrow(chosen);
      occupiedCells += chosen.cells.length;
    }
  }

  if (rawArrows.length === 0) return null;

  const coloredArrows = assignBalancedColors(rawArrows, width, height);
  const analysis = validateAndAnalyzePuzzle(
    coloredArrows,
    width,
    height,
    obstacles,
  );
  if (!analysis.valid) {
    return null;
  }

  // Inject deterministic Key & Lock pairs strictly respecting topological elimination order.
  const order = analysis.eliminationOrder;
  const idToIndex = new Map<string, number>();
  for (let i = 0; i < coloredArrows.length; i += 1) {
    idToIndex.set(coloredArrows[i]!.id, i);
  }

  const mutableArrows = [...coloredArrows];
  const desiredPairs =
    order.length >= 20 && maxLockPairs > 0
      ? Math.min(maxLockPairs, Math.floor(order.length / 40) + 1)
      : 0;
  const usedKeyOrLock = new Set<string>();

  for (let p = 0; p < desiredPairs; p += 1) {
    const keyPos = Math.floor(
      order.length * (0.1 + rng() * 0.25),
    );
    const lockPos = Math.floor(
      order.length * (0.65 + rng() * 0.25),
    );
    if (keyPos >= lockPos) continue;

    const keyId = order[keyPos];
    const lockId = order[lockPos];
    if (!keyId || !lockId || usedKeyOrLock.has(keyId) || usedKeyOrLock.has(lockId)) {
      continue;
    }

    const keyIdx = idToIndex.get(keyId);
    const lockIdx = idToIndex.get(lockId);
    if (keyIdx === undefined || lockIdx === undefined) continue;

    usedKeyOrLock.add(keyId);
    usedKeyOrLock.add(lockId);

    mutableArrows[keyIdx] = {
      ...mutableArrows[keyIdx]!,
      isKey: true,
    };
    mutableArrows[lockIdx] = {
      ...mutableArrows[lockIdx]!,
      lockedByArrowId: keyId,
    };
  }

  const finalAnalysis =
    usedKeyOrLock.size > 0
      ? validateAndAnalyzePuzzle(mutableArrows, width, height, obstacles)
      : analysis;

  if (!finalAnalysis.valid) {
    return null;
  }

  return {
    id: `level-${spec.levelNumber}`,
    title: `Level ${spec.levelNumber}`,
    width,
    height,
    difficulty: spec.difficulty,
    levelNumber: spec.levelNumber,
    seed: spec.seed,
    arrows: mutableArrows,
    obstacles,
    metrics: finalAnalysis.metrics,
  };
}

/**
 * Generates any sequential level puzzle >= 1 (30x30 up to 500x500) with
 * consistent deterministic layout and weighted difficulty escalation.
 */
export function generateLevelPuzzle(
  levelNumber: number,
  overrideSeed?: number,
  overrideDifficulty?: LevelSpec['difficulty'],
): PuzzleDefinition {
  const spec = getLevelSpec(levelNumber, overrideDifficulty);
  const baseSeed = overrideSeed ?? spec.seed;

  let best: PuzzleDefinition | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < spec.sampleCandidates; i += 1) {
    const attemptSeed = (baseSeed + i * 7919) >>> 0;
    const candidate = generateSingleCandidate(spec, attemptSeed);
    if (!candidate) continue;

    const { metrics } = candidate;
    const freeRatio = metrics.initialFreeCount / Math.max(1, metrics.arrowCount);
    const depthBonus = metrics.maxChainDepth * 18;
    const fillBonus = metrics.fillRatio * 100;
    const depthPenalty =
      metrics.maxChainDepth < spec.minChainDepth
        ? (spec.minChainDepth - metrics.maxChainDepth) * 35
        : 0;
    const freePenalty =
      freeRatio > spec.maxInitialFreeRatio
        ? (freeRatio - spec.maxInitialFreeRatio) * 180
        : 0;

    const score = depthBonus + fillBonus - depthPenalty - freePenalty;
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  if (!best) {
    for (let fallbackOffset = 0; fallbackOffset < 20; fallbackOffset += 1) {
      const candidate = generateSingleCandidate(
        spec,
        (baseSeed + 104729 + fallbackOffset * 31) >>> 0,
      );
      if (candidate) {
        best = candidate;
        break;
      }
    }
  }

  if (!best) {
    throw new Error(`Failed to generate puzzle for level ${spec.levelNumber}.`);
  }

  return best;
}
