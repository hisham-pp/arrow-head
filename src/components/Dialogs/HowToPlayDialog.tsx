import { useId } from 'react';
import { useDialog } from '../../hooks/useDialog';
import { CloseIcon } from '../Icons';
import './Dialogs.css';

interface HowToPlayDialogProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

export function HowToPlayDialog({ isOpen, onClose }: HowToPlayDialogProps) {
  const titleId = useId();
  const dialogRef = useDialog({ isOpen, onClose });

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, unknown>)}
    >
      <div className="dialog-header">
        <h1 id={titleId} className="dialog-title">
          How to Play
        </h1>
        <button
          type="button"
          className="dialog-close-btn"
          onClick={onClose}
          aria-label="Close"
          autoFocus
        >
          <CloseIcon />
        </button>
      </div>

      <div className="dialog-body">
        <div className="dialog-section">
          <div className="rules-diagram">
            <svg
              viewBox="0 0 360 130"
              role="img"
              aria-label="Diagram showing a cobalt arrow pointing up with a clear exit path, and a coral arrow pointing right blocked until the cobalt arrow leaves."
            >
              {[44, 114, 184, 254, 324].map((cx) =>
                [36, 94].map((cy) => (
                  <circle
                    key={`${cx}-${cy}`}
                    cx={cx}
                    cy={cy}
                    r={3.2}
                    fill="var(--bg-board-dot)"
                  />
                )),
              )}

              <line
                x1="254"
                y1="20"
                x2="254"
                y2="4"
                stroke="var(--arrow-cobalt)"
                strokeWidth="3"
                strokeDasharray="4 4"
                strokeLinecap="round"
              />
              <line
                x1="196"
                y1="36"
                x2="238"
                y2="36"
                stroke="var(--danger)"
                strokeWidth="2.5"
                strokeDasharray="4 4"
              />

              <path
                d="M 44 94 L 44 48 Q 44 36 56 36 L 172 36"
                fill="none"
                stroke="var(--arrow-coral)"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <polygon
                points="166,24 192,36 166,48 172,36"
                fill="var(--arrow-coral)"
              />

              <path
                d="M 254 94 L 254 46"
                fill="none"
                stroke="var(--arrow-cobalt)"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <polygon
                points="242,52 254,26 266,52 254,46"
                fill="var(--arrow-cobalt)"
              />

              <text
                x="280"
                y="40"
                fill="var(--text-primary)"
                fontSize="12"
                fontWeight="700"
              >
                1. Free!
              </text>
              <text
                x="280"
                y="56"
                fill="var(--text-secondary)"
                fontSize="11"
              >
                Exits up
              </text>
              <text
                x="68"
                y="98"
                fill="var(--text-secondary)"
                fontSize="11"
                fontWeight="600"
              >
                2. Blocked until cobalt leaves
              </text>
            </svg>
          </div>
        </div>

        <div className="dialog-section">
          <h2 className="dialog-section-title">Rules & Items</h2>
          <ol className="rules-list">
            <li>
              <strong>Direct head movement:</strong> Tap an arrow (or press{' '}
              <kbd>Enter</kbd> / <kbd>Space</kbd>) to launch it straight ahead in
              the direction its head points.
            </li>
            <li>
              <strong>Armored arrows:</strong> Arrows with a twin white collar
              require two taps — tap once to crack the shield, then again to
              launch.
            </li>
            <li>
              <strong>Key &amp; Padlock pairs:</strong> Padlocked arrows cannot
              move until their matching golden Key arrow has been released.
            </li>
            <li>
              <strong>Stone pillars:</strong> Fixed stone blocks reshape routes
              and create tight labyrinth canyons.
            </li>
            <li>
              <strong>Keyboard controls:</strong> Use <kbd>↑</kbd>{' '}
              <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd> to step between arrows,{' '}
              <kbd>Enter</kbd> or <kbd>Space</kbd> to move the focused arrow,{' '}
              <kbd>U</kbd> to undo, <kbd>H</kbd> for a hint, and <kbd>R</kbd> to
              restart.
            </li>
          </ol>
        </div>
      </div>
    </dialog>
  );
}
