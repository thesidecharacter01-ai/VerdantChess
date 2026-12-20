export type ThemeMode = 'light' | 'dark';

export type AppMode = 'review' | 'beginner' | 'openings' | 'explore';

export type PieceColor = 'w' | 'b';

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder'
  | 'forced';

export interface EvalScore {
  /** Centipawns from White's perspective. Null when mate is forced. */
  cp: number | null;
  /** Forced mate in N moves from White's perspective (positive = White mates, negative = Black mates). */
  mate: number | null;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  seldepth: number;
  score: EvalScore;
  /** Space-separated UCI moves */
  pv: string[];
  /** Best move in SAN when computed against current FEN */
  pvSan: string[];
  nps: number;
  nodes: number;
  timeMs: number;
}

export interface EngineSnapshot {
  fen: string;
  depth: number;
  bestMove: string | null;
  ponder: string | null;
  lines: EngineLine[];
  isSearching: boolean;
}

export interface EngineSettings {
  reviewDepth: number;
  liveDepth: number;
  multiPv: number;
  hashMb: number;
  showCoords: boolean;
  showArrows: boolean;
  showThreat: boolean;
  animatePieces: boolean;
  soundEnabled: boolean;
}

export interface AnalyzedMove {
  /** 1-based ply index in the game (0 is starting position). */
  ply: number;
  /** Fullmove number (1, 2, 3...) */
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: string;
  piece: PieceType;
  captured?: PieceType;
  isCheck: boolean;
  isCheckmate: boolean;
  isCastle: boolean;
  fenBefore: string;
  fenAfter: string;
  /** Eval right before this move (from White's perspective). */
  evalBefore: EvalScore;
  /** Eval right after this move (from White's perspective). */
  evalAfter: EvalScore;
  /** Expected points [0..1] for the moving player before moving (i.e. if they played best). */
  expectedBefore: number;
  /** Expected points [0..1] for the moving player after their actual move. */
  expectedAfter: number;
  /** Expected points [0..1] for the second-best move (when available). */
  expectedSecondBest: number | null;
  /** Expected points lost (0..1) relative to best move. */
  expectedLoss: number;
  /** Win% loss (0..100). */
  winPctLoss: number;
  /** Single-move accuracy score (0..100). */
  accuracy: number;
  /** Engine's top move UCI in fenBefore. */
  bestMoveUci: string | null;
  /** Engine's top move SAN in fenBefore. */
  bestMoveSan: string | null;
  /** Best continuation line in SAN starting from fenBefore. */
  bestLineSan: string[];
  /** Best continuation line in UCI starting from fenBefore. */
  bestLineUci: string[];
  /** Top continuation after the played move (shows refutation on mistakes!). */
  punishmentLineSan: string[];
  punishmentLineUci: string[];
  classification: MoveClassification;
  headline: string;
  explanation: string;
  openingName?: string;
  phase: 'opening' | 'middlegame' | 'endgame';
  clockSeconds?: number;
  tags: string[];
}

export interface PhaseAccuracy {
  opening: number | null;
  middlegame: number | null;
  endgame: number | null;
}

export interface ReviewCounts {
  brilliant: number;
  great: number;
  best: number;
  excellent: number;
  good: number;
  book: number;
  inaccuracy: number;
  mistake: number;
  miss: number;
  blunder: number;
  forced: number;
}

export interface ImprovementTip {
  id: string;
  title: string;
  detail: string;
  severity: 'high' | 'medium' | 'positive';
  category: 'opening' | 'tactics' | 'conversion' | 'safety' | 'endgame' | 'time';
  targetPly?: number;
  relatedOpeningId?: string;
}

export interface GameSummary {
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteEstimatedRating: number;
  blackEstimatedRating: number;
  whiteCounts: ReviewCounts;
  blackCounts: ReviewCounts;
  whitePhases: PhaseAccuracy;
  blackPhases: PhaseAccuracy;
  keyMomentPlies: number[];
  whiteTips: ImprovementTip[];
  blackTips: ImprovementTip[];
  openingName: string;
  openingEco: string;
}

export interface GameMetadata {
  id: string;
  white: string;
  black: string;
  whiteRating?: number;
  blackRating?: number;
  result: string;
  date?: string;
  timeClass?: string;
  timeControl?: string;
  event?: string;
  opening?: string;
  eco?: string;
  url?: string;
  termination?: string;
  source: 'chess.com' | 'pgn' | 'sample';
  pgn: string;
  /** Optional clock times in seconds keyed by 1-based ply. */
  clocks?: Record<number, number>;
}

export interface ReviewedGame {
  meta: GameMetadata;
  initialFen: string;
  positions: string[]; // length = moves.length + 1 (positions[0] is start)
  moves: AnalyzedMove[];
  summary: GameSummary;
  engineVersion: string;
  depth: number;
}

export type ArrowColor = 'green' | 'blue' | 'amber' | 'red' | 'cyan';

export interface BoardArrow {
  from: string;
  to: string;
  color: ArrowColor;
  opacity?: number;
  dashed?: boolean;
}

export interface SquareShockwave {
  id: number;
  square: string;
  kind: 'normal' | 'capture' | 'check' | 'brilliant' | 'great' | 'warning' | 'best' | 'book';
}

export interface ChessComGameItem {
  url: string;
  pgn?: string;
  time_control?: string;
  end_time: number;
  rated?: boolean;
  time_class?: 'bullet' | 'blitz' | 'rapid' | 'daily';
  rules?: string;
  eco?: string;
  white: {
    username: string;
    rating: number;
    result: string;
  };
  black: {
    username: string;
    rating: number;
    result: string;
  };
}

export interface OpeningMoveStep {
  san: string;
  /** Clear, engaging teaching note explaining why this move works. */
  note: string;
  /** Optional concise hint shown when user clicks Hint. */
  hint?: string;
  /** Optional key square arrows illustrating the idea. */
  arrows?: BoardArrow[];
  /** Optional trap warning if opponent might play carelessly. */
  ideaTag?: string;
}

export interface OpeningVariation {
  id: string;
  name: string;
  subtitle: string;
  steps: OpeningMoveStep[];
  summary: string;
}

export interface OpeningLesson {
  id: string;
  name: string;
  eco: string;
  color: PieceColor;
  difficulty: 'Beginner' | 'Intermediate' | 'Sharp';
  style: 'Aggressive' | 'Solid' | 'Positional' | 'Counterattack' | 'Classical';
  tagline: string;
  description: string;
  keyIdeas: string[];
  dangerZones: string[];
  variations: OpeningVariation[];
}

export type BeginnerStageId = 'basics' | 'rules' | 'tactics' | 'road500';

export type BeginnerLessonKind =
  | 'click-squares'
  | 'move-sequence'
  | 'puzzle'
  | 'bot';

export interface BeginnerQuizOption {
  label: string;
  correct: boolean;
  feedback: string;
}

export interface BeginnerLesson {
  id: string;
  stage: BeginnerStageId;
  order: number;
  title: string;
  subtitle: string;
  eloRange: string;
  pieceBadge?: string;
  kind: BeginnerLessonKind;
  fen: string;
  skipValidation?: boolean;
  orientation?: PieceColor;
  movableColor?: PieceColor | 'both';
  /** Plain, beginner-friendly explanation cards. */
  intro: string;
  howToWin: string;
  tips: string[];
  /** Visual helper overlays on the board. */
  highlightSquares?: string[];
  arrows?: BoardArrow[];
  /** For `click-squares` lessons (e.g. click the 4 center squares). */
  requiredClickSquares?: string[];
  /** For `move-sequence` lessons: ordered target squares the learner must reach (captures/stars). */
  targetSquares?: string[];
  /** For `puzzle` lessons: accepted SAN moves (e.g. ['Qxf7#'] or ['O-O']). */
  solutionSans?: string[];
  /** For `puzzle` lessons: specific wrong move feedback messages keyed by SAN. */
  wrongMoveHints?: Record<string, string>;
  /** Optional quick check-your-understanding question. */
  quickQuiz?: {
    question: string;
    options: BeginnerQuizOption[];
  };
  /** Message shown when lesson is completed. */
  successText: string;
  xp: number;
}
