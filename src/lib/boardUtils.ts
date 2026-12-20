import { Chess, type Square } from 'chess.js';
import type {
  ArrowColor,
  EvalScore,
  MoveClassification,
  PieceColor,
  PieceType,
  SquareShockwave,
} from '../types';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3.15,
  r: 5,
  q: 9,
  k: 0,
};

export const PIECE_NAMES: Record<PieceType, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

export const PIECE_SPRITE_PATH = (color: PieceColor, type: PieceType): string => {
  return `/pieces/neo/${color}${type.toUpperCase()}.svg`;
};

export function squareToCoords(square: string, flipped: boolean): { col: number; row: number } {
  const fileIdx = square.charCodeAt(0) - 97; // a=0..h=7
  const rankIdx = parseInt(square[1], 10) - 1; // 1=0..8=7
  if (flipped) {
    return { col: 7 - fileIdx, row: rankIdx };
  }
  return { col: fileIdx, row: 7 - rankIdx };
}

export function coordsToSquare(col: number, row: number, flipped: boolean): string | null {
  if (col < 0 || col > 7 || row < 0 || row > 7) return null;
  const fileIdx = flipped ? 7 - col : col;
  const rankIdx = flipped ? row : 7 - row;
  return `${FILES[fileIdx]}${rankIdx + 1}`;
}

export function formatEval(score: EvalScore): string {
  if (score.mate !== null) {
    const sign = score.mate > 0 ? '+' : '-';
    return `${sign}M${Math.abs(score.mate)}`;
  }
  const cp = score.cp ?? 0;
  if (Math.abs(cp) < 10) return '0.0';
  const pawns = cp / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

/**
 * Expected points [0..1] from White's perspective using Chess.com / Lichess
 * calibrated logistic curve over Stockfish centipawns.
 */
export function evalToExpectedWhite(score: EvalScore): number {
  if (score.mate !== null) {
    if (score.mate > 0) {
      // Closer mate is worth slightly more (0.99..1.0)
      return Math.min(1, 0.995 + 0.005 / Math.max(1, score.mate));
    }
    return Math.max(0, 0.005 - 0.005 / Math.max(1, Math.abs(score.mate)));
  }
  const cp = Math.max(-1600, Math.min(1600, score.cp ?? 0));
  return 1 / (1 + Math.exp(-0.00368208 * cp));
}

export function evalToExpectedFor(score: EvalScore, color: PieceColor): number {
  const whiteE = evalToExpectedWhite(score);
  return color === 'w' ? whiteE : 1 - whiteE;
}

export function evalToBarPercent(score: EvalScore): number {
  if (score.mate !== null) {
    return score.mate > 0 ? 100 : 0;
  }
  const whiteE = evalToExpectedWhite(score);
  return Math.max(4, Math.min(96, whiteE * 100));
}

export function evalToCpEquivalent(score: EvalScore): number {
  if (score.mate !== null) {
    const sign = score.mate > 0 ? 1 : -1;
    return sign * (12000 - Math.min(100, Math.abs(score.mate)) * 50);
  }
  return score.cp ?? 0;
}

export function uciToParts(uci: string): { from: string; to: string; promotion?: string } | null {
  if (!uci || uci.length < 4) return null;
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length >= 5 ? uci[4] : undefined;
  return { from, to, promotion };
}

export function pvUciToSan(fen: string, pvUci: string[], maxPlies = 8): string[] {
  const chess = new Chess(fen);
  const result: string[] = [];
  for (let i = 0; i < Math.min(pvUci.length, maxPlies); i++) {
    const parts = uciToParts(pvUci[i]);
    if (!parts) break;
    try {
      const m = chess.move({
        from: parts.from,
        to: parts.to,
        promotion: parts.promotion as PieceType | undefined,
      });
      if (!m) break;
      result.push(m.san);
    } catch {
      break;
    }
  }
  return result;
}

export function getMaterialTotals(fen: string): { w: number; b: number; diff: number; piecesCount: number } {
  const chess = new Chess(fen);
  const board = chess.board();
  let w = 0;
  let b = 0;
  let piecesCount = 0;
  for (const row of board) {
    for (const cell of row) {
      if (!cell) continue;
      if (cell.type !== 'k') piecesCount++;
      const val = PIECE_VALUES[cell.type];
      if (cell.color === 'w') w += val;
      else b += val;
    }
  }
  return { w, b, diff: Number((w - b).toFixed(2)), piecesCount };
}

export function getNonPawnPieceCount(fen: string): number {
  const chess = new Chess(fen);
  let count = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.type !== 'k' && cell.type !== 'p') count++;
    }
  }
  return count;
}

export interface CapturedBreakdown {
  whiteCaptured: PieceType[]; // pieces white has taken (black pieces)
  blackCaptured: PieceType[]; // pieces black has taken (white pieces)
  whiteAdvantage: number; // rounded integer diff
}

export function getCapturedPieces(fen: string): CapturedBreakdown {
  const start: Record<PieceType, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const currentW: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const currentB: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const chess = new Chess(fen);
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      if (cell.color === 'w') currentW[cell.type]++;
      else currentB[cell.type]++;
    }
  }
  const order: PieceType[] = ['q', 'r', 'b', 'n', 'p'];
  const whiteCaptured: PieceType[] = [];
  const blackCaptured: PieceType[] = [];
  for (const t of order) {
    const missingB = Math.max(0, start[t] - currentB[t]);
    for (let i = 0; i < missingB; i++) whiteCaptured.push(t);
    const missingW = Math.max(0, start[t] - currentW[t]);
    for (let i = 0; i < missingW; i++) blackCaptured.push(t);
  }
  const intVal: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const matW = order.reduce((s, t) => s + currentW[t] * intVal[t], 0);
  const matB = order.reduce((s, t) => s + currentB[t] * intVal[t], 0);
  return { whiteCaptured, blackCaptured, whiteAdvantage: matW - matB };
}

export function findHangingPieces(fen: string, color: PieceColor): Array<{ square: Square; type: PieceType; value: number }> {
  const chess = new Chess(fen);
  const opponent: PieceColor = color === 'w' ? 'b' : 'w';
  const hanging: Array<{ square: Square; type: PieceType; value: number }> = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== color || cell.type === 'k') continue;
      const attacked = chess.isAttacked(cell.square, opponent);
      if (!attacked) continue;
      const defended = chess.isAttacked(cell.square, color);
      const val = PIECE_VALUES[cell.type];
      if (!defended && val >= 3) {
        hanging.push({ square: cell.square, type: cell.type, value: val });
      }
    }
  }
  return hanging.sort((a, b) => b.value - a.value);
}

export function getKingSquare(fen: string, color: PieceColor): string | null {
  const chess = new Chess(fen);
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.color === color && cell.type === 'k') {
        return cell.square;
      }
    }
  }
  return null;
}

export const CLASSIFICATION_META: Record<
  MoveClassification,
  {
    label: string;
    short: string;
    color: string;
    bg: string;
    ring: string;
    description: string;
  }
> = {
  brilliant: {
    label: 'Brilliant',
    short: '!!',
    color: '#1baca6',
    bg: 'rgba(27, 172, 166, 0.16)',
    ring: '#1baca6',
    description: 'A daring, sound piece sacrifice that maintains or wins the advantage.',
  },
  great: {
    label: 'Great',
    short: '!',
    color: '#4e89c4',
    bg: 'rgba(78, 137, 196, 0.16)',
    ring: '#4e89c4',
    description: 'A critical find — the only strong move that swings or saves the game.',
  },
  best: {
    label: 'Best',
    short: '★',
    color: '#5fa440',
    bg: 'rgba(95, 164, 64, 0.16)',
    ring: '#5fa440',
    description: 'The engine’s top choice in this position.',
  },
  excellent: {
    label: 'Excellent',
    short: '✓',
    color: '#6fb04f',
    bg: 'rgba(111, 176, 79, 0.14)',
    ring: '#6fb04f',
    description: 'Nearly identical to the engine’s best move.',
  },
  good: {
    label: 'Good',
    short: '•',
    color: '#8ba36e',
    bg: 'rgba(139, 163, 110, 0.15)',
    ring: '#8ba36e',
    description: 'A solid, playable move with only a tiny slip.',
  },
  book: {
    label: 'Book',
    short: 'B',
    color: '#a98153',
    bg: 'rgba(169, 129, 83, 0.17)',
    ring: '#a98153',
    description: 'A known opening theory move.',
  },
  forced: {
    label: 'Forced',
    short: '→',
    color: '#7c8b80',
    bg: 'rgba(124, 139, 128, 0.16)',
    ring: '#7c8b80',
    description: 'The only legal move available.',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    short: '?!',
    color: '#d9a426',
    bg: 'rgba(217, 164, 38, 0.16)',
    ring: '#d9a426',
    description: 'A small slip that gives your opponent extra counterplay.',
  },
  mistake: {
    label: 'Mistake',
    short: '?',
    color: '#e67e22',
    bg: 'rgba(230, 126, 34, 0.16)',
    ring: '#e67e22',
    description: 'A serious error that significantly harms your position.',
  },
  miss: {
    label: 'Miss',
    short: '×',
    color: '#e05d4e',
    bg: 'rgba(224, 93, 78, 0.16)',
    ring: '#e05d4e',
    description: 'A golden tactical opportunity or winning tactic slipped away.',
  },
  blunder: {
    label: 'Blunder',
    short: '??',
    color: '#d9382e',
    bg: 'rgba(217, 56, 46, 0.17)',
    ring: '#d9382e',
    description: 'A major game-changing oversight.',
  },
};

export const ARROW_HEX: Record<ArrowColor, string> = {
  green: 'rgba(84, 168, 72, 0.88)',
  blue: 'rgba(72, 146, 214, 0.88)',
  amber: 'rgba(232, 168, 42, 0.9)',
  red: 'rgba(224, 68, 56, 0.88)',
  cyan: 'rgba(27, 172, 166, 0.9)',
};

export function classificationToShockwave(c?: MoveClassification): SquareShockwave['kind'] {
  switch (c) {
    case 'brilliant':
      return 'brilliant';
    case 'great':
      return 'great';
    case 'best':
      return 'best';
    case 'book':
      return 'book';
    case 'blunder':
    case 'miss':
    case 'mistake':
      return 'warning';
    default:
      return 'normal';
  }
}

export function formatClock(seconds?: number): string | null {
  if (seconds === undefined || !Number.isFinite(seconds)) return null;
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
