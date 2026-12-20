import type { AppMode, EngineSettings, PieceColor, ThemeMode } from '../types';

export const STORAGE_KEYS = {
  theme: 'verdant-chess-theme',
  settings: 'verdant-chess-settings',
  activeMode: 'verdant-chess-mode',
  username: 'verdant-chess-username',
  beginnerCompleted: 'verdant-chess-beginner-progress',
  beginnerState: 'verdant-chess-beginner-state',
  openingsMastered: 'verdant-chess-mastered-openings',
  openingsState: 'verdant-chess-openings-state',
} as const;

export interface SavedBeginnerState {
  lastLessonId: string;
  /** Partial step progress inside incomplete lessons (foundSquares for board, targetIdx for move-sequence). */
  foundSquaresByLesson: Record<string, string[]>;
  targetIdxByLesson: Record<string, number>;
  /** Saved quiz answer indices so answered quizzes stay remembered. */
  quizAnswersByLesson: Record<string, number>;
  /** Persisted Sprout Bot settings & active game so closing the tab never wipes a match. */
  botLevel: 300 | 500 | 700;
  blunderGuard: boolean;
  botFen?: string;
  botHistory?: string[];
  botLastMove?: { from: string; to: string } | null;
  updatedAt: number;
}

export interface SavedOpeningsState {
  colorFilter: 'all' | PieceColor;
  lastLessonId: string;
  lastVariationIdx: number;
  mode: 'guided' | 'test';
  /** Best / furthest step index reached per variation ID (so progress bars persist even mid-line). */
  bestStepByVariation: Record<string, number>;
  /** Total practice completions count per variation ID. */
  completionsByVariation: Record<string, number>;
  updatedAt: number;
}

export function safeReadJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function safeWriteJson<T>(key: string, value: T): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function readSavedTheme(): ThemeMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'light';
    const raw = window.localStorage.getItem(STORAGE_KEYS.theme);
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function writeSavedTheme(theme: ThemeMode): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEYS.theme, theme);
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function readSavedMode(): AppMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'review';
    const raw = window.localStorage.getItem(STORAGE_KEYS.activeMode);
    if (raw === 'review' || raw === 'beginner' || raw === 'openings' || raw === 'explore') {
      return raw;
    }
    return 'review';
  } catch {
    return 'review';
  }
}

export function writeSavedMode(mode: AppMode): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEYS.activeMode, mode);
  } catch {
    // ignore
  }
}

export function readSavedSettings(defaults: EngineSettings): EngineSettings {
  const saved = safeReadJson<Partial<EngineSettings>>(STORAGE_KEYS.settings, {});
  return { ...defaults, ...saved };
}

export function readBeginnerCompleted(): string[] {
  const parsed = safeReadJson<unknown>(STORAGE_KEYS.beginnerCompleted, []);
  return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
}

export function writeBeginnerCompleted(ids: string[]): void {
  safeWriteJson(STORAGE_KEYS.beginnerCompleted, Array.from(new Set(ids)));
}

export function readBeginnerState(): SavedBeginnerState {
  const saved = safeReadJson<Partial<SavedBeginnerState>>(STORAGE_KEYS.beginnerState, {});
  return {
    lastLessonId: typeof saved.lastLessonId === 'string' ? saved.lastLessonId : '',
    foundSquaresByLesson: saved.foundSquaresByLesson ?? {},
    targetIdxByLesson: saved.targetIdxByLesson ?? {},
    quizAnswersByLesson: saved.quizAnswersByLesson ?? {},
    botLevel: saved.botLevel === 300 || saved.botLevel === 700 ? saved.botLevel : 500,
    blunderGuard: typeof saved.blunderGuard === 'boolean' ? saved.blunderGuard : true,
    botFen: typeof saved.botFen === 'string' ? saved.botFen : undefined,
    botHistory: Array.isArray(saved.botHistory) ? saved.botHistory : undefined,
    botLastMove: saved.botLastMove ?? null,
    updatedAt: typeof saved.updatedAt === 'number' ? saved.updatedAt : 0,
  };
}

export function writeBeginnerState(state: SavedBeginnerState): void {
  safeWriteJson(STORAGE_KEYS.beginnerState, { ...state, updatedAt: Date.now() });
}

export function clearBeginnerProgress(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.beginnerCompleted);
    window.localStorage.removeItem(STORAGE_KEYS.beginnerState);
  } catch {
    // ignore
  }
}

export function readOpeningsMastered(): string[] {
  const parsed = safeReadJson<unknown>(STORAGE_KEYS.openingsMastered, []);
  return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
}

export function writeOpeningsMastered(ids: string[]): void {
  safeWriteJson(STORAGE_KEYS.openingsMastered, Array.from(new Set(ids)));
}

export function readOpeningsState(): SavedOpeningsState {
  const saved = safeReadJson<Partial<SavedOpeningsState>>(STORAGE_KEYS.openingsState, {});
  return {
    colorFilter: saved.colorFilter === 'w' || saved.colorFilter === 'b' ? saved.colorFilter : 'all',
    lastLessonId: typeof saved.lastLessonId === 'string' ? saved.lastLessonId : '',
    lastVariationIdx: typeof saved.lastVariationIdx === 'number' && saved.lastVariationIdx >= 0 ? saved.lastVariationIdx : 0,
    mode: saved.mode === 'test' ? 'test' : 'guided',
    bestStepByVariation: saved.bestStepByVariation ?? {},
    completionsByVariation: saved.completionsByVariation ?? {},
    updatedAt: typeof saved.updatedAt === 'number' ? saved.updatedAt : 0,
  };
}

export function writeOpeningsState(state: SavedOpeningsState): void {
  safeWriteJson(STORAGE_KEYS.openingsState, { ...state, updatedAt: Date.now() });
}

export function clearOpeningsProgress(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.openingsMastered);
    window.localStorage.removeItem(STORAGE_KEYS.openingsState);
  } catch {
    // ignore
  }
}
