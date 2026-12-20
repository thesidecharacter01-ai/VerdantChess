import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Compass,
  FlipVertical2,
  GitBranch,
  Globe,
  Lightbulb,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  BoardArrow,
  ChessComGameItem,
  EngineSettings,
  EngineSnapshot,
  EvalScore,
  GameMetadata,
  MoveClassification,
  PieceColor,
  PieceType,
  ReviewedGame,
  SquareShockwave,
} from '../types';
import {
  CLASSIFICATION_META,
  PIECE_SPRITE_PATH,
  classificationToShockwave,
  evalToExpectedFor,
  formatClock,
  formatEval,
  getCapturedPieces,
  uciToParts,
} from '../lib/boardUtils';
import {
  chessComGameToMetadata,
  estimateMoveCountFromPgn,
  extractOpeningFromEcoUrl,
  fetchLastNGames,
  formatChessComResultLabel,
} from '../lib/chessComApi';
import { runFullGameReview } from '../lib/analysis';
import { liveEngine } from '../lib/stockfishEngine';
import { soundEngine } from '../lib/sounds';
import { ChessBoard } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { EvalGraph } from './EvalGraph';
import { MoveList } from './MoveList';

interface ReviewViewProps {
  meta: GameMetadata;
  initialOrientation?: PieceColor;
  autoReviewSignal: number;
  settings: EngineSettings;
  engineName: string;
  onEngineName: (name: string) => void;
  onOpenImport: () => void;
  onSelectGame: (meta: GameMetadata, autoStart: boolean, perspective?: PieceColor) => void;
  onOpenOpeningLesson: (lessonId: string) => void;
  onBusyChange: (busy: boolean) => void;
}

interface WhatIfState {
  anchorPly: number;
  anchorEval: EvalScore;
  positions: string[]; // starts at reviewed.positions[anchorPly]
  sans: string[];
  lastMoves: Array<{ from: string; to: string }>;
  index: number; // 0..sans.length
}

const ORDERED_LABELS: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

export const ReviewView: React.FC<ReviewViewProps> = ({
  meta,
  initialOrientation = 'w',
  autoReviewSignal,
  settings,
  engineName,
  onEngineName,
  onOpenImport,
  onSelectGame,
  onOpenOpeningLesson,
  onBusyChange,
}) => {
  const [reviewed, setReviewed] = useState<ReviewedGame | null>(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 1 });
  const [reviewError, setReviewError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Inline Chess.com username -> Last 50 games browser
  const [usernameInput, setUsernameInput] = useState(() => {
    try {
      return localStorage.getItem('verdant-chess-username') ?? '';
    } catch {
      return '';
    }
  });
  const [recentUser, setRecentUser] = useState('');
  const [recentGames, setRecentGames] = useState<ChessComGameItem[]>([]);
  const [recentLoading, setRecentLoading] = useState(false);
  const [recentError, setRecentError] = useState<string | null>(null);
  const [recentPanelOpen, setRecentPanelOpen] = useState(false);
  const [recentTimeFilter, setRecentTimeFilter] = useState<'all' | 'rapid' | 'blitz' | 'bullet' | 'daily'>('all');
  const [recentQuery, setRecentQuery] = useState('');

  const [currentPly, setCurrentPly] = useState(0);
  const [orientation, setOrientation] = useState<PieceColor>(initialOrientation);
  const [sideTab, setSideTab] = useState<'coach' | 'overview' | 'moves'>('coach');
  const [showBestArrow, setShowBestArrow] = useState(true);
  const [shockwave, setShockwave] = useState<SquareShockwave | null>(null);
  const waveSeqRef = useRef(0);

  // What-If Sandbox state (branches cleanly off any move without destroying the game!)
  const [whatIf, setWhatIf] = useState<WhatIfState | null>(null);
  const [liveSnap, setLiveSnap] = useState<EngineSnapshot | null>(null);

  // Retry Turning Point mini-challenge
  const [retryTargetPly, setRetryTargetPly] = useState<number | null>(null);
  const [retryFeedback, setRetryFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Parse raw positions before review finishes so the board is immediately interactive & browsable!
  const rawGame = useMemo(() => {
    const chess = new Chess();
    try {
      chess.loadPgn(meta.pgn, { strict: false });
    } catch {
      return { positions: [new Chess().fen()], sans: [] as string[], moves: [] };
    }
    const verbose = chess.history({ verbose: true });
    const walker = new Chess();
    const positions = [walker.fen()];
    const sans: string[] = [];
    for (const m of verbose) {
      walker.move(m);
      positions.push(walker.fen());
      sans.push(m.san);
    }
    return { positions, sans, moves: verbose };
  }, [meta.pgn]);

  // Trigger shockwave helper
  const triggerShockwave = useCallback((square: string, kind: SquareShockwave['kind']) => {
    waveSeqRef.current += 1;
    setShockwave({ id: waveSeqRef.current, square, kind });
  }, []);

  // Start Stockfish 19 Game Review
  const startReview = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setIsReviewing(true);
    setReviewError(null);
    setWhatIf(null);
    setRetryTargetPly(null);
    setRetryFeedback(null);
    setProgress({ current: 0, total: rawGame.positions.length });
    onBusyChange(true);

    try {
      const result = await runFullGameReview(meta, {
        depth: settings.reviewDepth,
        hashMb: settings.hashMb,
        signal: ctrl.signal,
        onEngineReady: onEngineName,
        onProgress: (p) => {
          setProgress({ current: p.current, total: p.total });
        },
      });
      setReviewed(result);
      setSideTab('overview');
      setCurrentPly((prev) => Math.min(prev, result.positions.length - 1));
      soundEngine.play('gameStart');
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') {
        setReviewError(e instanceof Error ? e.message : 'Stockfish review failed.');
      }
    } finally {
      if (abortRef.current === ctrl) {
        setIsReviewing(false);
        onBusyChange(false);
      }
    }
  }, [meta, onBusyChange, onEngineName, rawGame.positions.length, settings.hashMb, settings.reviewDepth]);

  // Reset view when a new game loads
  useEffect(() => {
    abortRef.current?.abort();
    setReviewed(null);
    setWhatIf(null);
    setLiveSnap(null);
    setRetryTargetPly(null);
    setRetryFeedback(null);
    setCurrentPly(0);
    setOrientation(initialOrientation);
    setSideTab('coach');
    setReviewError(null);
    setIsReviewing(false);
    onBusyChange(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [meta.id, initialOrientation, onBusyChange]);

  const handleFetchLast50 = useCallback(async (overrideName?: string) => {
    const target = (overrideName ?? usernameInput).trim();
    if (!target) {
      setRecentError('Please enter your Chess.com username.');
      setRecentPanelOpen(true);
      return;
    }
    setUsernameInput(target);
    setRecentLoading(true);
    setRecentError(null);
    setRecentPanelOpen(true);
    setRecentTimeFilter('all');
    setRecentQuery('');
    try {
      const res = await fetchLastNGames(target, 50);
      setRecentUser(res.username);
      setRecentGames(res.games);
      try {
        localStorage.setItem('verdant-chess-username', res.username);
      } catch {
        // ignore
      }
      if (res.games.length === 0) {
        setRecentError(`No public standard chess games found for "${res.username}".`);
      }
    } catch (e) {
      setRecentGames([]);
      setRecentError(e instanceof Error ? e.message : 'Failed to reach Chess.com API.');
    } finally {
      setRecentLoading(false);
    }
  }, [usernameInput]);

  const filteredRecentGames = useMemo(() => {
    const q = recentQuery.trim().toLowerCase();
    return recentGames.filter((g) => {
      if (recentTimeFilter !== 'all' && g.time_class !== recentTimeFilter) return false;
      if (!q) return true;
      const opening = (extractOpeningFromEcoUrl(g.eco) ?? '').toLowerCase();
      return (
        g.white.username.toLowerCase().includes(q) ||
        g.black.username.toLowerCase().includes(q) ||
        opening.includes(q)
      );
    });
  }, [recentGames, recentQuery, recentTimeFilter]);

  const recentStats = useMemo(() => {
    let wins = 0;
    let draws = 0;
    let losses = 0;
    for (const g of filteredRecentGames) {
      const isWhite = g.white.username.toLowerCase() === recentUser;
      const res = isWhite ? g.white.result : g.black.result;
      if (res === 'win') wins++;
      else if (['agreed', 'repetition', 'stalemate', 'insufficient', 'timevsinsufficient', '50move'].includes(res)) draws++;
      else losses++;
    }
    return { wins, draws, losses };
  }, [filteredRecentGames, recentUser]);

  const handlePickRecentGame = (item: ChessComGameItem) => {
    try {
      const parsed = chessComGameToMetadata(item);
      const perspective: PieceColor = item.black.username.toLowerCase() === recentUser ? 'b' : 'w';
      setRecentPanelOpen(false);
      onSelectGame(parsed, true, perspective);
    } catch (e) {
      setRecentError(e instanceof Error ? e.message : 'Could not parse this game PGN.');
    }
  };

  // Auto-run review right after importing from Chess.com / PGN modal
  const lastAutoRef = useRef(0);
  useEffect(() => {
    if (autoReviewSignal > 0 && autoReviewSignal !== lastAutoRef.current) {
      lastAutoRef.current = autoReviewSignal;
      void startReview();
    }
  }, [autoReviewSignal, startReview]);

  // Active FEN, eval, last move, and badge
  const activePositions = reviewed ? reviewed.positions : rawGame.positions;
  const activeFen = whatIf ? whatIf.positions[whatIf.index] : activePositions[Math.min(currentPly, activePositions.length - 1)];

  const activeAnalyzedMove = !whatIf && reviewed && currentPly > 0 ? reviewed.moves[currentPly - 1] : null;
  const nextAnalyzedMove = !whatIf && reviewed && currentPly < reviewed.moves.length ? reviewed.moves[currentPly] : null;

  const activeLastMove = useMemo(() => {
    if (whatIf) {
      return whatIf.index > 0 ? whatIf.lastMoves[whatIf.index - 1] : null;
    }
    if (currentPly === 0) return null;
    if (reviewed) {
      const m = reviewed.moves[currentPly - 1];
      return m ? { from: m.from, to: m.to } : null;
    }
    const raw = rawGame.moves[currentPly - 1];
    return raw ? { from: raw.from, to: raw.to } : null;
  }, [whatIf, currentPly, reviewed, rawGame.moves]);

  // Live Stockfish analysis whenever user enters a What-If branch!
  useEffect(() => {
    if (!whatIf) {
      setLiveSnap(null);
      return;
    }
    let cancelled = false;
    onBusyChange(true);
    setLiveSnap(null);
    void liveEngine
      .analyze(activeFen, {
        depth: settings.liveDepth,
        multiPv: Math.min(3, settings.multiPv),
        onUpdate: (snap) => {
          if (!cancelled && snap.fen === activeFen) {
            setLiveSnap(snap);
          }
        },
      })
      .then((snap) => {
        if (!cancelled) {
          setLiveSnap(snap);
          onBusyChange(false);
        }
      });
    return () => {
      cancelled = true;
      liveEngine.stop();
      onBusyChange(false);
    };
  }, [activeFen, onBusyChange, settings.liveDepth, settings.multiPv, whatIf]);

  const activeEval: EvalScore = useMemo(() => {
    if (whatIf && liveSnap?.lines[0]?.score) return liveSnap.lines[0].score;
    if (whatIf) return whatIf.anchorEval;
    if (activeAnalyzedMove) return activeAnalyzedMove.evalAfter;
    if (reviewed?.moves[0]) return reviewed.moves[0].evalBefore;
    return { cp: 20, mate: null };
  }, [whatIf, liveSnap, activeAnalyzedMove, reviewed]);

  // Build arrows (best move suggestion, punishment threat, or live What-If line)
  const boardArrows = useMemo<BoardArrow[]>(() => {
    if (!settings.showArrows) return [];
    const arr: BoardArrow[] = [];

    if (whatIf && liveSnap?.lines[0]?.pv[0]) {
      const p = uciToParts(liveSnap.lines[0].pv[0]);
      if (p) arr.push({ from: p.from, to: p.to, color: 'green' });
      if (liveSnap.lines[1]?.pv[0]) {
        const p2 = uciToParts(liveSnap.lines[1].pv[0]);
        if (p2) arr.push({ from: p2.from, to: p2.to, color: 'blue', opacity: 0.55 });
      }
      return arr;
    }

    if (retryTargetPly !== null) return [];

    if (activeAnalyzedMove && showBestArrow) {
      const badOrMiss = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(activeAnalyzedMove.classification);
      if (badOrMiss && activeAnalyzedMove.bestMoveUci && activeAnalyzedMove.bestMoveUci !== activeAnalyzedMove.uci) {
        const bestParts = uciToParts(activeAnalyzedMove.bestMoveUci);
        if (bestParts) arr.push({ from: bestParts.from, to: bestParts.to, color: 'green' });
      }
      if (settings.showThreat && badOrMiss && activeAnalyzedMove.punishmentLineUci[0]) {
        const punish = uciToParts(activeAnalyzedMove.punishmentLineUci[0]);
        if (punish) arr.push({ from: punish.from, to: punish.to, color: 'red', dashed: true, opacity: 0.85 });
      }
      if (activeAnalyzedMove.classification === 'brilliant' && activeAnalyzedMove.bestLineUci[1]) {
        const nextP = uciToParts(activeAnalyzedMove.bestLineUci[1]);
        if (nextP) arr.push({ from: nextP.from, to: nextP.to, color: 'cyan', dashed: true });
      }
    }
    return arr;
  }, [settings.showArrows, settings.showThreat, whatIf, liveSnap, retryTargetPly, activeAnalyzedMove, showBestArrow]);

  const activeBadge = useMemo(() => {
    if (whatIf || retryTargetPly !== null || !activeAnalyzedMove) return null;
    if (['excellent', 'good'].includes(activeAnalyzedMove.classification)) return null;
    return { square: activeAnalyzedMove.to, classification: activeAnalyzedMove.classification };
  }, [whatIf, retryTargetPly, activeAnalyzedMove]);

  const goToPly = useCallback(
    (ply: number) => {
      const clamped = Math.max(0, Math.min(activePositions.length - 1, ply));
      setWhatIf(null);
      setRetryTargetPly(null);
      setRetryFeedback(null);
      setCurrentPly(clamped);

      if (clamped > 0) {
        const mv = reviewed?.moves[clamped - 1];
        const raw = rawGame.moves[clamped - 1];
        const target = mv?.to ?? raw?.to;
        if (mv) {
          if (mv.isCheckmate) soundEngine.play('gameEnd');
          else if (mv.classification === 'brilliant') soundEngine.play('brilliant');
          else if (mv.classification === 'great') soundEngine.play('great');
          else if (mv.classification === 'blunder') soundEngine.play('blunder');
          else if (mv.isCheck) soundEngine.play('check');
          else if (mv.isCastle) soundEngine.play('castle');
          else if (mv.captured) soundEngine.play('capture');
          else soundEngine.play('move');
          if (target) {
            triggerShockwave(
              target,
              mv.isCheck ? 'check' : mv.captured ? 'capture' : classificationToShockwave(mv.classification)
            );
          }
        } else if (raw && target) {
          if (raw.flags.includes('c') || raw.flags.includes('e')) soundEngine.play('capture');
          else if (raw.flags.includes('k') || raw.flags.includes('q')) soundEngine.play('castle');
          else soundEngine.play('move');
          triggerShockwave(target, raw.flags.includes('c') ? 'capture' : 'normal');
        }
      }
    },
    [activePositions.length, rawGame.moves, reviewed, triggerShockwave]
  );

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (whatIf) {
          setWhatIf((w) => (w && w.index > 0 ? { ...w, index: w.index - 1 } : null));
        } else {
          goToPly(currentPly - 1);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (whatIf) {
          setWhatIf((w) => (w && w.index < w.sans.length ? { ...w, index: w.index + 1 } : w));
        } else {
          goToPly(currentPly + 1);
        }
      } else if (e.key === 'Home') {
        goToPly(0);
      } else if (e.key === 'End') {
        goToPly(activePositions.length - 1);
      } else if (e.key.toLowerCase() === 'f') {
        setOrientation((o) => (o === 'w' ? 'b' : 'w'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePositions.length, currentPly, goToPly, whatIf]);

  // Handle user dragging or clicking a move directly on the board!
  const handleBoardMove = useCallback(
    ({ from, to, promotion }: { from: string; to: string; promotion?: PieceType }) => {
      const chess = new Chess(activeFen);
      let played;
      try {
        played = chess.move({ from, to, promotion });
      } catch {
        return false;
      }
      if (!played) return false;

      // Retry Key Moment mini-challenge!
      if (retryTargetPly !== null && reviewed) {
        const target = reviewed.moves[retryTargetPly - 1];
        const playedUci = `${played.from}${played.to}${played.promotion ?? ''}`;
        if (playedUci === target.bestMoveUci || played.san === target.bestMoveSan) {
          soundEngine.play('correct');
          triggerShockwave(played.to, 'brilliant');
          setRetryFeedback({
            ok: true,
            text: `Nailed it! ${played.san} was Stockfish 19’s top choice (${formatEval(target.evalBefore)}).`,
          });
        } else {
          soundEngine.play('wrong');
          triggerShockwave(played.to, 'warning');
          setRetryFeedback({
            ok: false,
            text: `${played.san} isn’t quite the best shot. Try again or peek at the answer (${target.bestMoveSan}).`,
          });
          return false;
        }
      }

      // Play tactile sound + shockwave
      if (chess.isCheckmate()) soundEngine.play('gameEnd');
      else if (chess.inCheck()) soundEngine.play('check');
      else if (played.flags.includes('k') || played.flags.includes('q')) soundEngine.play('castle');
      else if (played.promotion) soundEngine.play('promote');
      else if (played.captured) soundEngine.play('capture');
      else soundEngine.play('move');

      triggerShockwave(played.to, chess.inCheck() ? 'check' : played.captured ? 'capture' : 'normal');

      // Enter or extend non-destructive What-If branch!
      if (!whatIf) {
        setWhatIf({
          anchorPly: currentPly,
          anchorEval: activeEval,
          positions: [activeFen, chess.fen()],
          sans: [played.san],
          lastMoves: [{ from: played.from, to: played.to }],
          index: 1,
        });
      } else {
        setWhatIf({
          ...whatIf,
          positions: [...whatIf.positions.slice(0, whatIf.index + 1), chess.fen()],
          sans: [...whatIf.sans.slice(0, whatIf.index), played.san],
          lastMoves: [...whatIf.lastMoves.slice(0, whatIf.index), { from: played.from, to: played.to }],
          index: whatIf.index + 1,
        });
      }
      return true;
    },
    [activeEval, activeFen, currentPly, retryTargetPly, reviewed, triggerShockwave, whatIf]
  );

  const playEngineLineMove = (uci: string) => {
    const p = uciToParts(uci);
    if (!p) return;
    handleBoardMove({ from: p.from, to: p.to, promotion: p.promotion as PieceType | undefined });
  };

  const startRetryChallenge = (ply: number) => {
    setWhatIf(null);
    setCurrentPly(Math.max(0, ply - 1));
    setRetryTargetPly(ply);
    setRetryFeedback(null);
    setSideTab('coach');
    if (reviewed) {
      setOrientation(reviewed.moves[ply - 1]?.color ?? 'w');
    }
  };

  const captured = useMemo(() => getCapturedPieces(activeFen), [activeFen]);
  const topColor: PieceColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PieceColor = orientation;

  const getLatestClockFor = (color: PieceColor): number | undefined => {
    if (!meta.clocks || Object.keys(meta.clocks).length === 0) return undefined;
    const limit = whatIf ? whatIf.anchorPly : currentPly;
    for (let p = limit; p >= 1; p--) {
      const plyColor: PieceColor = p % 2 === 1 ? 'w' : 'b';
      if (plyColor === color && meta.clocks[p] !== undefined) return meta.clocks[p];
    }
    return undefined;
  };

  const renderPlayerStrip = (color: PieceColor) => {
    const name = color === 'w' ? meta.white : meta.black;
    const rating = color === 'w' ? meta.whiteRating : meta.blackRating;
    const acc = reviewed ? (color === 'w' ? reviewed.summary.whiteAccuracy : reviewed.summary.blackAccuracy) : null;
    const capPieces = color === 'w' ? captured.whiteCaptured : captured.blackCaptured;
    const adv = color === 'w' ? (captured.whiteAdvantage > 0 ? captured.whiteAdvantage : 0) : captured.whiteAdvantage < 0 ? -captured.whiteAdvantage : 0;
    const clk = formatClock(getLatestClockFor(color));
    const lowClock = (getLatestClockFor(color) ?? 999) <= 20;

    return (
      <div className="player-strip">
        <div className="player-strip-left">
          <div className={`player-swatch ${color}`}>{color === 'w' ? '♔' : '♚'}</div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span className="player-name">{name}</span>
              {rating && <span className="player-rating">({rating})</span>}
              {acc !== null && (
                <span className="pill mono" style={{ padding: '0.1rem 0.42rem', fontSize: '0.69rem', background: 'var(--accent-soft)', color: 'var(--accent-strong)', borderColor: 'transparent' }}>
                  {acc}%
                </span>
              )}
            </div>
            <div className="captured-row">
              {capPieces.map((t, i) => (
                <img key={`${t}-${i}`} src={PIECE_SPRITE_PATH(color === 'w' ? 'b' : 'w', t)} alt={t} />
              ))}
              {adv > 0 && <span className="material-adv mono">+{adv}</span>}
            </div>
          </div>
        </div>
        {clk && <span className={`clock-pill ${lowClock ? 'low' : ''}`}>{clk}</span>}
      </div>
    );
  };

  // Delta between What-If position & original game position
  const whatIfDelta = useMemo(() => {
    if (!whatIf || !liveSnap?.lines[0]?.score || !reviewed) return null;
    const actualMove = reviewed.moves[whatIf.anchorPly]; // move actually played from anchor
    if (!actualMove) return null;
    const mover = actualMove.color;
    const branchScore = evalToExpectedFor(liveSnap.lines[0].score, mover);
    const actualScore = evalToExpectedFor(actualMove.evalAfter, mover);
    const pctDiff = Math.round((branchScore - actualScore) * 100);
    return {
      actualSan: actualMove.san,
      pctDiff,
      evalText: formatEval(liveSnap.lines[0].score),
    };
  }, [whatIf, liveSnap, reviewed]);

  const reviewPct = progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Prominent Chess.com Username -> Last 50 Games Lookup Bar */}
      <div className="card" style={{ padding: '0.88rem 1.05rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleFetchLast50();
          }}
          style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, fontSize: '0.88rem', color: 'var(--accent-strong)', whiteSpace: 'nowrap' }}>
            <Globe size={17} />
            <span>Chess.com Lookup</span>
          </div>
          <div style={{ position: 'relative', flex: '1 1 230px', minWidth: 190 }}>
            <input
              className="input"
              placeholder="Enter your Chess.com username (e.g. Hikaru)"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              style={{ padding: '0.52rem 0.85rem', fontSize: '0.86rem' }}
              aria-label="Chess.com username"
            />
          </div>
          <button type="submit" className="btn btn-sm btn-primary" disabled={recentLoading}>
            {recentLoading ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
            Load Last 50 Games
          </button>
          {recentGames.length > 0 && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setRecentPanelOpen((v) => !v)}
            >
              {recentPanelOpen ? 'Hide List' : `Show ${recentGames.length} Games`}
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={onOpenImport}>
            Paste PGN / Showcases
          </button>
        </form>

        {/* Quick expandable Last 50 Games Browser */}
        {recentPanelOpen && (
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.78rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap', fontSize: '0.83rem' }}>
                {recentUser && !recentLoading && (
                  <>
                    <span style={{ fontWeight: 800 }}>
                      Last {recentGames.length} games for <span style={{ color: 'var(--accent-strong)' }}>{recentUser}</span>
                    </span>
                    <span className="pill mono" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)', borderColor: 'transparent' }}>
                      {recentStats.wins}W · {recentStats.draws}D · {recentStats.losses}L
                    </span>
                  </>
                )}
                {recentLoading && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                    <Loader2 size={14} className="spin" /> Scanning recent Chess.com archives for up to 50 games…
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                {recentGames.length > 0 && (
                  <>
                    <div className="subtabs" style={{ width: 'auto' }}>
                      {(['all', 'rapid', 'blitz', 'bullet', 'daily'] as const).map((tc) => (
                        <button
                          key={tc}
                          type="button"
                          className={`subtab ${recentTimeFilter === tc ? 'active' : ''}`}
                          onClick={() => setRecentTimeFilter(tc)}
                          style={{ textTransform: 'capitalize', padding: '0.28rem 0.56rem', fontSize: '0.74rem' }}
                        >
                          {tc}
                        </button>
                      ))}
                    </div>
                    <input
                      className="input"
                      placeholder="Filter opponent or opening…"
                      value={recentQuery}
                      onChange={(e) => setRecentQuery(e.target.value)}
                      style={{ width: 195, padding: '0.32rem 0.62rem', fontSize: '0.78rem' }}
                    />
                  </>
                )}
                <button type="button" className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setRecentPanelOpen(false)} aria-label="Collapse games list">
                  <X size={15} />
                </button>
              </div>
            </div>

            {recentError && (
              <div style={{ padding: '0.62rem 0.85rem', borderRadius: 10, background: 'var(--danger-soft)', color: 'var(--danger)', fontSize: '0.82rem', fontWeight: 600 }}>
                {recentError}
              </div>
            )}

            {!recentLoading && filteredRecentGames.length > 0 && (
              <div className="recent-games-grid">
                {filteredRecentGames.map((g, idx) => {
                  const userIsWhite = g.white.username.toLowerCase() === recentUser;
                  const userRes = userIsWhite ? g.white.result : g.black.result;
                  const won = userRes === 'win';
                  const drew = ['agreed', 'repetition', 'stalemate', 'insufficient', 'timevsinsufficient', '50move'].includes(userRes);
                  const opp = userIsWhite ? g.black : g.white;
                  const myRating = userIsWhite ? g.white.rating : g.black.rating;
                  const opening = extractOpeningFromEcoUrl(g.eco);
                  const moveCount = estimateMoveCountFromPgn(g.pgn);
                  const date = new Date(g.end_time * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                  const isActiveGame = g.url === meta.id;

                  return (
                    <button
                      key={g.url}
                      type="button"
                      className={`recent-game-card ${isActiveGame ? 'active' : ''}`}
                      onClick={() => handlePickRecentGame(g)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.42rem', minWidth: 0 }}>
                          <span className={`player-swatch ${userIsWhite ? 'w' : 'b'}`} style={{ width: 20, height: 20, fontSize: '0.72rem' }}>
                            {userIsWhite ? '♔' : '♚'}
                          </span>
                          <span style={{ fontWeight: 800, fontSize: '0.83rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            vs {opp.username}
                          </span>
                          <span className="player-rating mono" style={{ fontSize: '0.72rem' }}>({opp.rating})</span>
                        </span>
                        <span
                          className="pill"
                          style={{
                            borderColor: 'transparent',
                            fontSize: '0.68rem',
                            padding: '0.14rem 0.45rem',
                            background: won ? 'var(--accent-soft)' : drew ? 'var(--surface-inset)' : 'var(--danger-soft)',
                            color: won ? 'var(--accent-strong)' : drew ? 'var(--text-secondary)' : 'var(--danger)',
                          }}
                        >
                          {won ? 'Won' : drew ? 'Draw' : 'Lost'}
                        </span>
                      </div>

                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <span className="mono">#{idx + 1}</span>
                        <span style={{ textTransform: 'capitalize', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                          <Clock size={11} /> {g.time_class || 'chess'}
                        </span>
                        {moveCount > 0 && <span>{moveCount} moves</span>}
                        <span>{date}</span>
                        <span className="mono">({myRating})</span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', fontSize: '0.72rem' }}>
                        <span style={{ color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {opening || formatChessComResultLabel(userRes)}
                        </span>
                        <span style={{ color: 'var(--accent-strong)', fontWeight: 700, flexShrink: 0 }}>
                          Analyze →
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {!recentLoading && recentGames.length > 0 && filteredRecentGames.length === 0 && (
              <div style={{ padding: '0.9rem', textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                No games match your filter. Try switching back to <strong>All</strong>.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Top Game Info Ribbon */}
      <div
        className="card"
        style={{
          padding: '0.78rem 1.05rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.85rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', minWidth: 0 }}>
          <span className="pill" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)', borderColor: 'transparent' }}>
            <Sparkles size={13} />
            {meta.source === 'chess.com' ? 'Chess.com Game' : meta.source === 'sample' ? 'Showcase Game' : 'Imported PGN'}
          </span>
          <span style={{ fontWeight: 800, fontSize: '0.94rem' }}>
            {reviewed?.summary.openingName || meta.opening || 'Standard Opening'}
          </span>
          {(reviewed?.summary.openingEco || meta.eco) && (
            <span className="pill mono">{reviewed?.summary.openingEco || meta.eco}</span>
          )}
          <span className="pill mono">Result: {meta.result}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {!isReviewing ? (
            <button type="button" className="btn btn-sm btn-primary" onClick={() => void startReview()}>
              <Sparkles size={14} /> {reviewed ? 'Re-run Review' : `Review (Depth ${settings.reviewDepth})`}
            </button>
          ) : (
            <button type="button" className="btn btn-sm btn-danger" onClick={() => abortRef.current?.abort()}>
              <Square size={12} fill="currentColor" /> Cancel
            </button>
          )}
        </div>
      </div>

      {/* Live Progress Bar */}
      {isReviewing && (
        <div className="card" style={{ padding: '0.85rem 1.05rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.84rem', fontWeight: 700 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
              <Loader2 size={15} className="spin" color="var(--accent)" />
              Analyzing with {engineName} (Depth {settings.reviewDepth}, MultiPV 2)…
            </span>
            <span className="mono" style={{ color: 'var(--accent-strong)' }}>
              {progress.current} / {progress.total} ({reviewPct}%)
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${reviewPct}%` }} />
          </div>
        </div>
      )}

      {reviewError && (
        <div className="card" style={{ padding: '0.85rem 1.05rem', borderColor: 'rgba(209,56,46,0.35)', background: 'var(--danger-soft)', color: 'var(--danger)', fontSize: '0.86rem', fontWeight: 600 }}>
          {reviewError}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="workspace-grid">
        {/* Left: Board Column */}
        <div className="board-column">
          {renderPlayerStrip(topColor)}

          <div className="board-stage">
            <EvalBar score={activeEval} flipped={orientation === 'b'} />
            <ChessBoard
              fen={activeFen}
              orientation={orientation}
              lastMove={activeLastMove}
              arrows={boardArrows}
              badge={activeBadge}
              shockwave={shockwave}
              showCoords={settings.showCoords}
              animatePieces={settings.animatePieces}
              onMove={handleBoardMove}
            />
          </div>

          {renderPlayerStrip(bottomColor)}

          {/* Playback & Tool Strip */}
          <div className="board-controls-bar">
            <div className="nav-btns">
              <button type="button" className="icon-btn" onClick={() => goToPly(0)} disabled={currentPly === 0 && !whatIf} title="Start (Home)">
                <ChevronsLeft size={18} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => (whatIf ? setWhatIf((w) => (w && w.index > 0 ? { ...w, index: w.index - 1 } : null)) : goToPly(currentPly - 1))}
                disabled={currentPly === 0 && !whatIf}
                title="Previous Move (←)"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() =>
                  whatIf
                    ? setWhatIf((w) => (w && w.index < w.sans.length ? { ...w, index: w.index + 1 } : w))
                    : goToPly(currentPly + 1)
                }
                disabled={whatIf ? whatIf.index >= whatIf.sans.length : currentPly >= activePositions.length - 1}
                title="Next Move (→)"
              >
                <ChevronRight size={18} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => goToPly(activePositions.length - 1)}
                disabled={currentPly >= activePositions.length - 1 && !whatIf}
                title="End (End)"
              >
                <ChevronsRight size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <button
                type="button"
                className={`btn btn-sm ${showBestArrow ? '' : ''}`}
                onClick={() => setShowBestArrow((s) => !s)}
                style={showBestArrow ? { background: 'var(--accent-soft)', color: 'var(--accent-strong)', borderColor: 'var(--accent)' } : undefined}
              >
                <Lightbulb size={14} /> {showBestArrow ? 'Hints On' : 'Hints Off'}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} title="Flip board (F)">
                <FlipVertical2 size={14} /> Flip
              </button>
            </div>
          </div>

          {/* Non-destructive What-If Banner */}
          {whatIf && (
            <div className="whatif-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                <GitBranch size={17} color="var(--info)" />
                <div style={{ fontSize: '0.83rem' }}>
                  <strong>What-If Branch</strong> · from move {Math.floor(whatIf.anchorPly / 2) + 1}:{' '}
                  <span className="mono" style={{ fontWeight: 700 }}>{whatIf.sans.slice(0, whatIf.index).join(' ')}</span>
                  {whatIfDelta && (
                    <span style={{ marginLeft: 8, fontWeight: 700, color: whatIfDelta.pctDiff >= 0 ? 'var(--accent-strong)' : 'var(--danger)' }}>
                      ({whatIfDelta.evalText} · {whatIfDelta.pctDiff >= 0 ? `+${whatIfDelta.pctDiff}%` : `${whatIfDelta.pctDiff}%`} vs actual {whatIfDelta.actualSan})
                    </span>
                  )}
                </div>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => { setWhatIf(null); setRetryTargetPly(null); setRetryFeedback(null); }}>
                <RotateCcw size={13} /> Return to Game
              </button>
            </div>
          )}

          {/* Retry Key Moment Banner */}
          {retryTargetPly !== null && reviewed && (
            <div className="card" style={{ padding: '0.78rem 0.95rem', borderLeft: '4px solid var(--cyan)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '0.84rem' }}>
                <strong style={{ color: 'var(--cyan)' }}>Find the Better Move!</strong>{' '}
                {retryFeedback ? retryFeedback.text : `Play a better move for ${reviewed.moves[retryTargetPly - 1].color === 'w' ? 'White' : 'Black'} instead of ${reviewed.moves[retryTargetPly - 1].san}.`}
              </div>
              <div style={{ display: 'flex', gap: '0.38rem' }}>
                {reviewed.moves[retryTargetPly - 1].bestMoveSan && !retryFeedback?.ok && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setRetryFeedback({
                        ok: true,
                        text: `Best move was ${reviewed.moves[retryTargetPly - 1].bestMoveSan}!`,
                      })
                    }
                  >
                    Reveal
                  </button>
                )}
                <button type="button" className="btn btn-sm" onClick={() => { setRetryTargetPly(null); setRetryFeedback(null); setWhatIf(null); setCurrentPly(retryTargetPly); }}>
                  Exit
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Review Panel */}
        <div className="side-panel">
          {/* Pre-review welcome CTA */}
          {!reviewed && !isReviewing && (
            <div className="card" style={{ padding: '1.2rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.45rem' }}>
                <Sparkles size={20} color="var(--accent)" />
                <div style={{ fontSize: '1.06rem', fontWeight: 800 }}>Ready for Game Review</div>
              </div>
              <p style={{ margin: '0 0 0.95rem', fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.52 }}>
                Analyze every move locally with <strong>{engineName}</strong> (Depth {settings.reviewDepth}, MultiPV 2). Get accuracy scores, Chess.com-style move labels (<strong>Brilliant, Great, Best, Miss, Blunder</strong>), plain-English coaching, and try any <strong>What-If</strong> directly on the board.
              </p>
              <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={() => void startReview()}>
                  <Sparkles size={16} /> Start Full Review
                </button>
                <button type="button" className="btn" onClick={onOpenImport}>
                  <Globe size={15} /> Chess.com
                </button>
              </div>
            </div>
          )}

          {/* Post-review Accuracy + Eval Graph */}
          {reviewed && (
            <div className="card" style={{ padding: '0.95rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              <div className="accuracy-grid">
                <div className="accuracy-card white-side">
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)' }}>WHITE ACCURACY</span>
                  <span className="accuracy-num">{reviewed.summary.whiteAccuracy}%</span>
                  <span style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    Est. rating <span className="mono">{reviewed.summary.whiteEstimatedRating}</span>
                  </span>
                </div>
                <div className="accuracy-card black-side">
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)' }}>BLACK ACCURACY</span>
                  <span className="accuracy-num">{reviewed.summary.blackAccuracy}%</span>
                  <span style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    Est. rating <span className="mono">{reviewed.summary.blackEstimatedRating}</span>
                  </span>
                </div>
              </div>
              <EvalGraph moves={reviewed.moves} currentPly={whatIf ? whatIf.anchorPly : currentPly} onSelectPly={goToPly} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                <span>{reviewed.engineVersion} · Depth {reviewed.depth}</span>
                <span>Click graph or drag any piece for What-Ifs</span>
              </div>
            </div>
          )}

          {/* Side Tabs Card */}
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '0.68rem 0.78rem', borderBottom: '1px solid var(--border)' }}>
              <div className="subtabs">
                <button type="button" className={`subtab ${sideTab === 'coach' ? 'active' : ''}`} onClick={() => setSideTab('coach')}>
                  Coach
                </button>
                <button type="button" className={`subtab ${sideTab === 'overview' ? 'active' : ''}`} onClick={() => setSideTab('overview')}>
                  Overview
                </button>
                <button type="button" className={`subtab ${sideTab === 'moves' ? 'active' : ''}`} onClick={() => setSideTab('moves')}>
                  Moves
                </button>
              </div>
            </div>

            <div className="panel-body">
              {/* TAB: COACH / LIVE WHAT-IF */}
              {sideTab === 'coach' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {whatIf ? (
                    <>
                      <div className="coach-card" style={{ borderLeftColor: 'var(--info)' }}>
                        <div className="coach-title" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <Compass size={16} color="var(--info)" />
                          Live What-If Engine Analysis
                        </div>
                        <div className="coach-body">
                          Keep exploring moves right on the board! Stockfish 19 updates in real time without changing the original game.
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                        {liveSnap?.lines.length ? (
                          liveSnap.lines.map((line) => {
                            const whitePos = (line.score.mate !== null ? line.score.mate > 0 : (line.score.cp ?? 0) >= 0);
                            return (
                              <button
                                key={line.multipv}
                                type="button"
                                className="engine-line"
                                onClick={() => line.pv[0] && playEngineLineMove(line.pv[0])}
                              >
                                <span className={`eval-chip ${whitePos ? 'white' : 'black'}`}>{formatEval(line.score)}</span>
                                <span className="mono" style={{ fontSize: '0.78rem', textAlign: 'left', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                                  {line.pvSan.slice(0, 6).join(' ')}
                                  <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                    Depth {line.depth} · click to play
                                  </span>
                                </span>
                              </button>
                            );
                          })
                        ) : (
                          <div style={{ padding: '0.8rem', fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                            <Loader2 size={14} className="spin" /> Calculating Stockfish 19 lines…
                          </div>
                        )}
                      </div>
                    </>
                  ) : activeAnalyzedMove ? (
                    <>
                      {(() => {
                        const cls = CLASSIFICATION_META[activeAnalyzedMove.classification];
                        const isPoor = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(activeAnalyzedMove.classification);
                        return (
                          <div className="coach-card" style={{ borderLeftColor: cls.color }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <span
                                className="pill"
                                style={{
                                  background: cls.color,
                                  color: '#fff',
                                  borderColor: 'transparent',
                                  fontSize: '0.78rem',
                                }}
                              >
                                {cls.short} {cls.label}
                              </span>
                              <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                                {activeAnalyzedMove.moveNumber}.{activeAnalyzedMove.color === 'b' ? '..' : ''} {activeAnalyzedMove.san} · Eval {formatEval(activeAnalyzedMove.evalAfter)}
                              </span>
                            </div>
                            <div className="coach-title">{activeAnalyzedMove.headline}</div>
                            <div className="coach-body">{activeAnalyzedMove.explanation}</div>

                            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.2rem' }}>
                              <span className="pill mono" style={{ fontSize: '0.72rem' }}>
                                Move accuracy: {activeAnalyzedMove.accuracy}%
                              </span>
                              <span className="pill" style={{ fontSize: '0.72rem', textTransform: 'capitalize' }}>
                                {activeAnalyzedMove.phase}
                              </span>
                              {activeAnalyzedMove.tags.slice(0, 2).map((t) => (
                                <span key={t} className="pill" style={{ fontSize: '0.72rem' }}>
                                  {t}
                                </span>
                              ))}
                            </div>

                            {isPoor && activeAnalyzedMove.bestMoveSan && (
                              <div
                                style={{
                                  marginTop: '0.35rem',
                                  paddingTop: '0.6rem',
                                  borderTop: '1px solid var(--border)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '0.5rem',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <div style={{ fontSize: '0.8rem' }}>
                                  Best was <strong className="mono" style={{ color: 'var(--accent-strong)' }}>{activeAnalyzedMove.bestMoveSan}</strong>
                                  {activeAnalyzedMove.bestLineSan.length > 1 && (
                                    <span className="mono" style={{ color: 'var(--text-muted)', marginLeft: 5, fontSize: '0.74rem' }}>
                                      ({activeAnalyzedMove.bestLineSan.slice(0, 4).join(' ')})
                                    </span>
                                  )}
                                </div>
                                <button type="button" className="btn btn-sm" onClick={() => startRetryChallenge(activeAnalyzedMove.ply)}>
                                  <Target size={13} /> Retry Move
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Quick jump buttons */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.45rem' }}>
                        <button type="button" className="btn btn-sm" onClick={() => goToPly(currentPly - 1)} disabled={currentPly <= 0}>
                          <ArrowLeft size={14} /> Prev
                        </button>
                        {reviewed && reviewed.summary.keyMomentPlies.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              const nextKey =
                                reviewed.summary.keyMomentPlies.find((p) => p > currentPly) ??
                                reviewed.summary.keyMomentPlies[0];
                              goToPly(nextKey);
                            }}
                          >
                            Next Key Moment
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => goToPly(currentPly + 1)}
                          disabled={!nextAnalyzedMove}
                        >
                          Next <ArrowRight size={14} />
                        </button>
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                        Tip: Drag or click any legal move on the board to explore a <strong>What-If</strong>!
                      </div>
                    </>
                  ) : (
                    <div className="coach-card">
                      <div className="coach-title">
                        {reviewed ? 'Starting Position — Ready to Step Through' : 'Browse or Review This Game'}
                      </div>
                      <div className="coach-body">
                        {reviewed
                          ? 'Click Next (or press →) to walk through every move with Stockfish 19 coaching, or jump to Overview to see where both sides should improve.'
                          : 'Use the arrows below to step through the game immediately, or click Start Full Review above to unlock accuracy scores, move labels, and coaching.'}
                      </div>
                      {reviewed && (
                        <button type="button" className="btn btn-sm btn-primary" style={{ alignSelf: 'flex-start', marginTop: 4 }} onClick={() => goToPly(1)}>
                          Start Move 1 <ArrowRight size={14} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB: OVERVIEW & WHERE TO IMPROVE */}
              {sideTab === 'overview' && (
                reviewed ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxHeight: 540, overflowY: 'auto', paddingRight: 2 }}>
                    {/* Phase accuracy comparison */}
                    <div>
                      <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '0.45rem' }}>
                        Accuracy by Phase
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '0.38rem', fontSize: '0.82rem', alignItems: 'center' }}>
                        {(['opening', 'middlegame', 'endgame'] as const).map((phase) => {
                          const wVal = reviewed.summary.whitePhases[phase];
                          const bVal = reviewed.summary.blackPhases[phase];
                          return (
                            <React.Fragment key={phase}>
                              <span className="mono" style={{ fontWeight: 700, textAlign: 'left', padding: '0.28rem 0.5rem', borderRadius: 7, background: 'var(--surface-inset)' }}>
                                {wVal !== null ? `${wVal}%` : '—'}
                              </span>
                              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'capitalize', textAlign: 'center', minWidth: 82 }}>
                                {phase}
                              </span>
                              <span className="mono" style={{ fontWeight: 700, textAlign: 'right', padding: '0.28rem 0.5rem', borderRadius: 7, background: 'var(--surface-inset)' }}>
                                {bVal !== null ? `${bVal}%` : '—'}
                              </span>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>

                    {/* Move Label Counts */}
                    <div>
                      <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '0.38rem' }}>
                        Move Classifications
                      </div>
                      <div className="tally-table">
                        {ORDERED_LABELS.map((clsKey) => {
                          const m = CLASSIFICATION_META[clsKey];
                          const wC = reviewed.summary.whiteCounts[clsKey];
                          const bC = reviewed.summary.blackCounts[clsKey];
                          if (wC === 0 && bC === 0 && !['brilliant', 'great', 'best', 'mistake', 'blunder'].includes(clsKey)) return null;
                          return (
                            <div key={clsKey} className="tally-row">
                              <span className="mono" style={{ fontWeight: 800, textAlign: 'center', color: wC > 0 ? m.color : 'var(--text-muted)' }}>
                                {wC}
                              </span>
                              <span className="tally-mid">
                                <span className="move-dot" style={{ background: m.color }}>
                                  {m.short}
                                </span>
                                <span>{m.label}</span>
                              </span>
                              <span className="mono" style={{ fontWeight: 800, textAlign: 'center', color: bC > 0 ? m.color : 'var(--text-muted)' }}>
                                {bC}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Key Turning Points */}
                    {reviewed.summary.keyMomentPlies.length > 0 && (
                      <div>
                        <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '0.45rem' }}>
                          Key Turning Points
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                          {reviewed.summary.keyMomentPlies.map((ply) => {
                            const mv = reviewed.moves[ply - 1];
                            const cm = CLASSIFICATION_META[mv.classification];
                            return (
                              <button
                                key={ply}
                                type="button"
                                onClick={() => {
                                  goToPly(ply);
                                  setSideTab('coach');
                                }}
                                style={{
                                  width: '100%',
                                  textAlign: 'left',
                                  padding: '0.52rem 0.72rem',
                                  borderRadius: 10,
                                  border: '1px solid var(--border)',
                                  background: 'var(--surface-inset)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '0.5rem',
                                }}
                              >
                                <span style={{ display: 'flex', alignItems: 'center', gap: '0.48rem', fontSize: '0.82rem', fontWeight: 700 }}>
                                  <span className="move-dot" style={{ background: cm.color }}>{cm.short}</span>
                                  <span className="mono">{mv.moveNumber}.{mv.color === 'b' ? '..' : ''} {mv.san}</span>
                                  <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{cm.label}</span>
                                </span>
                                <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                  {formatEval(mv.evalAfter)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Where to Improve Overall */}
                    {(['w', 'b'] as PieceColor[]).map((side) => {
                      const tips = side === 'w' ? reviewed.summary.whiteTips : reviewed.summary.blackTips;
                      return (
                        <div key={side}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '0.45rem' }}>
                            <TrendingUp size={13} />
                            Where {side === 'w' ? `${meta.white} (White)` : `${meta.black} (Black)`} Can Improve
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.48rem' }}>
                            {tips.map((tip) => (
                              <div
                                key={tip.id}
                                style={{
                                  padding: '0.68rem 0.82rem',
                                  borderRadius: 11,
                                  background:
                                    tip.severity === 'high'
                                      ? 'var(--danger-soft)'
                                      : tip.severity === 'positive'
                                        ? 'var(--accent-soft)'
                                        : 'var(--warning-soft)',
                                  border: '1px solid var(--border)',
                                  fontSize: '0.8rem',
                                }}
                              >
                                <div style={{ fontWeight: 800, marginBottom: 2 }}>{tip.title}</div>
                                <div style={{ color: 'var(--text-secondary)', lineHeight: 1.44 }}>{tip.detail}</div>
                                {(tip.targetPly || tip.relatedOpeningId) && (
                                  <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.45rem', flexWrap: 'wrap' }}>
                                    {tip.targetPly && (
                                      <button
                                        type="button"
                                        className="btn btn-sm"
                                        onClick={() => {
                                          goToPly(tip.targetPly!);
                                          setSideTab('coach');
                                        }}
                                      >
                                        Jump to Move
                                      </button>
                                    )}
                                    {tip.relatedOpeningId && (
                                      <button
                                        type="button"
                                        className="btn btn-sm"
                                        onClick={() => onOpenOpeningLesson(tip.relatedOpeningId!)}
                                      >
                                        <BookOpen size={13} /> Practice Opening
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ padding: '1.25rem 0.5rem', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Run Game Review to unlock accuracy scores, move label counts, turning points, and personalized improvement coaching.
                  </div>
                )
              )}

              {/* TAB: MOVES */}
              {sideTab === 'moves' && (
                <MoveList
                  moves={reviewed ? reviewed.moves : rawGame.sans}
                  currentPly={whatIf ? whatIf.anchorPly : currentPly}
                  onSelectPly={goToPly}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
