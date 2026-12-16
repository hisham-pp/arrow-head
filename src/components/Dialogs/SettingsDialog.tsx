import { useId } from 'react';
import { useDialog } from '../../hooks/useDialog';
import type { GameMode, ThemePreference } from '../../types/game';
import { CloseIcon } from '../Icons';
import './Dialogs.css';

interface SettingsDialogProps {
  readonly isOpen: boolean;
  readonly mode: GameMode;
  readonly soundEnabled: boolean;
  readonly themePreference: ThemePreference;
  readonly systemTheme: 'light' | 'dark';
  readonly onChangeMode: (mode: GameMode) => void;
  readonly onToggleSound: (enabled: boolean) => void;
  readonly onChangeTheme: (pref: ThemePreference) => void;
  readonly onClose: () => void;
}

export function SettingsDialog({
  isOpen,
  mode,
  soundEnabled,
  themePreference,
  systemTheme,
  onChangeMode,
  onToggleSound,
  onChangeTheme,
  onClose,
}: SettingsDialogProps) {
  const titleId = useId();
  const soundId = useId();
  const dialogRef = useDialog({ isOpen, onClose });

  const themeOptions: {
    value: ThemePreference;
    label: string;
    desc: string;
  }[] = [
    {
      value: 'system',
      label: 'System',
      desc: `Currently ${systemTheme}`,
    },
    {
      value: 'light',
      label: 'Light',
      desc: 'Warm studio paper',
    },
    {
      value: 'dark',
      label: 'Dark',
      desc: 'Deep midnight slate',
    },
  ];

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, unknown>)}
    >
      <div className="dialog-header">
        <h1 id={titleId} className="dialog-title">
          Settings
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
          <fieldset className="option-group">
            <legend className="option-legend">Game Mode</legend>
            <div className="option-grid">
              <button
                type="button"
                className={`option-card ${mode === 'classic' ? 'option-card--active' : ''}`}
                aria-pressed={mode === 'classic'}
                onClick={() => onChangeMode('classic')}
              >
                <span className="option-card-title">Classic (3 Hearts)</span>
                <span className="option-card-desc">
                  Tapping a blocked arrow costs a heart.
                </span>
              </button>

              <button
                type="button"
                className={`option-card ${mode === 'zen' ? 'option-card--active' : ''}`}
                aria-pressed={mode === 'zen'}
                onClick={() => onChangeMode('zen')}
              >
                <span className="option-card-title">Zen (Unlimited)</span>
                <span className="option-card-desc">
                  Relaxed play with no heart limit.
                </span>
              </button>
            </div>
          </fieldset>
        </div>

        <div className="dialog-section">
          <fieldset className="option-group">
            <legend className="option-legend">Appearance</legend>
            <div className="option-grid">
              {themeOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`option-card ${themePreference === opt.value ? 'option-card--active' : ''}`}
                  aria-pressed={themePreference === opt.value}
                  onClick={() => onChangeTheme(opt.value)}
                >
                  <span className="option-card-title">{opt.label}</span>
                  <span className="option-card-desc">{opt.desc}</span>
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="dialog-section">
          <div className="toggle-row">
            <div>
              <label htmlFor={soundId} className="option-card-title">
                Sound Effects
              </label>
              <p className="option-card-desc">
                Soft synthesized chimes and collision feedback
              </p>
            </div>
            <input
              id={soundId}
              type="checkbox"
              className="toggle-switch"
              checked={soundEnabled}
              onChange={(e) => onToggleSound(e.target.checked)}
            />
          </div>
        </div>
      </div>
    </dialog>
  );
}
