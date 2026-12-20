import { useEffect, useState } from 'react';
import {
  BookOpen,
  Compass,
  GraduationCap,
  Moon,
  Settings2,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AppMode, EngineSettings, GameMetadata, ThemeMode } from './types';
import { getSampleGames } from './lib/sampleGames';
import { soundEngine } from './lib/sounds';
import { liveEngine } from './lib/stockfishEngine';
import {
  STORAGE_KEYS,
  readSavedMode,
  readSavedSettings,
  readSavedTheme,
  safeWriteJson,
  writeSavedMode,
  writeSavedTheme,
} from './lib/storage';
import { ReviewView } from './components/ReviewView';
import { BeginnerView } from './components/BeginnerView';
import { OpeningsView } from './components/OpeningsView';
import { ExploreView } from './components/ExploreView';
import { GameImportModal } from './components/GameImportModal';
import { EngineSettingsModal } from './components/EngineSettingsModal';
import { ErrorBoundary } from './components/ErrorBoundary';

const DEFAULT_SETTINGS: EngineSettings = {
  reviewDepth: 12,
  liveDepth: 16,
  multiPv: 3,
  hashMb: 32,
  showCoords: true,
  showArrows: true,
  showThreat: true,
  animatePieces: true,
  soundEnabled: true,
};

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(readSavedTheme);
  const [settings, setSettings] = useState<EngineSettings>(() => readSavedSettings(DEFAULT_SETTINGS));
  const [mode, setMode] = useState<AppMode>(readSavedMode);
  const [engineName, setEngineName] = useState('Stockfish 19');
  const [engineBusy, setEngineBusy] = useState(false);

  const [selectedGame, setSelectedGame] = useState<GameMetadata>(() => getSampleGames()[0]);
  const [preferredOrientation, setPreferredOrientation] = useState<'w' | 'b'>('w');
  const [autoReviewSignal, setAutoReviewSignal] = useState(0);
  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [targetOpeningId, setTargetOpeningId] = useState<string | null>(null);

  // Sync theme attribute & localStorage immediately
  useEffect(() => {
    writeSavedTheme(theme);
  }, [theme]);

  // Persist last active tab so reopening the site resumes where the user left off
  useEffect(() => {
    writeSavedMode(mode);
  }, [mode]);

  // Sync sound engine & persisted settings
  useEffect(() => {
    soundEngine.setEnabled(settings.soundEnabled);
    safeWriteJson(STORAGE_KEYS.settings, settings);
  }, [settings]);

  // Keep theme & settings synced live across browser tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.theme && (e.newValue === 'dark' || e.newValue === 'light')) {
        setTheme(e.newValue);
      } else if (e.key === STORAGE_KEYS.settings && e.newValue) {
        setSettings(readSavedSettings(DEFAULT_SETTINGS));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Warm up Stockfish 19 once on mount so the exact engine ID appears right away
  useEffect(() => {
    void liveEngine
      .init()
      .then((name) => setEngineName(name))
      .catch(() => {
        // Fallback label stays gracefully
      });
  }, []);

  const handleSelectGame = (meta: GameMetadata, autoStart: boolean, perspective: 'w' | 'b' = 'w') => {
    setSelectedGame(meta);
    setPreferredOrientation(perspective);
    setMode('review');
    if (autoStart) {
      setAutoReviewSignal((n) => n + 1);
    }
  };

  const handleOpenOpeningLesson = (lessonId: string) => {
    setTargetOpeningId(lessonId);
    setMode('openings');
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const toggleSound = () => {
    setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-inner">
          <div className="brand-group">
            <div className="brand-mark" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 64 64" fill="none">
                <path
                  d="M19 50h26v-6c0-1.9-1.5-3.4-3.4-3.4H39c-.2-5.4 4.2-10.2 4.8-15.6.6-6.3-3.5-11.2-10-12.1l-2.1-3.5c-.5-.7-1.5-.6-1.7.2l-1.4 4.6c-4.7 1.4-7.6 5-9.8 9.4l-2.4 2.5c-.9.9-.7 2.4.4 3l3.4 2.2c1.2.8 2.9.6 3.8-.6l1.8-2.2c2-1 4-1.4 5.7-.9-2.6 3.7-5.8 7-6.3 13h-2.8C20.5 40.6 19 42.1 19 44v6z"
                  fill="#f7fcf7"
                  stroke="#0d2918"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <circle cx="26.8" cy="22.8" r="2.1" fill="#0d2918" />
              </svg>
            </div>
            <div>
              <div className="brand-title">VerdantChess</div>
              <div className="brand-sub">
                <span className={`engine-dot ${engineBusy ? 'busy' : ''}`} />
                <span className="mono">{engineName}</span>
                <span>· Neo</span>
              </div>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Main navigation">
            <button
              type="button"
              className={`nav-tab ${mode === 'review' ? 'active' : ''}`}
              onClick={() => setMode('review')}
            >
              <Sparkles size={15} />
              Game Review
            </button>
            <button
              type="button"
              className={`nav-tab ${mode === 'beginner' ? 'active' : ''}`}
              onClick={() => setMode('beginner')}
            >
              <GraduationCap size={15} />
              Beginner
            </button>
            <button
              type="button"
              className={`nav-tab ${mode === 'openings' ? 'active' : ''}`}
              onClick={() => setMode('openings')}
            >
              <BookOpen size={15} />
              Openings Lab
            </button>
            <button
              type="button"
              className={`nav-tab ${mode === 'explore' ? 'active' : ''}`}
              onClick={() => setMode('explore')}
            >
              <Compass size={15} />
              Free Explore
            </button>
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={toggleSound}
              title={settings.soundEnabled ? 'Mute sounds' : 'Enable sounds'}
              aria-label={settings.soundEnabled ? 'Mute sounds' : 'Enable sounds'}
            >
              {settings.soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSettingsOpen(true)}
              title="Engine & board settings"
              aria-label="Engine and board settings"
            >
              <Settings2 size={18} />
            </button>
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="app-main">
        <ErrorBoundary resetKey={mode}>
          {mode === 'review' && (
            <ReviewView
              meta={selectedGame}
              initialOrientation={preferredOrientation}
              autoReviewSignal={autoReviewSignal}
              settings={settings}
              engineName={engineName}
              onEngineName={setEngineName}
              onOpenImport={() => setImportOpen(true)}
              onSelectGame={handleSelectGame}
              onOpenOpeningLesson={handleOpenOpeningLesson}
              onBusyChange={setEngineBusy}
            />
          )}

          {mode === 'beginner' && (
            <BeginnerView
              settings={settings}
              onBusyChange={setEngineBusy}
              onOpenOpenings={() => setMode('openings')}
            />
          )}

          {mode === 'openings' && (
            <OpeningsView
              settings={settings}
              initialLessonId={targetOpeningId}
              onBusyChange={setEngineBusy}
            />
          )}

          {mode === 'explore' && (
            <ExploreView
              settings={settings}
              engineName={engineName}
              onEngineName={setEngineName}
              onBusyChange={setEngineBusy}
            />
          )}
        </ErrorBoundary>
      </main>

      <footer className="app-footer">
        <div>
          Powered locally by <strong>{engineName}</strong> (WASM NNUE via{' '}
          <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noreferrer">
            stockfish.js
          </a>
          ) · Right-click to draw arrows, drag or click pieces to move.
        </div>
        <div>
          Neo-inspired pieces: <strong>Kaneo</strong> by{' '}
          <a href="https://github.com/Kadagaden/chess-pieces" target="_blank" rel="noreferrer">
            Kadagaden
          </a>{' '}
          (CC-BY-4.0) · Game import via Chess.com Public API
        </div>
      </footer>

      <GameImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onSelectGame={handleSelectGame}
      />

      <EngineSettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        engineName={engineName}
        settings={settings}
        onChange={setSettings}
      />

      {/* Sticky Thumb-Friendly Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={`mobile-nav-item ${mode === 'review' ? 'active' : ''}`}
          onClick={() => setMode('review')}
        >
          <Sparkles size={19} />
          <span>Review</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${mode === 'beginner' ? 'active' : ''}`}
          onClick={() => setMode('beginner')}
        >
          <GraduationCap size={19} />
          <span>Beginner</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${mode === 'openings' ? 'active' : ''}`}
          onClick={() => setMode('openings')}
        >
          <BookOpen size={19} />
          <span>Openings</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${mode === 'explore' ? 'active' : ''}`}
          onClick={() => setMode('explore')}
        >
          <Compass size={19} />
          <span>Explore</span>
        </button>
      </nav>
    </div>
  );
}

export default App;
