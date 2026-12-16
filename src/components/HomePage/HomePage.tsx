import {
  DIFFICULTIES,
  DIFFICULTY_META,
  getLevelSpec,
} from '../../engine/progression';
import type { PersistedAppState } from '../../types/game';
import { formatLongDuration } from '../../utils/format';
import { HelpIcon, LogoMark, PlayIcon, SettingsIcon } from '../Icons';
import './HomePage.css';

interface HomePageProps {
  readonly appState: PersistedAppState;
  readonly onPlay: () => void;
  readonly onOpenHelp: () => void;
  readonly onOpenSettings: () => void;
}

export function HomePage({
  appState,
  onPlay,
  onOpenHelp,
  onOpenSettings,
}: HomePageProps) {
  const { currentLevel, analytics, activeSession } = appState;
  const spec = getLevelSpec(currentLevel);
  const diffMeta = DIFFICULTY_META[spec.difficulty];

  const hasMidGameSave =
    activeSession !== null &&
    activeSession.levelNumber === currentLevel &&
    activeSession.status === 'playing' &&
    activeSession.clearedIds.length > 0;

  const totalMoves = analytics.totalArrowsReleased + analytics.totalMistakes;
  const accuracyPct =
    totalMoves > 0
      ? Math.round((analytics.totalArrowsReleased / totalMoves) * 100)
      : 100;

  return (
    <div className="home-shell">
      <header className="home-header">
        <div className="home-brand">
          <LogoMark className="home-logo" />
          <h1 className="home-brand-title">Arrow Knot</h1>
        </div>

        <nav className="header-actions" aria-label="Home menu">
          <button
            type="button"
            className="btn header-btn"
            onClick={onOpenHelp}
            aria-label="How to play"
          >
            <HelpIcon />
            <span>Rules</span>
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

      <main className="home-main">
        {/* Primary Focus: Play / Continue Card */}
        <section className="hero-card" aria-label="Current level">
          <div>
            <span className="hero-eyebrow">
              {hasMidGameSave
                ? 'In Progress'
                : currentLevel > 1
                  ? 'Continue Journey'
                  : 'Ready to Untangle'}
            </span>
            <h2 className="hero-title">Level {currentLevel}</h2>
            <p className="hero-subtitle">
              {diffMeta.label} · {spec.width}×{spec.height} grid
              {hasMidGameSave
                ? ` · ${activeSession.clearedIds.length} arrows released`
                : ''}
            </p>
          </div>

          <button
            type="button"
            className="btn btn-primary hero-play-btn"
            onClick={onPlay}
          >
            <PlayIcon />
            <span>
              {hasMidGameSave
                ? 'Continue Play'
                : currentLevel > 1
                  ? `Continue · Level ${currentLevel}`
                  : 'Play Level 1'}
            </span>
          </button>
        </section>

        {/* Analytics & Progress Details */}
        <section className="stats-card" aria-label="Player statistics">
          <h2 className="stats-heading">Statistics & Analytics</h2>

          <div className="stats-primary-grid">
            <div className="stat-box">
              <span className="stat-value">
                {analytics.totalLevelsCompleted.toLocaleString()}
              </span>
              <span className="stat-label">Nodes Completed</span>
              <span className="stat-sub">Current Lv. {currentLevel}</span>
            </div>

            <div className="stat-box">
              <span className="stat-value">
                {analytics.totalArrowsReleased.toLocaleString()}
              </span>
              <span className="stat-label">Arrows Released</span>
              <span className="stat-sub">{accuracyPct}% clean taps</span>
            </div>

            <div className="stat-box">
              <span className="stat-value">
                {analytics.cleanSolves.toLocaleString()}
              </span>
              <span className="stat-label">Perfect Solves</span>
              <span className="stat-sub">3-star clears</span>
            </div>

            <div className="stat-box">
              <span className="stat-value">
                {analytics.currentWinStreak}
              </span>
              <span className="stat-label">Win Streak</span>
              <span className="stat-sub">Best {analytics.bestWinStreak}</span>
            </div>
          </div>

          <div className="stats-secondary-strip">
            <span>
              Time Played:{' '}
              <strong>{formatLongDuration(analytics.totalPlayTimeMs)}</strong>
            </span>
            <span>
              Largest Grid:{' '}
              <strong>
                {analytics.largestGridCleared > 0
                  ? `${analytics.largestGridCleared}×${analytics.largestGridCleared}`
                  : '—'}
              </strong>
            </span>
            <span>
              Mistakes: <strong>{analytics.totalMistakes.toLocaleString()}</strong>
            </span>
            <span>
              Hints: <strong>{analytics.totalHintsUsed.toLocaleString()}</strong>
            </span>
          </div>

          <div
            className="tier-summary-grid"
            aria-label="Completed levels by difficulty"
          >
            {DIFFICULTIES.map((diff) => (
              <div key={diff} className="tier-summary-cell">
                <span className="tier-summary-label">
                  {DIFFICULTY_META[diff].label}
                </span>
                <span className="tier-summary-count">
                  {analytics.completedByDifficulty[diff].toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
