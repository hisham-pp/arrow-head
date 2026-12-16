import { DIRECTION_ANGLES_DEG, DIRECTION_VECTORS } from '../../engine/directions';
import {
  buildExtendedCells,
  CELL_SIZE,
  cellCenter,
  CORNER_RADIUS,
  HEAD_TRIM_CELLS,
  type Point2D,
  slicePolyline,
} from '../../engine/geometry';
import type { Arrow, ArrowPaletteId, ArrowStyle, Coord } from '../../types/game';

export interface CanvasPalette {
  readonly boardBg: string;
  readonly dotColor: string;
  readonly obstacleFill: string;
  readonly obstacleStroke: string;
  readonly focusRing: string;
  readonly warning: string;
  readonly danger: string;
  readonly armorBand: string;
  readonly keyBadge: string;
  readonly lockBadge: string;
  readonly arrows: Readonly<Record<ArrowPaletteId, string>>;
}

export const LIGHT_CANVAS_PALETTE: CanvasPalette = {
  boardBg: '#ebe6db',
  dotColor: 'rgba(145, 136, 122, 0.55)',
  obstacleFill: '#cbc3b3',
  obstacleStroke: '#a99f8d',
  focusRing: '#1e3a5f',
  warning: '#c97a16',
  danger: '#c93b2b',
  armorBand: '#fcfbf8',
  keyBadge: '#d99018',
  lockBadge: '#5a554c',
  arrows: {
    coral: '#d6453a',
    cobalt: '#2457a6',
    emerald: '#1b7a58',
    amber: '#c97e14',
    violet: '#6b47a8',
    cyan: '#177487',
  },
};

export const DARK_CANVAS_PALETTE: CanvasPalette = {
  boardBg: '#181715',
  dotColor: 'rgba(130, 122, 110, 0.36)',
  obstacleFill: '#33302b',
  obstacleStroke: '#4c4740',
  focusRing: '#f2efe9',
  warning: '#e5a443',
  danger: '#e56b5d',
  armorBand: '#f2efe9',
  keyBadge: '#e9ab42',
  lockBadge: '#a8a298',
  arrows: {
    coral: '#eb6f63',
    cobalt: '#6596e6',
    emerald: '#48b88c',
    amber: '#e4a746',
    violet: '#9c7ee0',
    cyan: '#48b2c7',
  },
};

const STYLE_STROKE_WIDTH: Readonly<Record<ArrowStyle, number>> = {
  slim: 19,
  standard: 24,
  bold: 29,
};

export interface ArrowBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export function computeArrowBounds(arrow: Arrow): ArrowBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < arrow.cells.length; i += 1) {
    const c = arrow.cells[i]!;
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
  }
  return { minX, minY, maxX, maxY };
}

function traceRoundedPolyline(
  ctx: CanvasRenderingContext2D,
  points: readonly Point2D[],
  cornerRadius = CORNER_RADIUS,
): void {
  const first = points[0];
  if (!first) return;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);

  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1]!;
    const curr = points[i]!;
    const next = points[i + 1]!;

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 0.01 || len2 < 0.01) continue;

    const cross = Math.abs(v1x * v2y - v1y * v2x);
    if (cross < 0.01) {
      ctx.lineTo(curr.x, curr.y);
      continue;
    }

    const r = Math.min(cornerRadius, len1 * 0.48, len2 * 0.48);
    const bx = curr.x - (v1x / len1) * r;
    const by = curr.y - (v1y / len1) * r;
    const ax = curr.x + (v2x / len2) * r;
    const ay = curr.y + (v2y / len2) * r;

    ctx.lineTo(bx, by);
    ctx.quadraticCurveTo(curr.x, curr.y, ax, ay);
  }

  const last = points[points.length - 1];
  if (last) {
    ctx.lineTo(last.x, last.y);
  }
}

function drawArrowHeadPolygon(
  ctx: CanvasRenderingContext2D,
  headCenter: Point2D,
  angleDeg: number,
  scale: number,
): void {
  ctx.save();
  ctx.translate(headCenter.x, headCenter.y);
  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.moveTo(-15, -22);
  ctx.lineTo(30, 0);
  ctx.lineTo(-15, 22);
  ctx.lineTo(-7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export interface DrawArrowOptions {
  readonly offsetCells: number;
  readonly opacity: number;
  readonly isArmored: boolean;
  readonly isLocked: boolean;
  readonly isFocused: boolean;
  readonly isHinted: boolean;
  readonly isBlocked: boolean;
  readonly simplified: boolean;
}

export function drawArrowOnCanvas(
  ctx: CanvasRenderingContext2D,
  arrow: Arrow,
  boardWidth: number,
  boardHeight: number,
  palette: CanvasPalette,
  opts: DrawArrowOptions,
): void {
  const color = palette.arrows[arrow.color];
  const baseWidth = STYLE_STROKE_WIDTH[arrow.style];
  const angleDeg = DIRECTION_ANGLES_DEG[arrow.direction];
  const headScale =
    arrow.style === 'bold' ? 1.08 : arrow.style === 'slim' ? 0.88 : 1;

  const lengthCells = Math.max(1, arrow.cells.length - 1);
  let shaftPoints: Point2D[];
  let headCenter: Point2D;

  if (opts.offsetCells <= 0.0001) {
    // Fast direct point mapping for stationary arrows.
    shaftPoints = arrow.cells.map((c) => cellCenter(c));
    const last = shaftPoints[shaftPoints.length - 1]!;
    headCenter = last;
    const delta = DIRECTION_VECTORS[arrow.direction];
    shaftPoints[shaftPoints.length - 1] = {
      x: last.x - delta.x * (HEAD_TRIM_CELLS * CELL_SIZE),
      y: last.y - delta.y * (HEAD_TRIM_CELLS * CELL_SIZE),
    };
  } else {
    const extraSteps = Math.max(boardWidth, boardHeight) + arrow.cells.length + 4;
    const extended = buildExtendedCells(arrow, extraSteps);
    const startDist = opts.offsetCells;
    const headDist = startDist + lengthCells;
    const shaftEndDist = Math.max(startDist + 0.05, headDist - HEAD_TRIM_CELLS);
    shaftPoints = slicePolyline(extended, startDist, shaftEndDist);
    const fullPts = slicePolyline(extended, startDist, headDist);
    headCenter = fullPts[fullPts.length - 1] ?? cellCenter(arrow.cells[arrow.cells.length - 1]!);
  }

  ctx.save();
  ctx.globalAlpha = opts.opacity * (opts.isLocked ? 0.62 : 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Highlight rings for focus / hint / blocked state.
  if (opts.isFocused || opts.isHinted || opts.isBlocked) {
    const haloColor = opts.isBlocked
      ? palette.danger
      : opts.isHinted
        ? palette.warning
        : palette.focusRing;
    ctx.save();
    ctx.globalAlpha = opts.opacity * (opts.isFocused ? 0.55 : 0.45);
    ctx.strokeStyle = haloColor;
    ctx.fillStyle = haloColor;
    ctx.lineWidth = baseWidth + 14;
    traceRoundedPolyline(ctx, shaftPoints);
    ctx.stroke();
    drawArrowHeadPolygon(ctx, headCenter, angleDeg, headScale * 1.28);
    ctx.restore();
  }

  // Soft contact shadow when detailed view is active.
  if (!opts.simplified) {
    ctx.save();
    ctx.translate(0, 3.5);
    ctx.globalAlpha = opts.opacity * 0.14;
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    ctx.lineWidth = baseWidth;
    traceRoundedPolyline(ctx, shaftPoints);
    ctx.stroke();
    drawArrowHeadPolygon(ctx, headCenter, angleDeg, headScale);
    ctx.restore();
  }

  // Main matte shaft.
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = baseWidth;
  traceRoundedPolyline(ctx, shaftPoints);
  ctx.stroke();

  // Tail ornament variety (only in detailed view).
  if (!opts.simplified && shaftPoints.length >= 2) {
    const tail = shaftPoints[0]!;
    const second = shaftPoints[1]!;
    const tx = second.x - tail.x;
    const ty = second.y - tail.y;
    const tAngle = Math.atan2(ty, tx);

    if (arrow.tailStyle === 'cap') {
      ctx.beginPath();
      ctx.arc(tail.x, tail.y, baseWidth * 0.62, 0, Math.PI * 2);
      ctx.fill();
    } else if (arrow.tailStyle === 'notch') {
      ctx.save();
      ctx.translate(tail.x, tail.y);
      ctx.rotate(tAngle);
      ctx.fillStyle = palette.boardBg;
      ctx.beginPath();
      ctx.moveTo(-baseWidth * 0.55, -baseWidth * 0.38);
      ctx.lineTo(baseWidth * 0.15, 0);
      ctx.lineTo(-baseWidth * 0.55, baseWidth * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Crisp arrowhead.
  ctx.fillStyle = color;
  drawArrowHeadPolygon(ctx, headCenter, angleDeg, headScale);

  // Armor twin collar band behind arrowhead when armor === 2.
  if (!opts.simplified && opts.isArmored) {
    const delta = DIRECTION_VECTORS[arrow.direction];
    const collarX = headCenter.x - delta.x * 26;
    const collarY = headCenter.y - delta.y * 26;
    ctx.save();
    ctx.translate(collarX, collarY);
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.fillStyle = palette.armorBand;
    ctx.fillRect(-7, -baseWidth * 0.58, 5, baseWidth * 1.16);
    ctx.fillRect(2, -baseWidth * 0.58, 5, baseWidth * 1.16);
    ctx.restore();
  }

  // Key or Padlock badge near tail/neck so special items stand out clearly.
  if (!opts.simplified && (arrow.isKey || opts.isLocked)) {
    const badgePos = shaftPoints[0] ?? headCenter;
    ctx.save();
    ctx.globalAlpha = opts.opacity;
    ctx.fillStyle = arrow.isKey ? palette.keyBadge : palette.lockBadge;
    ctx.beginPath();
    ctx.arc(badgePos.x, badgePos.y, 17, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = palette.armorBand;
    ctx.lineWidth = 2.6;
    if (arrow.isKey) {
      // Tiny key ring + stem.
      ctx.beginPath();
      ctx.arc(badgePos.x - 4, badgePos.y, 4.2, 0, Math.PI * 2);
      ctx.moveTo(badgePos.x + 0.5, badgePos.y);
      ctx.lineTo(badgePos.x + 7.5, badgePos.y);
      ctx.moveTo(badgePos.x + 5.5, badgePos.y);
      ctx.lineTo(badgePos.x + 5.5, badgePos.y + 3.5);
      ctx.stroke();
    } else {
      // Tiny padlock shackle + body.
      ctx.beginPath();
      ctx.arc(badgePos.x, badgePos.y - 2.5, 4, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = palette.armorBand;
      ctx.fillRect(badgePos.x - 5.5, badgePos.y - 1.5, 11, 8.5);
    }
    ctx.restore();
  }

  ctx.restore();
}

export function drawObstacleOnCanvas(
  ctx: CanvasRenderingContext2D,
  coord: Coord,
  palette: CanvasPalette,
  simplified: boolean,
): void {
  const c = cellCenter(coord);
  ctx.save();
  ctx.fillStyle = palette.obstacleFill;
  ctx.strokeStyle = palette.obstacleStroke;
  ctx.lineWidth = simplified ? 2 : 4;

  const r = 34;
  ctx.beginPath();
  ctx.roundRect(c.x - r, c.y - r, r * 2, r * 2, 14);
  ctx.fill();
  if (!simplified) {
    ctx.stroke();
    // Subtle inner stone bevel X mark.
    ctx.beginPath();
    ctx.moveTo(c.x - 13, c.y - 13);
    ctx.lineTo(c.x + 13, c.y + 13);
    ctx.moveTo(c.x + 13, c.y - 13);
    ctx.lineTo(c.x - 13, c.y + 13);
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
}
