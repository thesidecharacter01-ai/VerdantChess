import { Chess } from 'chess.js';
import type {
  AnalyzedMove,
  EngineSnapshot,
  EvalScore,
  GameMetadata,
  GameSummary,
  ImprovementTip,
  MoveClassification,
  PhaseAccuracy,
  PieceColor,
  PieceType,
  ReviewCounts,
  ReviewedGame,
} from '../types';
import {
  PIECE_NAMES,
  evalToExpectedFor,
  findHangingPieces,
  formatEval,
  getNonPawnPieceCount,
  pvUciToSan,
  uciToParts,
} from './boardUtils';
import { detectOpeningFromMoves, getRelatedOpeningLesson, isBookPrefixMove } from './openings';
import { createReviewEngine } from './stockfishEngine';

function emptyCounts(): ReviewCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
    forced: 0,
  };
}

/**
 * CAPS2-inspired single-move accuracy curve based on Win% (expected points * 100) lost.
 * 0% loss -> 100, 5% loss -> ~80, 10% loss -> ~64, 20% loss -> ~40.
 */
export function winPctLossToAccuracy(winPctLoss: number): number {
  if (winPctLoss <= 0.15) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * winPctLoss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

/**
 * Compute aggregate accuracy for a side using a volatility-weighted blend
 * (critical turning points weigh slightly more than dead-equal positions, similar to CAPS2).
 */
export function aggregatePlayerAccuracy(moves: AnalyzedMove[], color: PieceColor): number {
  const mine = moves.filter((m) => m.color === color);
  if (mine.length === 0) return 100;

  let weightedSum = 0;
  let weightTotal = 0;
  let accSum = 0;

  for (const m of mine) {
    // Non-book moves carry full weight; book moves count gently toward consistency
    const baseWeight = m.classification === 'book' || m.classification === 'forced' ? 0.5 : 1.0;
    const volatilityBoost = Math.abs(m.expectedBefore - 0.5) < 0.35 ? 1.15 : 0.85;
    const w = baseWeight * volatilityBoost;
    weightedSum += m.accuracy * w;
    weightTotal += w;
    accSum += m.accuracy;
  }

  const weightedMean = weightTotal > 0 ? weightedSum / weightTotal : 100;
  const simpleMean = accSum / mine.length;
  // Blend weighted + simple mean for natural, Chess.com-faithful scores
  const blended = weightedMean * 0.68 + simpleMean * 0.32;
  return Number(Math.max(1, Math.min(100, blended)).toFixed(1));
}

function estimateGameRating(accuracy: number, opponentRating?: number): number {
  // Smooth intuitive curve mapping CAPS2-like accuracy to human performance rating
  const base = opponentRating ? opponentRating * 0.45 + 1200 * 0.55 : 1350;
  const delta = (accuracy - 75) * 32;
  const raw = Math.round((base + delta) / 10) * 10;
  return Math.max(400, Math.min(2950, raw));
}

function detectPhase(ply: number, fenBefore: string): 'opening' | 'middlegame' | 'endgame' {
  const nonPawn = getNonPawnPieceCount(fenBefore);
  if (nonPawn <= 6 || ply >= 64) return 'endgame';
  if (ply <= 18 && nonPawn >= 10) return 'opening';
  return 'middlegame';
}

function phaseAccuracy(moves: AnalyzedMove[], color: PieceColor): PhaseAccuracy {
  const calc = (phase: 'opening' | 'middlegame' | 'endgame'): number | null => {
    const subset = moves.filter((m) => m.color === color && m.phase === phase);
    if (subset.length === 0) return null;
    const avg = subset.reduce((s, m) => s + m.accuracy, 0) / subset.length;
    return Number(avg.toFixed(1));
  };
  return {
    opening: calc('opening'),
    middlegame: calc('middlegame'),
    endgame: calc('endgame'),
  };
}

const SAC_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

/**
 * Strict, Chess.com-faithful sacrifice check for Brilliant (!!) moves.
 * Rejects normal equal trades (Bxd5/Nxd5/Qxd5/Bxc6), recaptures on the same square,
 * pawn moves, and safe defended developing moves.
 */
function isGenuinePieceSacrifice(params: {
  fenAfter: string;
  playedMovePiece: PieceType;
  playedTo: string;
  captured?: PieceType;
  prevCaptured?: boolean;
  prevTo?: string;
  isEngineBest: boolean;
  punishmentMoveUci: string | null;
}): boolean {
  const {
    fenAfter,
    playedMovePiece,
    playedTo,
    captured,
    prevCaptured,
    prevTo,
    isEngineBest,
    punishmentMoveUci,
  } = params;

  // Never mark pawns or king moves as piece sacrifices
  if (playedMovePiece === 'p' || playedMovePiece === 'k') return false;

  const movedVal = SAC_VALUES[playedMovePiece];
  const capturedVal = captured ? SAC_VALUES[captured] : 0;

  // Normal equal or winning trades (e.g. N takes B, B takes N, R takes R, Q takes Q) are NEVER sacrifices
  if (captured && capturedVal >= movedVal) return false;

  // A routine recapture on the exact square the opponent just took on is NEVER a sacrifice
  if (prevCaptured && prevTo === playedTo) return false;

  // Must risk at least 2 points of material (piece, exchange, or queen sacrifice — never a pawn swap or B↔N)
  if (movedVal - capturedVal < 2) return false;

  let afterBoard: Chess;
  try {
    afterBoard = new Chess(fenAfter);
  } catch {
    return false;
  }

  // Must be legally capturable by an opponent piece on the very next ply (excludes pinned attackers & fake threats!)
  const oppCaptures = afterBoard.moves({ verbose: true }).filter((om) => om.to === playedTo);
  if (oppCaptures.length === 0) return false;

  // Find the cheapest legal enemy capturer
  oppCaptures.sort((a, b) => {
    const va = a.piece === 'k' ? 99 : SAC_VALUES[a.piece as PieceType];
    const vb = b.piece === 'k' ? 99 : SAC_VALUES[b.piece as PieceType];
    return va - vb;
  });
  const cheapest = oppCaptures[0];
  const cheapestVal = cheapest.piece === 'k' ? 99 : SAC_VALUES[cheapest.piece as PieceType];

  // Simulate opponent capturing on playedTo with cheapest attacker to see if we have a recapture
  const afterCap = new Chess(afterBoard.fen());
  if (!afterCap.move(cheapest)) return false;
  const ourRecaps = afterCap.moves({ verbose: true }).filter((rm) => rm.to === playedTo);
  const recoveredVal = ourRecaps.length > 0 && cheapest.piece !== 'k' ? cheapestVal : 0;

  // Net material balance if opponent accepts the sacrifice and we recapture
  const netIfTaken = capturedVal - movedVal + recoveredVal;

  // Definite genuine sacrifice: at least 2 points down if taken (Qb8+!!, Nxf7!!, Nf6+!!, Qxd7+!!)
  if (netIfTaken <= -2) return true;

  // Classic gambit sacrifice like Morphy's 10. Nxb5!! (Knight takes pawn, pawn recaptures, Bishop wins pawn back -> down 1 point for 2 pawns)
  // Only allow this narrow case if: attacked by a PAWN, engine's #1 best move, AND engine's top reply accepts on playedTo!
  const engineAcceptsSac = punishmentMoveUci !== null && punishmentMoveUci.slice(2, 4) === playedTo;
  if (netIfTaken === -1 && cheapest.piece === 'p' && isEngineBest && engineAcceptsSac) {
    return true;
  }

  return false;
}

function buildMoveExplanation(params: {
  color: PieceColor;
  san: string;
  piece: PieceType;
  from: string;
  to: string;
  captured?: PieceType;
  isCheck: boolean;
  isCheckmate: boolean;
  isCastle: boolean;
  classification: MoveClassification;
  evalBefore: EvalScore;
  evalAfter: EvalScore;
  expectedLoss: number;
  bestMoveSan: string | null;
  bestLineSan: string[];
  punishmentLineSan: string[];
  fenBefore: string;
  fenAfter: string;
  openingName?: string;
}): { headline: string; explanation: string; tags: string[] } {
  const {
    color,
    san,
    piece,
    captured,
    isCheck,
    isCheckmate,
    isCastle,
    classification,
    evalBefore,
    evalAfter,
    expectedLoss,
    bestMoveSan,
    bestLineSan,
    punishmentLineSan,
    fenAfter,
    openingName,
  } = params;

  const tags: string[] = [];
  if (captured) tags.push('Capture');
  if (isCheckmate) tags.push('Checkmate');
  else if (isCheck) tags.push('Check');
  if (isCastle) tags.push('Castle');

  const opp: PieceColor = color === 'w' ? 'b' : 'w';
  const hangingOwn = findHangingPieces(fenAfter, color);
  const hangingOpp = findHangingPieces(fenAfter, opp);
  const afterEvalText = formatEval(evalAfter);
  const beforeEvalText = formatEval(evalBefore);
  const punishFirst = punishmentLineSan[0];

  if (isCheckmate) {
    return {
      headline: `Checkmate! ${san} ends the game.`,
      explanation: `${color === 'w' ? 'White' : 'Black'} seals the win with a decisive checkmating strike.`,
      tags,
    };
  }

  switch (classification) {
    case 'brilliant': {
      tags.push('Sacrifice');
      return {
        headline: `Brilliant sacrifice! ${san}!!`,
        explanation: `You fearlessly offered material to seize the initiative — and Stockfish loves it (${afterEvalText}).${
          bestLineSan.length > 1 ? ` Key idea: ${bestLineSan.slice(0, 4).join(' ')}.` : ''
        }`,
        tags,
      };
    }

    case 'great': {
      tags.push('Critical Find');
      return {
        headline: `Great find! ${san}!`,
        explanation: `This was the only move that keeps or seizes the advantage (${afterEvalText}). Any other option let a huge chunk of your position slip away.`,
        tags,
      };
    }

    case 'book':
      return {
        headline: `${san} is a book move.`,
        explanation: openingName
          ? `Standard opening theory in the ${openingName}. Keeps development harmonious and the center contested.`
          : 'Well-established opening theory that develops smoothly.',
        tags: [...tags, 'Theory'],
      };

    case 'forced':
      return {
        headline: `${san} was forced.`,
        explanation: 'This was the only legal move available in the position.',
        tags,
      };

    case 'best':
      return {
        headline: `${san} is the best move.`,
        explanation: isCastle
          ? `Secures the king and brings the rook into action (${afterEvalText}).`
          : captured
            ? `Accurate recapture/capture that maintains Stockfish’s top evaluation (${afterEvalText}).`
            : `Matches Stockfish 19’s #1 choice and keeps optimal control (${afterEvalText}).`,
        tags,
      };

    case 'excellent':
      return {
        headline: `${san} is an excellent move.`,
        explanation: `Virtually identical to Stockfish’s top pick${bestMoveSan && bestMoveSan !== san ? ` (${bestMoveSan})` : ''} — evaluation stays steady at ${afterEvalText}.`,
        tags,
      };

    case 'good':
      return {
        headline: `${san} is a solid move.`,
        explanation: `Keeps your position playable (${afterEvalText}), though ${
          bestMoveSan && bestMoveSan !== san ? `${bestMoveSan} was slightly sharper.` : 'a slightly stronger option existed.'
        }`,
        tags,
      };

    case 'inaccuracy': {
      const reason = hangingOwn.length > 0
        ? `It leaves your ${PIECE_NAMES[hangingOwn[0].type]} on ${hangingOwn[0].square} undefended.`
        : punishFirst
          ? `It gives your opponent extra play starting with ${punishFirst}.`
          : `The evaluation shifted from ${beforeEvalText} to ${afterEvalText}.`;
      return {
        headline: `${san} is an inaccuracy.`,
        explanation: `${reason}${bestMoveSan ? ` Better was ${bestMoveSan}.` : ''}`,
        tags,
      };
    }

    case 'miss': {
      tags.push('Missed Tactic');
      const hadMate =
        evalBefore.mate !== null && ((color === 'w' && evalBefore.mate > 0) || (color === 'b' && evalBefore.mate < 0));
      return {
        headline: hadMate ? `Missed a forced checkmate!` : `Missed opportunity with ${san}.`,
        explanation: hadMate
          ? `You had a forced mate starting with ${bestMoveSan ?? 'a forcing check'}! Instead the game stays alive (${afterEvalText}).`
          : `${bestMoveSan ? `${bestMoveSan} would have seized a big advantage` : 'A sharper shot was available'}${
              bestLineSan.length > 1 ? ` (${bestLineSan.slice(0, 3).join(' ')})` : ''
            }. Position is now ${afterEvalText}.`,
        tags,
      };
    }

    case 'mistake': {
      const reason =
        hangingOwn.length > 0
          ? `This leaves your ${PIECE_NAMES[hangingOwn[0].type]} on ${hangingOwn[0].square} hanging.`
          : evalAfter.mate !== null &&
              ((color === 'w' && evalAfter.mate < 0) || (color === 'b' && evalAfter.mate > 0))
            ? `Allows a forced checkmate in ${Math.abs(evalAfter.mate)}!`
            : punishFirst
              ? `Allows your opponent to strike back with ${punishFirst}.`
              : `Gave away ${(expectedLoss * 100).toFixed(0)}% expected winning chances.`;
      return {
        headline: `${san} is a mistake.`,
        explanation: `${reason}${bestMoveSan ? ` Stronger was ${bestMoveSan} (${beforeEvalText}).` : ''}`,
        tags,
      };
    }

    case 'blunder': {
      tags.push('Turning Point');
      const oppMate =
        evalAfter.mate !== null && ((color === 'w' && evalAfter.mate < 0) || (color === 'b' && evalAfter.mate > 0));
      let reason: string;
      if (oppMate && evalAfter.mate !== null) {
        reason = `Walks into a forced checkmate in ${Math.abs(evalAfter.mate)}!`;
      } else if (hangingOwn.length > 0) {
        reason = `Drops the ${PIECE_NAMES[hangingOwn[0].type]} on ${hangingOwn[0].square}${
          punishFirst ? ` — punished by ${punishFirst}` : ''
        }!`;
      } else if (hangingOpp.length > 0 && piece === 'q') {
        reason = `Misplaces the queen and throws away control (${beforeEvalText} → ${afterEvalText}).`;
      } else {
        reason = `Major swing from ${beforeEvalText} to ${afterEvalText}${
          punishFirst ? ` after ${punishFirst}` : ''
        }.`;
      }
      return {
        headline: `${san} is a blunder.`,
        explanation: `${reason}${bestMoveSan ? ` Playing ${bestMoveSan} would have held the position.` : ''}`,
        tags,
      };
    }
  }
}

function generateImprovementTips(
  moves: AnalyzedMove[],
  color: PieceColor,
  counts: ReviewCounts,
  phases: PhaseAccuracy,
  openingName: string
): ImprovementTip[] {
  const tips: ImprovementTip[] = [];
  const mine = moves.filter((m) => m.color === color);
  const label = color === 'w' ? 'White' : 'Black';

  // 1. Opening phase check
  if (phases.opening !== null && phases.opening < 78) {
    const worstOpening = mine
      .filter((m) => m.phase === 'opening' && m.classification !== 'book')
      .sort((a, b) => b.expectedLoss - a.expectedLoss)[0];
    tips.push({
      id: `${color}-opening`,
      title: 'Sharpen your opening play',
      detail: `${label} averaged ${phases.opening}% in the opening${
        worstOpening ? ` (slipping at ${worstOpening.moveNumber}. ${worstOpening.san})` : ''
      }. Review core plans and king safety before pushing side pawns.`,
      severity: phases.opening < 62 ? 'high' : 'medium',
      category: 'opening',
      targetPly: worstOpening?.ply,
      relatedOpeningId: getRelatedOpeningLesson(openingName),
    });
  }

  // 2. Hanging pieces / blunders
  const blunderList = mine.filter((m) => m.classification === 'blunder');
  if (blunderList.length > 0) {
    const biggest = blunderList.sort((a, b) => b.expectedLoss - a.expectedLoss)[0];
    tips.push({
      id: `${color}-blunders`,
      title: `Eliminate tactical oversights (${blunderList.length} blunder${blunderList.length > 1 ? 's' : ''})`,
      detail: `Biggest swing happened on move ${biggest.moveNumber} (${biggest.san}) where ${
        biggest.bestMoveSan ? `${biggest.bestMoveSan} was best` : 'a safer move was needed'
      }. Before moving, scan checks, captures, and undefended pieces.`,
      severity: 'high',
      category: 'tactics',
      targetPly: biggest.ply,
    });
  }

  // 3. Missed tactical shots
  if (counts.miss > 0) {
    const missMove = mine.find((m) => m.classification === 'miss');
    tips.push({
      id: `${color}-miss`,
      title: `Spot forcing chances (${counts.miss} missed opportunity${counts.miss > 1 ? 'ies' : ''})`,
      detail: `When your opponent errs, slow down and look for forcing checks, captures, and threats.${
        missMove ? ` Revisit move ${missMove.moveNumber} (${missMove.san} vs ${missMove.bestMoveSan ?? 'best'}).` : ''
      }`,
      severity: 'medium',
      category: 'conversion',
      targetPly: missMove?.ply,
    });
  }

  // 4. Castling / king safety check
  const castled = mine.some((m) => m.isCastle);
  if (!castled && mine.length >= 16) {
    tips.push({
      id: `${color}-king`,
      title: 'Castle earlier for king safety',
      detail: `${label} never castled in this game. Connecting the rooks and tucking the king behind pawns sharply reduces tactical blunders.`,
      severity: 'medium',
      category: 'safety',
    });
  }

  // 5. Endgame conversion
  if (phases.endgame !== null && phases.endgame < 72) {
    const worstEnd = mine
      .filter((m) => m.phase === 'endgame')
      .sort((a, b) => b.expectedLoss - a.expectedLoss)[0];
    tips.push({
      id: `${color}-endgame`,
      title: 'Tighten endgame technique',
      detail: `Endgame accuracy dipped to ${phases.endgame}%. Activate your king early and calculate pawn races carefully before trading down.`,
      severity: phases.endgame < 58 ? 'high' : 'medium',
      category: 'endgame',
      targetPly: worstEnd?.ply,
    });
  }

  // 6. Time trouble detection (when Chess.com PGN clocks exist)
  const lowClockMistake = mine.find(
    (m) => m.clockSeconds !== undefined && m.clockSeconds <= 20 && (m.classification === 'blunder' || m.classification === 'mistake')
  );
  if (lowClockMistake) {
    tips.push({
      id: `${color}-time`,
      title: 'Avoid rushing under low time',
      detail: `A key error occurred on move ${lowClockMistake.moveNumber} with only ${Math.round(lowClockMistake.clockSeconds ?? 0)}s left on the clock. Try spending less time on familiar opening moves.`,
      severity: 'medium',
      category: 'time',
      targetPly: lowClockMistake.ply,
    });
  }

  // 7. Highlight positives if player played cleanly!
  if (counts.brilliant > 0 || counts.great > 0) {
    const bestMoment = mine.find((m) => m.classification === 'brilliant') ?? mine.find((m) => m.classification === 'great');
    tips.push({
      id: `${color}-positive`,
      title:
        counts.brilliant > 0
          ? `Outstanding vision: ${counts.brilliant} Brilliant move${counts.brilliant > 1 ? 's' : ''}!`
          : `Strong calculation: ${counts.great} Great find${counts.great > 1 ? 's' : ''}!`,
      detail: bestMoment
        ? `Move ${bestMoment.moveNumber} (${bestMoment.san}) showed real tactical sharpness. Keep trusting concrete calculation!`
        : 'Excellent precision under pressure!',
      severity: 'positive',
      category: 'tactics',
      targetPly: bestMoment?.ply,
    });
  } else if (tips.length === 0) {
    tips.push({
      id: `${color}-solid`,
      title: 'Composed, disciplined chess!',
      detail: `${label} avoided major blunders throughout the game. Try pushing deeper ideas in the opening or calculating one move further in sharp middlegames.`,
      severity: 'positive',
      category: 'conversion',
    });
  }

  return tips.slice(0, 4);
}

export interface ReviewProgress {
  current: number;
  total: number;
  lastMove?: AnalyzedMove;
  positions?: string[];
  movesSoFar?: AnalyzedMove[];
}

export async function runFullGameReview(
  meta: GameMetadata,
  options: {
    depth: number;
    hashMb?: number;
    signal?: AbortSignal;
    onProgress?: (progress: ReviewProgress) => void;
    onEngineReady?: (engineName: string) => void;
  }
): Promise<ReviewedGame> {
  const engine = createReviewEngine();
  try {
    const engineName = await engine.init();
    options.onEngineReady?.(engineName);
    if (options.hashMb) await engine.setHash(options.hashMb);
    await engine.newGame();

    const replay = new Chess();
    replay.loadPgn(meta.pgn, { strict: false });
    const history = replay.history({ verbose: true });

    // Reconstruct every FEN sequentially from start
    const walker = new Chess();
    const initialFen = walker.fen();
    const positions: string[] = [initialFen];
    for (const move of history) {
      walker.move(move);
      positions.push(walker.fen());
    }

    const totalPositions = positions.length;
    const snapshots: EngineSnapshot[] = new Array(totalPositions);

    // Evaluate every position with MultiPV 2 so we detect "Great" (only good move) & exact best lines!
    for (let i = 0; i < totalPositions; i++) {
      if (options.signal?.aborted) {
        throw new DOMException('Review cancelled', 'AbortError');
      }

      const tempChess = new Chess(positions[i]);
      if (tempChess.isGameOver()) {
        let score: EvalScore = { cp: 0, mate: null };
        if (tempChess.isCheckmate()) {
          // Side to move is checkmated; represent terminal score from White's perspective
          score = tempChess.turn() === 'w' ? { cp: -15000, mate: -1 } : { cp: 15000, mate: 1 };
        }
        snapshots[i] = {
          fen: positions[i],
          depth: options.depth,
          bestMove: null,
          ponder: null,
          lines: [
            {
              multipv: 1,
              depth: options.depth,
              seldepth: options.depth,
              score,
              pv: [],
              pvSan: [],
              nps: 0,
              nodes: 0,
              timeMs: 0,
            },
          ],
          isSearching: false,
        };
      } else {
        // Use slightly lighter depth on ultra-long games? No, respect user depth faithfully!
        snapshots[i] = await engine.analyze(positions[i], {
          depth: options.depth,
          multiPv: 2,
        });
      }

      options.onProgress?.({
        current: i + 1,
        total: totalPositions,
        positions,
      });
    }

    // Build full AnalyzedMove list
    const moves: AnalyzedMove[] = [];
    const sansSoFar: string[] = [];
    let prevClassification: MoveClassification | null = null;
    let bestOpeningName = meta.opening || 'Standard Opening';
    let bestOpeningEco = meta.eco || '';

    for (let i = 0; i < history.length; i++) {
      const m = history[i];
      const ply = i + 1;
      const moveNumber = Math.floor(i / 2) + 1;
      const color = m.color as PieceColor;
      const fenBefore = positions[i];
      const fenAfter = positions[i + 1];
      const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
      sansSoFar.push(m.san);

      const snapBefore = snapshots[i];
      const snapAfter = snapshots[i + 1];

      const beforeLine1 = snapBefore.lines[0];
      const beforeLine2 = snapBefore.lines[1];
      const afterLine1 = snapAfter.lines[0];

      const evalBefore: EvalScore = beforeLine1?.score ?? { cp: 0, mate: null };
      const evalAfter: EvalScore = afterLine1?.score ?? { cp: 0, mate: null };

      const expectedBefore = evalToExpectedFor(evalBefore, color);
      const expectedAfter = evalToExpectedFor(evalAfter, color);
      const expectedSecondBest = beforeLine2 ? evalToExpectedFor(beforeLine2.score, color) : null;

      const bestMoveUci = beforeLine1?.pv[0] ?? snapBefore.bestMove ?? null;
      const bestLineUci = beforeLine1?.pv ?? [];
      const bestLineSan = beforeLine1?.pvSan ?? (bestMoveUci ? pvUciToSan(fenBefore, [bestMoveUci], 1) : []);
      const bestMoveSan = bestLineSan[0] ?? null;

      const punishmentLineUci = afterLine1?.pv ?? [];
      const punishmentLineSan = afterLine1?.pvSan ?? [];

      const isEngineBest = bestMoveUci !== null && uci === bestMoveUci;
      const expectedLoss = isEngineBest ? 0 : Math.max(0, expectedBefore - expectedAfter);
      const winPctLoss = expectedLoss * 100;
      const accuracy = winPctLossToAccuracy(winPctLoss);

      const chessBefore = new Chess(fenBefore);
      const legalMovesCount = chessBefore.moves().length;
      const inBook = isBookPrefixMove(sansSoFar);
      const openingMatch = detectOpeningFromMoves(sansSoFar);
      if (openingMatch) {
        bestOpeningName = openingMatch.name;
        bestOpeningEco = openingMatch.eco;
      }

      const chessAfter = new Chess(fenAfter);
      const isCheckmate = chessAfter.isCheckmate();
      const isCheck = chessAfter.isCheck();
      const isCastle = m.flags.includes('k') || m.flags.includes('q');

      const prevMove = i > 0 ? history[i - 1] : null;
      const isSacrifice = isGenuinePieceSacrifice({
        fenAfter,
        playedMovePiece: m.piece as PieceType,
        playedTo: m.to,
        captured: m.captured as PieceType | undefined,
        prevCaptured: Boolean(prevMove?.captured),
        prevTo: prevMove?.to,
        isEngineBest,
        punishmentMoveUci: punishmentLineUci[0] ?? null,
      });

      // Move classification closely following Chess.com CAPS2 Expected Points model!
      let classification: MoveClassification;
      const gapToSecond = expectedSecondBest !== null ? expectedBefore - expectedSecondBest : 0;

      if (legalMovesCount === 1) {
        classification = 'forced';
      } else if (inBook && expectedLoss < 0.08) {
        classification = 'book';
      } else if (
        isSacrifice &&
        ply >= 9 &&
        (isEngineBest || expectedLoss <= 0.015) &&
        expectedAfter >= 0.52 &&
        expectedBefore < 0.88 &&
        !isCheckmate
      ) {
        classification = 'brilliant';
      } else if (
        (isEngineBest || expectedLoss <= 0.022) &&
        ((gapToSecond >= 0.13 && expectedAfter >= 0.48) ||
          (expectedBefore <= 0.38 && expectedAfter >= 0.48)) &&
        !isCheckmate &&
        ply >= 6
      ) {
        classification = 'great';
      } else if (isEngineBest || expectedLoss <= 0.005 || isCheckmate) {
        classification = 'best';
      } else if (expectedLoss <= 0.02) {
        classification = 'excellent';
      } else if (expectedLoss <= 0.05) {
        classification = 'good';
      } else if (expectedLoss <= 0.10) {
        classification = 'inaccuracy';
      } else if (
        expectedBefore >= 0.72 &&
        expectedLoss >= 0.12 &&
        (prevClassification === 'blunder' || prevClassification === 'mistake' || expectedAfter >= 0.38)
      ) {
        classification = 'miss';
      } else if (expectedLoss <= 0.20) {
        classification = 'mistake';
      } else {
        classification = 'blunder';
      }

      prevClassification = classification;

      const phase = detectPhase(ply, fenBefore);
      const { headline, explanation, tags } = buildMoveExplanation({
        color,
        san: m.san,
        piece: m.piece as PieceType,
        from: m.from,
        to: m.to,
        captured: m.captured as PieceType | undefined,
        isCheck,
        isCheckmate,
        isCastle,
        classification,
        evalBefore,
        evalAfter,
        expectedLoss,
        bestMoveSan,
        bestLineSan,
        punishmentLineSan,
        fenBefore,
        fenAfter,
        openingName: openingMatch?.name ?? bestOpeningName,
      });

      moves.push({
        ply,
        moveNumber,
        color,
        san: m.san,
        uci,
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        piece: m.piece as PieceType,
        captured: m.captured as PieceType | undefined,
        isCheck,
        isCheckmate,
        isCastle,
        fenBefore,
        fenAfter,
        evalBefore,
        evalAfter,
        expectedBefore,
        expectedAfter,
        expectedSecondBest,
        expectedLoss,
        winPctLoss,
        accuracy: Number(accuracy.toFixed(1)),
        bestMoveUci,
        bestMoveSan,
        bestLineSan,
        bestLineUci,
        punishmentLineSan,
        punishmentLineUci,
        classification,
        headline,
        explanation,
        openingName: openingMatch?.name,
        phase,
        clockSeconds: meta.clocks?.[ply],
        tags,
      });
    }

    const whiteCounts = emptyCounts();
    const blackCounts = emptyCounts();
    for (const mv of moves) {
      if (mv.color === 'w') whiteCounts[mv.classification]++;
      else blackCounts[mv.classification]++;
    }

    const whiteAccuracy = aggregatePlayerAccuracy(moves, 'w');
    const blackAccuracy = aggregatePlayerAccuracy(moves, 'b');
    const whitePhases = phaseAccuracy(moves, 'w');
    const blackPhases = phaseAccuracy(moves, 'b');

    // Top 5 turning points for instant navigation / Retry Challenge
    const keyMomentPlies = [...moves]
      .filter((m) =>
        ['brilliant', 'great', 'blunder', 'miss', 'mistake'].includes(m.classification)
      )
      .sort((a, b) => {
        const boostA = a.classification === 'brilliant' ? 0.35 : a.classification === 'great' ? 0.25 : 0;
        const boostB = b.classification === 'brilliant' ? 0.35 : b.classification === 'great' ? 0.25 : 0;
        return b.expectedLoss + boostB - (a.expectedLoss + boostA);
      })
      .slice(0, 5)
      .sort((a, b) => a.ply - b.ply)
      .map((m) => m.ply);

    const summary: GameSummary = {
      whiteAccuracy,
      blackAccuracy,
      whiteEstimatedRating: estimateGameRating(whiteAccuracy, meta.blackRating),
      blackEstimatedRating: estimateGameRating(blackAccuracy, meta.whiteRating),
      whiteCounts,
      blackCounts,
      whitePhases,
      blackPhases,
      keyMomentPlies,
      whiteTips: generateImprovementTips(moves, 'w', whiteCounts, whitePhases, bestOpeningName),
      blackTips: generateImprovementTips(moves, 'b', blackCounts, blackPhases, bestOpeningName),
      openingName: bestOpeningName,
      openingEco: bestOpeningEco,
    };

    return {
      meta: {
        ...meta,
        opening: bestOpeningName || meta.opening,
        eco: bestOpeningEco || meta.eco,
      },
      initialFen,
      positions,
      moves,
      summary,
      engineVersion: engineName,
      depth: options.depth,
    };
  } finally {
    engine.terminate();
  }
}

/**
 * Generates plain-English danger coaching when a player makes a wrong move in Openings Lab.
 */
export function explainOpeningDeviation(params: {
  playedSan: string;
  expectedSan: string;
  fenAfter: string;
  userColor: PieceColor;
  evalBefore: EvalScore;
  evalAfter: EvalScore;
  punishmentLineSan: string[];
  punishmentMoveUci: string | null;
}): { headline: string; reason: string; severity: 'critical' | 'danger' | 'inaccuracy' } {
  const {
    playedSan,
    expectedSan,
    fenAfter,
    userColor,
    evalBefore,
    evalAfter,
    punishmentLineSan,
    punishmentMoveUci,
  } = params;

  const expectedLoss = Math.max(0, evalToExpectedFor(evalBefore, userColor) - evalToExpectedFor(evalAfter, userColor));
  const afterEval = formatEval(evalAfter);
  const beforeEval = formatEval(evalBefore);
  const hanging = findHangingPieces(fenAfter, userColor);
  const firstPunish = punishmentLineSan[0];
  const parts = punishmentMoveUci ? uciToParts(punishmentMoveUci) : null;

  const oppMate =
    evalAfter.mate !== null && ((userColor === 'w' && evalAfter.mate < 0) || (userColor === 'b' && evalAfter.mate > 0));

  let severity: 'critical' | 'danger' | 'inaccuracy' = 'inaccuracy';
  if (oppMate || expectedLoss >= 0.16) severity = 'critical';
  else if (expectedLoss >= 0.08) severity = 'danger';

  const headline = oppMate
    ? `${playedSan} allows checkmate in ${Math.abs(evalAfter.mate!)}!`
    : severity === 'critical'
      ? `Danger! ${playedSan} runs into trouble`
      : `${playedSan} loses accuracy — watch out!`;

  const bits: string[] = [];
  if (oppMate) {
    bits.push(`That move leaves your king exposed to a forced checkmate sequence.`);
  } else if (hanging.length > 0) {
    bits.push(
      `Leaving your ${PIECE_NAMES[hanging[0].type]} on ${hanging[0].square} unprotected invites immediate material loss.`
    );
  } else if (firstPunish) {
    bits.push(
      `Your opponent can punish this right away with ${firstPunish}${
        parts ? ` (${parts.from} → ${parts.to})` : ''
      }` + (punishmentLineSan.length > 1 ? `, continuing ${punishmentLineSan.slice(0, 3).join(' ')}.` : '.')
    );
  }

  bits.push(`Evaluation swings from ${beforeEval} to ${afterEval}.`);
  bits.push(`Try ${expectedSan} instead to follow the opening plan safely.`);

  return {
    headline,
    reason: bits.join(' '),
    severity,
  };
}
