import { HelpIcon, HomeIcon, LogoMark, SettingsIcon } from '../Icons';
import './Header.css';

interface HeaderProps {
  readonly puzzleTitle: string;
  readonly onGoHome: () => void;
  readonly onOpenHelp: () => void;
  readonly onOpenSettings: () => void;
}

export function Header({
  puzzleTitle,
  onGoHome,
  onOpenHelp,
  onOpenSettings,
}: HeaderProps) {
  return (
    <header className="app-header">
      <div className="header-brand">
        <button
          type="button"
          className="btn btn-icon header-btn"
          onClick={onGoHome}
          aria-label="Back to home"
        >
          <HomeIcon />
        </button>
        <LogoMark className="header-logo" />
        <div className="header-titles">
          <h1 className="header-title">Arrow Knot</h1>
          <span className="header-level-tag">{puzzleTitle}</span>
        </div>
      </div>

      <nav className="header-actions" aria-label="Game menus">
        <button
          type="button"
          className="btn btn-icon header-btn"
          onClick={onOpenHelp}
          aria-label="How to play"
        >
          <HelpIcon />
        </button>

        <button
          type="button"
          className="btn btn-icon header-btn"
          onClick={onOpenSettings}
          aria-label="Settings"
        >
          <SettingsIcon />
        </button>
      </nav>
    </header>
  );
}
