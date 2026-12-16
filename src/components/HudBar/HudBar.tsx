import { MAX_CLASSIC_HEARTS } from '../../hooks/useGameSession';
import type { Difficulty, GameMode } from '../../types/game';
import { formatDuration } from '../../utils/format';
import { HeartIcon } from '../Icons';
import './HudBar.css';

interface HudBarProps {
  readonly remainingCount: number;
  readonly totalCount: number;
  readonly mistakes: number;
  readonly hearts: number;
  readonly mode: GameMode;
  readonly difficulty: Difficulty;
  readonly elapsedMs: number;
  readonly gridLabel: string;
}

export function HudBar({
  remainingCount,
  totalCount,
  mistakes,
  hearts,
  mode,
  difficulty,
  elapsedMs,
  gridLabel,
}: HudBarProps) {
  const clearedCount = totalCount - remainingCount;
  const pct = totalCount > 0 ? Math.round((clearedCount / totalCount) * 100) : 0;

  return (
    <section className="hud-strip" aria-label="Game status">
      <div className="hud-strip-row">
        <div className="hud-cell hud-cell--start">
          <span className="hud-difficulty">{difficulty}</span>
          <span className="hud-divider" aria-hidden="true">·</span>
          <span className="hud-grid-size">{gridLabel}</span>
        </div>

        <div
          className="hud-cell"
          aria-label={`${remainingCount} of ${totalCount} arrows remaining`}
        >
          <strong className="hud-mono">
            {remainingCount}/{totalCount}
          </strong>
          <span className="hud-muted">left</span>
        </div>

        {mode === 'classic' ? (
          <div
            className="hud-cell hud-hearts"
            aria-label={`${hearts} of ${MAX_CLASSIC_HEARTS} hearts remaining`}
          >
            {Array.from({ length: MAX_CLASSIC_HEARTS }, (_, i) => {
              const filled = i < hearts;
              return (
                <HeartIcon
                  key={i}
                  filled={filled}
                  className={
                    filled ? 'heart-icon heart-icon--full' : 'heart-icon heart-icon--empty'
                  }
                />
              );
            })}
          </div>
        ) : (
          <div
            className="hud-cell"
            aria-label={`Zen mode, ${mistakes} mistakes`}
          >
            <span className="hud-muted">Zen</span>
            <strong className="hud-mono">{mistakes}</strong>
            <span className="hud-muted">err</span>
          </div>
        )}

        <div
          className="hud-cell hud-cell--end"
          aria-label={`Elapsed time ${formatDuration(elapsedMs)}`}
        >
          <strong className="hud-mono">{formatDuration(elapsedMs)}</strong>
        </div>
      </div>

      <div
        className="hud-progress-track"
        role="progressbar"
        aria-label="Untangle progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        {pct > 0 ? (
          <div className="hud-progress-fill" style={{ width: `${pct}%` }} />
        ) : null}
      </div>
    </section>
  );
}
