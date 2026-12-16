import { useId } from 'react';
import { useDialog } from '../../hooks/useDialog';
import type { GameStatus } from '../../types/game';
import { formatDuration } from '../../utils/format';
import { computeStars } from '../../utils/storage';
import { CloseIcon, HomeIcon, PlayIcon, RestartIcon, StarIcon } from '../Icons';
import './Dialogs.css';

interface ResultDialogProps {
  readonly isOpen: boolean;
  readonly status: GameStatus;
  readonly puzzleTitle: string;
  readonly elapsedMs: number;
  readonly mistakes: number;
  readonly hintsUsed: number;
  readonly arrowCount: number;
  readonly hasNextLevel: boolean;
  readonly onNextLevel: () => void;
  readonly onReplay: () => void;
  readonly onGoHome: () => void;
  readonly onSwitchToZen: () => void;
  readonly onDismiss: () => void;
}

export function ResultDialog({
  isOpen,
  status,
  puzzleTitle,
  elapsedMs,
  mistakes,
  hintsUsed,
  arrowCount,
  hasNextLevel,
  onNextLevel,
  onReplay,
  onGoHome,
  onSwitchToZen,
  onDismiss,
}: ResultDialogProps) {
  const titleId = useId();
  const dialogRef = useDialog({ isOpen, onClose: onDismiss });

  const stars = computeStars(mistakes, hintsUsed);

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, unknown>)}
    >
      <div className="dialog-header">
        <h1 id={titleId} className="dialog-title">
          {status === 'won' ? 'Knot Untangled!' : 'Out of Hearts'}
        </h1>
        <button
          type="button"
          className="dialog-close-btn"
          onClick={onDismiss}
          aria-label="Close"
        >
          <CloseIcon />
        </button>
      </div>

      <div className="dialog-body result-body">
        {status === 'won' ? (
          <>
            <div
              className="result-stars"
              aria-label={`Earned ${stars} out of 3 stars`}
            >
              {[1, 2, 3].map((s) => (
                <StarIcon
                  key={s}
                  filled={stars >= s}
                  className={`result-star-lg ${stars >= s ? '' : 'level-star--empty'}`}
                />
              ))}
            </div>
            <p className="dialog-copy">
              Released all <strong>{arrowCount}</strong> arrows in{' '}
              <strong>{puzzleTitle}</strong>.
            </p>
            <div className="result-metrics">
              <div className="result-metric-box">
                <span className="result-metric-val">
                  {formatDuration(elapsedMs)}
                </span>
                <span className="result-metric-label">Time</span>
              </div>
              <div className="result-metric-box">
                <span className="result-metric-val">{mistakes}</span>
                <span className="result-metric-label">Mistakes</span>
              </div>
              <div className="result-metric-box">
                <span className="result-metric-val">{hintsUsed}</span>
                <span className="result-metric-label">Hints</span>
              </div>
            </div>

            <div className="result-actions">
              {hasNextLevel ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onNextLevel}
                  autoFocus
                >
                  <PlayIcon />
                  <span>Next Level</span>
                </button>
              ) : null}

              <button type="button" className="btn" onClick={onReplay}>
                <RestartIcon />
                <span>Replay</span>
              </button>

              <button type="button" className="btn" onClick={onGoHome}>
                <HomeIcon />
                <span>Home</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="dialog-copy">
              You ran out of hearts on <strong>{puzzleTitle}</strong>. Remember:
              each arrowhead travels strictly straight along the way it points.
            </p>
            <div className="result-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={onReplay}
                autoFocus
              >
                <RestartIcon />
                <span>Retry Level</span>
              </button>
              <button type="button" className="btn" onClick={onSwitchToZen}>
                <span>Continue in Zen Mode</span>
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
