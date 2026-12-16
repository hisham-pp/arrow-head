import type { GameStatus } from '../../types/game';
import { HintIcon, PlayIcon, RestartIcon, UndoIcon } from '../Icons';
import './ControlDock.css';

interface ControlDockProps {
  readonly canUndo: boolean;
  readonly status: GameStatus;
  readonly hasNextLevel: boolean;
  readonly onUndo: () => void;
  readonly onHint: () => void;
  readonly onRestart: () => void;
  readonly onNextLevel: () => void;
}

export function ControlDock({
  canUndo,
  status,
  hasNextLevel,
  onUndo,
  onHint,
  onRestart,
  onNextLevel,
}: ControlDockProps) {
  const isPlaying = status === 'playing';

  return (
    <section className="control-dock" aria-label="Puzzle controls">
      <div className="control-dock-row">
        <button
          type="button"
          className="btn control-btn"
          onClick={onUndo}
          disabled={!isPlaying || !canUndo}
          aria-keyshortcuts="u"
        >
          <UndoIcon />
          <span>Undo</span>
        </button>

        <button
          type="button"
          className="btn control-btn"
          onClick={onHint}
          disabled={!isPlaying}
          aria-keyshortcuts="h"
        >
          <HintIcon />
          <span>Hint</span>
        </button>

        <button
          type="button"
          className="btn control-btn"
          onClick={onRestart}
          aria-keyshortcuts="r"
        >
          <RestartIcon />
          <span>Restart</span>
        </button>

        {status === 'won' && hasNextLevel ? (
          <button
            type="button"
            className="btn btn-primary control-btn"
            onClick={onNextLevel}
          >
            <PlayIcon />
            <span>Next Level</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
