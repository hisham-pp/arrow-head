import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DIRECTION_LABELS } from '../../engine/directions';
import {
  CELL_SIZE,
  cellCenter,
  getDistanceToBoardEdge,
} from '../../engine/geometry';
import { buildCellOwnerGrid } from '../../engine/solver';
import type {
  Arrow,
  BlockedFeedback,
  Direction,
  ExitingArrow,
  PuzzleDefinition,
} from '../../types/game';
import { ZoomInIcon, ZoomOutIcon } from '../Icons';
import {
  type ArrowBounds,
  computeArrowBounds,
  DARK_CANVAS_PALETTE,
  drawArrowOnCanvas,
  drawObstacleOnCanvas,
  LIGHT_CANVAS_PALETTE,
} from './canvasRenderer';
import './GameBoard.css';

interface GameBoardProps {
  readonly puzzle: PuzzleDefinition;
  readonly remainingArrows: readonly Arrow[];
  readonly clearedSet: ReadonlySet<string>;
  readonly crackedSet: ReadonlySet<string>;
  readonly exitingArrows: readonly ExitingArrow[];
  readonly blockedFeedback: BlockedFeedback | null;
  readonly hintArrowId: string | null;
  readonly focusedArrowId: string | null;
  readonly interactive: boolean;
  readonly resolvedTheme: 'light' | 'dark';
  readonly announcement: string;
  readonly onFocusArrow: (arrowId: string | null) => void;
  readonly onActivateArrow: (arrowId: string) => void;
  readonly onNavigateDirection: (dir: Direction) => void;
  readonly onPruneExits: (activeIds: readonly string[]) => void;
  readonly onZoomTap?: () => void;
}

const PADDING_UNITS = 24;
const BLOCKED_ANIM_MS = 380;
const MIN_ZOOM = 1;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

function easeInPower(t: number): number {
  return t * t * (0.3 + 0.7 * t);
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function GameBoard({
  puzzle,
  remainingArrows,
  clearedSet,
  crackedSet,
  exitingArrows,
  blockedFeedback,
  hintArrowId,
  focusedArrowId,
  interactive,
  resolvedTheme,
  announcement,
  onFocusArrow,
  onActivateArrow,
  onNavigateDirection,
  onPruneExits,
  onZoomTap,
}: GameBoardProps) {
  const maxZoom = Math.max(4, Math.ceil(puzzle.width / 10));
  const initialZoom = puzzle.width > 64 ? clamp(puzzle.width / 34, 1, maxZoom) : 1;

  const [zoom, setZoom] = useState<number>(initialZoom);
  const [pan, setPan] = useState<{ x: number; y: number }>(() => {
    if (initialZoom <= 1) return { x: 0, y: 0 };
    const fullW = puzzle.width * CELL_SIZE + PADDING_UNITS * 2;
    const viewW = fullW / initialZoom;
    return {
      x: Math.max(0, (fullW - viewW) * 0.5),
      y: Math.max(0, (fullW - viewW) * 0.5),
    };
  });
  const [isDragging, setIsDragging] = useState(false);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({
    w: 600,
    h: 600,
  });

  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const boundsById = useMemo(() => {
    const map = new Map<string, ArrowBounds>();
    for (let i = 0; i < puzzle.arrows.length; i += 1) {
      const a = puzzle.arrows[i]!;
      map.set(a.id, computeArrowBounds(a));
    }
    return map;
  }, [puzzle.arrows]);

  const ownerGrid = useMemo(
    () =>
      buildCellOwnerGrid(
        remainingArrows,
        puzzle.width,
        puzzle.height,
        puzzle.obstacles,
      ),
    [remainingArrows, puzzle.width, puzzle.height, puzzle.obstacles],
  );

  // Measure responsive square container via ResizeObserver.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, Math.round(entry.contentRect.width));
      const h = Math.max(200, Math.round(entry.contentRect.height));
      setCanvasSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    });
    ro.observe(frame);
    return () => ro.disconnect();
  }, []);

  const boardWidthPx = puzzle.width * CELL_SIZE;
  const boardHeightPx = puzzle.height * CELL_SIZE;
  const fullW = boardWidthPx + PADDING_UNITS * 2;
  const fullH = boardHeightPx + PADDING_UNITS * 2;
  const viewW = fullW / zoom;
  const viewH = fullH / zoom;
  const maxPanX = Math.max(0, fullW - viewW);
  const maxPanY = Math.max(0, fullH - viewH);
  const clampedPanX = clamp(pan.x, 0, maxPanX);
  const clampedPanY = clamp(pan.y, 0, maxPanY);

  // Auto-pan gently when keyboard focus or hint moves outside the zoomed viewport.
  const ensureCoordVisible = useCallback(
    (coord: { readonly x: number; readonly y: number }) => {
      if (zoom <= 1.05) return;
      const pt = cellCenter(coord);
      const margin = viewW * 0.22;
      const curLeft = -PADDING_UNITS + clampedPanX;
      const curTop = -PADDING_UNITS + clampedPanY;
      const curRight = curLeft + viewW;
      const curBottom = curTop + viewH;

      let nextX = clampedPanX;
      let nextY = clampedPanY;

      if (pt.x < curLeft + margin) {
        nextX = pt.x - margin + PADDING_UNITS;
      } else if (pt.x > curRight - margin) {
        nextX = pt.x + margin - viewW + PADDING_UNITS;
      }

      if (pt.y < curTop + margin) {
        nextY = pt.y - margin + PADDING_UNITS;
      } else if (pt.y > curBottom - margin) {
        nextY = pt.y + margin - viewH + PADDING_UNITS;
      }

      const targetX = clamp(nextX, 0, maxPanX);
      const targetY = clamp(nextY, 0, maxPanY);
      if (Math.abs(targetX - clampedPanX) > 1 || Math.abs(targetY - clampedPanY) > 1) {
        setPan({ x: targetX, y: targetY });
      }
    },
    [zoom, viewW, viewH, clampedPanX, clampedPanY, maxPanX, maxPanY],
  );

  // Keep focused or hinted arrows visible when zoomed in.
  const activeAttentionId = hintArrowId ?? focusedArrowId;
  useEffect(() => {
    if (!activeAttentionId) return;
    const arrow = remainingArrows.find((a) => a.id === activeAttentionId);
    const head = arrow?.cells[arrow.cells.length - 1];
    if (!head) return;
    const rafId = window.requestAnimationFrame(() => {
      ensureCoordVisible(head);
    });
    return () => window.cancelAnimationFrame(rafId);
    // Pan gently only when active focus/hint ID changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAttentionId]);

  const applyZoom = useCallback(
    (nextZoomRaw: number, anchorRatioX = 0.5, anchorRatioY = 0.5) => {
      const nextZoom = clamp(Number(nextZoomRaw.toFixed(2)), MIN_ZOOM, maxZoom);
      if (Math.abs(nextZoom - zoom) < 0.01) return;
      if (nextZoom <= 1.02) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }

      const worldX = clampedPanX + viewW * anchorRatioX;
      const worldY = clampedPanY + viewH * anchorRatioY;
      const nextW = fullW / nextZoom;
      const nextH = fullH / nextZoom;

      setZoom(nextZoom);
      setPan({
        x: clamp(worldX - nextW * anchorRatioX, 0, Math.max(0, fullW - nextW)),
        y: clamp(worldY - nextH * anchorRatioY, 0, Math.max(0, fullH - nextH)),
      });
    },
    [zoom, maxZoom, clampedPanX, clampedPanY, viewW, viewH, fullW, fullH],
  );

  const hasActiveAnimations =
    exitingArrows.length > 0 || blockedFeedback !== null;

  // Render canvas frame (static + active rAF loop when animating).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const pxW = Math.round(canvasSize.w * dpr);
    const pxH = Math.round(canvasSize.h * dpr);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }

    const palette =
      resolvedTheme === 'dark' ? DARK_CANVAS_PALETTE : LIGHT_CANVAS_PALETTE;
    const reduced = prefersReducedMotion();

    const drawFrame = (frameNow: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = palette.boardBg;
      ctx.fillRect(0, 0, pxW, pxH);

      const scaleX = pxW / viewW;
      const scaleY = pxH / viewH;
      const scale = Math.min(scaleX, scaleY);
      const viewOriginX = -PADDING_UNITS + clampedPanX;
      const viewOriginY = -PADDING_UNITS + clampedPanY;

      ctx.setTransform(
        scale,
        0,
        0,
        scale,
        -viewOriginX * scale,
        -viewOriginY * scale,
      );

      const visMinCellX = Math.max(0, Math.floor(viewOriginX / CELL_SIZE) - 1);
      const visMinCellY = Math.max(0, Math.floor(viewOriginY / CELL_SIZE) - 1);
      const visMaxCellX = Math.min(
        puzzle.width - 1,
        Math.ceil((viewOriginX + viewW) / CELL_SIZE) + 1,
      );
      const visMaxCellY = Math.min(
        puzzle.height - 1,
        Math.ceil((viewOriginY + viewH) / CELL_SIZE) + 1,
      );

      const cellScreenPx = (CELL_SIZE * scale) / dpr;
      const simplified = cellScreenPx < 6;

      // Subtle center dot matrix (only when readable on screen, zero square gridlines!).
      if (cellScreenPx >= 5) {
        const dotR = clamp(Math.max(4.5, 1.35 / (scale / dpr)), 4.5, 11);
        ctx.fillStyle = palette.dotColor;
        ctx.beginPath();
        for (let y = visMinCellY; y <= visMaxCellY; y += 1) {
          const cy = y * CELL_SIZE + CELL_SIZE / 2;
          for (let x = visMinCellX; x <= visMaxCellX; x += 1) {
            const cx = x * CELL_SIZE + CELL_SIZE / 2;
            ctx.moveTo(cx + dotR, cy);
            ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
          }
        }
        ctx.fill();
      }

      // Carved stone pillar obstacles inside visible viewport.
      for (let i = 0; i < puzzle.obstacles.length; i += 1) {
        const obs = puzzle.obstacles[i]!;
        if (
          obs.x >= visMinCellX &&
          obs.x <= visMaxCellX &&
          obs.y >= visMinCellY &&
          obs.y <= visMaxCellY
        ) {
          drawObstacleOnCanvas(ctx, obs, palette, simplified);
        }
      }

      // Compute blocked lunge offset if active.
      let blockedOffset = 0;
      if (!reduced && blockedFeedback && blockedFeedback.reason === 'ray') {
        const progress = clamp(
          (frameNow - blockedFeedback.startedAt) / BLOCKED_ANIM_MS,
          0,
          1,
        );
        const maxLunge = Math.max(0.32, blockedFeedback.travelCells - 0.62);
        blockedOffset =
          progress <= 0.36
            ? easeOutQuad(progress / 0.36) * maxLunge
            : maxLunge * (1 - easeOutQuad((progress - 0.36) / 0.64));
      }

      // Draw remaining arrows intersecting viewport.
      for (let i = 0; i < remainingArrows.length; i += 1) {
        const arrow = remainingArrows[i]!;
        const b = boundsById.get(arrow.id);
        const isBlockedThis = blockedFeedback?.arrowId === arrow.id;
        if (
          b &&
          !isBlockedThis &&
          (b.maxX < visMinCellX ||
            b.minX > visMaxCellX ||
            b.maxY < visMinCellY ||
            b.minY > visMaxCellY)
        ) {
          continue;
        }

        const isLocked =
          Boolean(arrow.lockedByArrowId) && !clearedSet.has(arrow.lockedByArrowId!);
        const isArmored = arrow.armor === 2 && !crackedSet.has(arrow.id);
        const isKeyHighlighted =
          blockedFeedback?.reason === 'locked' &&
          blockedFeedback.keyArrowId === arrow.id;

        drawArrowOnCanvas(ctx, arrow, puzzle.width, puzzle.height, palette, {
          offsetCells: isBlockedThis ? blockedOffset : 0,
          opacity: 1,
          isArmored,
          isLocked,
          isFocused: focusedArrowId === arrow.id,
          isHinted: hintArrowId === arrow.id || isKeyHighlighted,
          isBlocked: isBlockedThis,
          simplified,
        });
      }

      // Draw flying exiting arrows.
      for (let i = 0; i < exitingArrows.length; i += 1) {
        const exit = exitingArrows[i]!;
        const head = exit.arrow.cells[exit.arrow.cells.length - 1];
        const edgeDist = head
          ? getDistanceToBoardEdge(
              head,
              exit.arrow.direction,
              puzzle.width,
              puzzle.height,
            )
          : 4;
        const totalCells = exit.arrow.cells.length - 1 + edgeDist + 2.5;
        const duration = reduced ? 170 : 240 + totalCells * 30;
        const progress = clamp((frameNow - exit.startedAt) / duration, 0, 1);
        const offset = reduced ? 0 : easeInPower(progress) * totalCells;
        const opacity = reduced
          ? 1 - progress
          : progress > 0.82
            ? Math.max(0, 1 - (progress - 0.82) / 0.18)
            : 1;

        drawArrowOnCanvas(ctx, exit.arrow, puzzle.width, puzzle.height, palette, {
          offsetCells: offset,
          opacity,
          isArmored: false,
          isLocked: false,
          isFocused: false,
          isHinted: false,
          isBlocked: false,
          simplified,
        });
      }

      // Impact ring on blocked cell.
      if (blockedFeedback) {
        const progress = clamp(
          (frameNow - blockedFeedback.startedAt) / 460,
          0,
          1,
        );
        const impactC = cellCenter(blockedFeedback.impactCell);
        ctx.save();
        ctx.globalAlpha = 1 - progress;
        ctx.strokeStyle =
          blockedFeedback.reason === 'locked' ? palette.warning : palette.danger;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(impactC.x, impactC.y, 18 + progress * 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    };

    if (!hasActiveAnimations) {
      drawFrame(performance.now());
      return;
    }

    let rafId = 0;
    const tick = (frameNow: number) => {
      drawFrame(frameNow);

      const activeExitIds: string[] = [];
      for (const exit of exitingArrows) {
        const head = exit.arrow.cells[exit.arrow.cells.length - 1];
        const edgeDist = head
          ? getDistanceToBoardEdge(
              head,
              exit.arrow.direction,
              puzzle.width,
              puzzle.height,
            )
          : 4;
        const totalCells = exit.arrow.cells.length - 1 + edgeDist + 2.5;
        const duration = reduced ? 170 : 240 + totalCells * 30;
        if (frameNow - exit.startedAt < duration) {
          activeExitIds.push(exit.arrow.id);
        }
      }

      if (activeExitIds.length < exitingArrows.length) {
        onPruneExits(activeExitIds);
      }

      if (activeExitIds.length > 0 || blockedFeedback !== null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    canvasSize,
    resolvedTheme,
    viewW,
    viewH,
    clampedPanX,
    clampedPanY,
    puzzle.width,
    puzzle.height,
    puzzle.obstacles,
    remainingArrows,
    clearedSet,
    crackedSet,
    boundsById,
    exitingArrows,
    blockedFeedback,
    hintArrowId,
    focusedArrowId,
    hasActiveAnimations,
    onPruneExits,
  ]);

  // Convert client click/tap to hit arrow ID via O(1) grid lookup + small neighbor radius.
  const hitTestArrow = useCallback(
    (clientX: number, clientY: number): Arrow | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const viewOriginX = -PADDING_UNITS + clampedPanX;
      const viewOriginY = -PADDING_UNITS + clampedPanY;
      const worldX = viewOriginX + ((clientX - rect.left) / rect.width) * viewW;
      const worldY = viewOriginY + ((clientY - rect.top) / rect.height) * viewH;

      const gx = worldX / CELL_SIZE;
      const gy = worldY / CELL_SIZE;
      const cx = Math.floor(gx);
      const cy = Math.floor(gy);

      if (cx >= 0 && cx < puzzle.width && cy >= 0 && cy < puzzle.height) {
        const directIdx = ownerGrid[cy * puzzle.width + cx] ?? -1;
        const directArrow = directIdx >= 0 ? remainingArrows[directIdx] : undefined;
        if (directArrow) {
          return directArrow;
        }
      }

      // Soft snap to closest occupied cell within 0.65 cells for forgiving touch taps.
      let bestArrow: Arrow | null = null;
      let bestDistSq = 0.65 * 0.65;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || nx >= puzzle.width || ny < 0 || ny >= puzzle.height) {
            continue;
          }
          const idx = ownerGrid[ny * puzzle.width + nx] ?? -1;
          if (idx < 0) continue;
          const distSq = (gx - (nx + 0.5)) ** 2 + (gy - (ny + 0.5)) ** 2;
          if (distSq < bestDistSq) {
            bestDistSq = distSq;
            bestArrow = remainingArrows[idx] ?? null;
          }
        }
      }
      return bestArrow;
    },
    [
      clampedPanX,
      clampedPanY,
      viewW,
      viewH,
      puzzle.width,
      puzzle.height,
      ownerGrid,
      remainingArrows,
    ],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1 || e.button !== 0) return;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: clampedPanX,
      startPanY: clampedPanY,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dxPx = e.clientX - drag.startClientX;
    const dyPx = e.clientY - drag.startClientY;

    if (!drag.moved && Math.hypot(dxPx, dyPx) >= 6) {
      drag.moved = true;
      setIsDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }

    if (drag.moved && frameRef.current) {
      const rect = frameRef.current.getBoundingClientRect();
      const scaleX = viewW / Math.max(1, rect.width);
      const scaleY = viewH / Math.max(1, rect.height);
      setPan({
        x: clamp(drag.startPanX - dxPx * scaleX, 0, maxPanX),
        y: clamp(drag.startPanY - dyPx * scaleY, 0, maxPanY),
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (drag.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 40);
    }
    dragStateRef.current = null;
    setIsDragging(false);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (suppressClickRef.current || !interactive) {
      suppressClickRef.current = false;
      return;
    }
    const hit = hitTestArrow(e.clientX, e.clientY);
    if (hit) {
      onFocusArrow(hit.id);
      onActivateArrow(hit.id);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (maxZoom <= 1) return;
    // Allow smooth wheel zooming around cursor inside board.
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const ry = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
    applyZoom(zoom * factor, rx, ry);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (!interactive) return;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      onNavigateDirection('up');
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      onNavigateDirection('right');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onNavigateDirection('down');
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onNavigateDirection('left');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (focusedArrowId) {
        onActivateArrow(focusedArrowId);
      } else {
        onNavigateDirection('right');
      }
    } else if (e.key === ' ') {
      e.preventDefault();
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    if (e.key === ' ') {
      e.preventDefault();
      if (focusedArrowId) {
        onActivateArrow(focusedArrowId);
      } else {
        onNavigateDirection('right');
      }
    }
  };

  const focusedArrow = focusedArrowId
    ? remainingArrows.find((a) => a.id === focusedArrowId)
    : undefined;
  const focusedLabel = focusedArrow
    ? `Focused ${focusedArrow.color} arrow pointing ${DIRECTION_LABELS[focusedArrow.direction]}, length ${focusedArrow.cells.length}. Press Enter or Space to move.`
    : `${puzzle.title}, ${puzzle.width} by ${puzzle.height} grid with ${remainingArrows.length} arrows remaining. Use arrow keys to select an arrow and Enter or Space to launch.`;

  const zoomStep = zoom >= 4 ? 1.5 : 0.5;

  return (
    <section
      className="board-stage"
      aria-label="Puzzle board"
      data-hinted-arrow={hintArrowId ?? ''}
      data-focused-arrow={focusedArrowId ?? ''}
    >
      <div
        ref={frameRef}
        className={`board-frame ${zoom > 1 ? 'board-frame--pannable' : ''} ${isDragging ? 'board-frame--dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      >
        <canvas
          ref={canvasRef}
          className="board-canvas"
          tabIndex={0}
          role="application"
          aria-label={focusedLabel}
          onClick={handleCanvasClick}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
        />
      </div>

      <div className="board-toolbar">
        <span className="board-metrics-caption">
          {puzzle.arrows.length} arrows · depth {puzzle.metrics.maxChainDepth}
          {puzzle.obstacles.length > 0 ? ` · ${puzzle.obstacles.length} pillars` : ''}
          {zoom > 1 ? ' · drag to pan' : ''}
        </span>

        <div className="zoom-controls" aria-label="Board zoom controls">
          <button
            type="button"
            className="zoom-btn"
            onClick={() => {
              onZoomTap?.();
              applyZoom(zoom - zoomStep);
            }}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
          >
            <ZoomOutIcon />
          </button>
          <span className="zoom-readout" aria-live="off">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            className="zoom-btn"
            onClick={() => {
              onZoomTap?.();
              applyZoom(zoom + zoomStep);
            }}
            disabled={zoom >= maxZoom}
            aria-label="Zoom in"
          >
            <ZoomInIcon />
          </button>
          {zoom > 1 ? (
            <button
              type="button"
              className="zoom-btn"
              onClick={() => {
                onZoomTap?.();
                applyZoom(1);
              }}
            >
              Fit
            </button>
          ) : null}
        </div>
      </div>

      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </section>
  );
}
