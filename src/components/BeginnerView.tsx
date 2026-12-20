import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  GraduationCap,
  Lightbulb,
  Loader2,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Undo2,
} from 'lucide-react';
import type {
  BeginnerLesson,
  BoardArrow,
  EngineSettings,
  PieceColor,
  PieceType,
  SquareShockwave,
} from '../types';
import { BEGINNER_LESSONS, BEGINNER_STAGES } from '../lib/beginnerCurriculum';
import { PIECE_NAMES, evalToExpectedFor, findHangingPieces, formatEval, uciToParts } from '../lib/boardUtils';
import { liveEngine } from '../lib/stockfishEngine';
import { soundEngine } from '../lib/sounds';
import {
  STORAGE_KEYS,
  clearBeginnerProgress,
  readBeginnerCompleted,
  readBeginnerState,
  writeBeginnerCompleted,
  writeBeginnerState,
  type SavedBeginnerState,
} from '../lib/storage';
import { ChessBoard } from './ChessBoard';

interface BeginnerViewProps {
  settings: EngineSettings;
  onBusyChange: (busy: boolean) => void;
  onOpenOpenings: () => void;
}

interface BotWarning {
  playedSan: string;
  fenBefore: string;
  message: string;
  reason: 'hanging' | 'mate' | 'blunder';
}

function reconstructMoveSeqFen(lesson: BeginnerLesson, stepsCompleted: number): {
  fen: string;
  lastMove: { from: string; to: string } | null;
} {
  let curFen = lesson.fen;
  let last: { from: string; to: string } | null = null;
  const targets = lesson.targetSquares ?? [];
  for (let i = 0; i < Math.min(stepsCompleted, targets.length); i++) {
    try {
      const c = new Chess(curFen, { skipValidation: true });
      const mv = c.moves({ verbose: true }).find((m) => m.to === targets[i]);
      if (!mv) break;
      c.move(mv);
      last = { from: mv.from, to: mv.to };
      const parts = c.fen().split(' ');
      parts[1] = 'w';
      curFen = parts.join(' ');
    } catch {
      break;
    }
  }
  return { fen: curFen, lastMove: last };
}

function isLightSquare(sq: string): boolean {
  const file = sq.charCodeAt(0) - 97;
  const rank = parseInt(sq[1], 10) - 1;
  return (file + rank) % 2 === 1;
}

function pickBotMoveUci(
  lines: Array<{ pv: string[]; score: { cp: number | null; mate: number | null } }>,
  allLegalUcis: string[],
  botLevel: 300 | 500 | 700
): string | null {
  if (allLegalUcis.length === 0) return null;
  const blunderChance = botLevel === 300 ? 0.52 : botLevel === 500 ? 0.30 : 0.14;
  if (lines.length === 0 || Math.random() < blunderChance) {
    return allLegalUcis[Math.floor(Math.random() * allLegalUcis.length)];
  }
  const idx = Math.min(
    lines.length - 1,
    botLevel === 300
      ? Math.floor(Math.random() * lines.length)
      : botLevel === 500
        ? Math.floor(Math.random() * Math.min(3, lines.length))
        : Math.random() < 0.7 ? 0 : Math.min(1, lines.length - 1)
  );
  return lines[idx]?.pv[0] ?? lines[0]?.pv[0] ?? allLegalUcis[0];
}

export const BeginnerView: React.FC<BeginnerViewProps> = ({
  settings,
  onBusyChange,
  onOpenOpenings,
}) => {
  const [savedState, setSavedState] = useState<SavedBeginnerState>(readBeginnerState);
  const [completedIds, setCompletedIds] = useState<string[]>(readBeginnerCompleted);
  const [confirmReset, setConfirmReset] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [selectedId, setSelectedId] = useState<string>(() => {
    const state = readBeginnerState();
    if (state.lastLessonId && BEGINNER_LESSONS.some((l) => l.id === state.lastLessonId)) {
      return state.lastLessonId;
    }
    const done = readBeginnerCompleted();
    const firstIncomplete = BEGINNER_LESSONS.find((l) => !done.includes(l.id));
    return firstIncomplete?.id ?? BEGINNER_LESSONS[0].id;
  });

  const savedStateRef = useRef(savedState);
  useEffect(() => {
    savedStateRef.current = savedState;
  }, [savedState]);

  const updateSavedState = useCallback(
    (updater: (prev: SavedBeginnerState) => SavedBeginnerState) => {
      setSavedState((prev) => {
        const next = updater(prev);
        writeBeginnerState(next);
        return next;
      });
    },
    []
  );

  // Sync progress live if user has multiple tabs open
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.beginnerCompleted) {
        setCompletedIds(readBeginnerCompleted());
      } else if (e.key === STORAGE_KEYS.beginnerState) {
        setSavedState(readBeginnerState());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const lesson: BeginnerLesson = useMemo(
    () => BEGINNER_LESSONS.find((l) => l.id === selectedId) ?? BEGINNER_LESSONS[0],
    [selectedId]
  );

  const [fen, setFen] = useState(lesson.fen);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [orientation, setOrientation] = useState<PieceColor>(lesson.orientation ?? 'w');
  const [foundSquares, setFoundSquares] = useState<string[]>([]);
  const [targetIdx, setTargetIdx] = useState(0);
  const [lastClickedInfo, setLastClickedInfo] = useState<string | null>(null);
  const [zoneOverlay, setZoneOverlay] = useState<'none' | 'files' | 'ranks' | 'center' | 'h1'>('center');
  const [showHint, setShowHint] = useState(false);
  const [quizAnswerIdx, setQuizAnswerIdx] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'info' | 'good' | 'warn' | 'done'; title: string; body: string } | null>(null);
  const [isDone, setIsDone] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [shockwave, setShockwave] = useState<SquareShockwave | null>(null);
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const waveSeqRef = useRef(0);

  // Sprout Bot state (hydrated from localStorage!)
  const [botLevel, setBotLevel] = useState<300 | 500 | 700>(() => readBeginnerState().botLevel);
  const [blunderGuard, setBlunderGuard] = useState<boolean>(() => readBeginnerState().blunderGuard);
  const [botThinking, setBotThinking] = useState(false);
  const [botHistory, setBotHistory] = useState<string[]>([]);
  const [botStatus, setBotStatus] = useState<string>('Your turn! Open with e4 or d4 to control the center.');
  const [botWarning, setBotWarning] = useState<BotWarning | null>(null);
  const [botGameOver, setBotGameOver] = useState<'win' | 'loss' | 'draw' | null>(null);
  const botTimerRef = useRef<number | null>(null);

  const selectLessonById = useCallback((id: string) => {
    const target = BEGINNER_LESSONS.find((l) => l.id === id);
    if (!target) return;
    // Update fen & selectedId in the exact same React render batch to avoid stale kingless FEN frames
    setSelectedId(target.id);
    setFen(target.fen);
    setLastMove(null);
    setOrientation(target.orientation ?? 'w');
    setFoundSquares([]);
    setTargetIdx(0);
    setShowHint(false);
    setIsDone(false);
    setDrawerOpen(false);
  }, []);

  const triggerWave = useCallback((sq: string, kind: SquareShockwave['kind']) => {
    waveSeqRef.current += 1;
    setShockwave({ id: waveSeqRef.current, square: sq, kind });
  }, []);

  const markCompleted = useCallback((id: string) => {
    setCompletedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      writeBeginnerCompleted(next);
      return next;
    });
  }, []);

  // Load saved mid-lesson progress cleanly when switching lessons or reopening the site
  const hydrateLesson = useCallback((target: BeginnerLesson) => {
    if (botTimerRef.current) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    liveEngine.stop();
    const s = savedStateRef.current;
    const doneList = readBeginnerCompleted();
    const alreadyDone = doneList.includes(target.id);

    setOrientation(target.orientation ?? 'w');
    setLastClickedInfo(null);
    setZoneOverlay(target.id === 'the-board' ? 'center' : 'none');
    setShowHint(false);
    setQuizAnswerIdx(s.quizAnswersByLesson[target.id] ?? null);
    setIsChecking(false);
    setBotThinking(false);
    setBotWarning(null);
    setBotGameOver(null);

    if (target.kind === 'click-squares') {
      const savedFound = alreadyDone
        ? (target.requiredClickSquares ?? [])
        : (s.foundSquaresByLesson[target.id] ?? []);
      setFen(target.fen);
      setLastMove(null);
      setFoundSquares(savedFound);
      setTargetIdx(0);
      setIsDone(alreadyDone);
      setFeedback(
        alreadyDone
          ? { tone: 'done', title: 'Completed (Saved!)', body: target.successText }
          : savedFound.length > 0
            ? { tone: 'good', title: `Welcome back! (${savedFound.length}/${(target.requiredClickSquares ?? []).length} found)`, body: 'Keep clicking the remaining golden center squares.' }
            : null
      );
    } else if (target.kind === 'move-sequence') {
      const targets = target.targetSquares ?? [];
      const savedStep = alreadyDone ? targets.length : Math.min(targets.length, s.targetIdxByLesson[target.id] ?? 0);
      const rebuilt = reconstructMoveSeqFen(target, savedStep);
      setFen(rebuilt.fen);
      setLastMove(rebuilt.lastMove);
      setFoundSquares([]);
      setTargetIdx(savedStep);
      setIsDone(alreadyDone);
      setFeedback(
        alreadyDone
          ? { tone: 'done', title: 'Completed (Saved!)', body: `${target.successText} Click Restart anytime to practice again.` }
          : savedStep > 0
            ? { tone: 'good', title: `Welcome back! Reach star ${targets[savedStep]}`, body: `${savedStep}/${targets.length} stars saved from your last session.` }
            : null
      );
    } else if (target.kind === 'bot') {
      const hasSavedGame = Boolean(s.botFen && s.botHistory && s.botHistory.length > 0);
      if (hasSavedGame && s.botFen) {
        try {
          const check = new Chess(s.botFen);
          setFen(s.botFen);
          setBotHistory(s.botHistory ?? []);
          setLastMove(s.botLastMove ?? null);
          if (check.isCheckmate()) {
            const won = check.turn() === 'b';
            setBotGameOver(won ? 'win' : 'loss');
            setIsDone(won || alreadyDone);
            setBotStatus(won ? 'CHECKMATE! You defeated Sprout Bot!' : 'Sprout Bot won that game — click Restart to rematch!');
          } else if (check.isDraw() || check.isStalemate()) {
            setBotGameOver('draw');
            setIsDone(alreadyDone);
            setBotStatus('That match ended in a draw — click Restart for a new game!');
          } else {
            setIsDone(alreadyDone);
            setBotStatus(`Welcome back! Resuming move ${Math.floor((s.botHistory?.length ?? 0) / 2) + 1}. Your turn!`);
          }
          setFeedback(null);
          return;
        } catch {
          // fall through to fresh board
        }
      }
      setFen(target.fen);
      setLastMove(null);
      setFoundSquares([]);
      setTargetIdx(0);
      setBotHistory([]);
      setIsDone(alreadyDone);
      setFeedback(null);
      setBotStatus('Your turn! Open with e4 or d4 to control the center.');
    } else {
      // puzzle
      setFen(target.fen);
      setLastMove(null);
      setFoundSquares([]);
      setTargetIdx(0);
      setIsDone(alreadyDone);
      setFeedback(
        alreadyDone
          ? { tone: 'done', title: 'Completed earlier (Saved!)', body: `${target.successText} Click Restart anytime to re-practice.` }
          : null
      );
    }
  }, []);

  const resetLesson = useCallback(
    (target: BeginnerLesson) => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
      liveEngine.stop();
      setFen(target.fen);
      setLastMove(null);
      setOrientation(target.orientation ?? 'w');
      setFoundSquares([]);
      setTargetIdx(0);
      setLastClickedInfo(null);
      setZoneOverlay(target.id === 'the-board' ? 'center' : 'none');
      setShowHint(false);
      setQuizAnswerIdx(null);
      setFeedback(null);
      setIsDone(false);
      setIsChecking(false);
      setBotThinking(false);
      setBotHistory([]);
      setBotWarning(null);
      setBotGameOver(null);
      setBotStatus('Your turn! Open with e4 or d4 to control the center.');

      updateSavedState((prev) => {
        const nextFound = { ...prev.foundSquaresByLesson };
        delete nextFound[target.id];
        const nextTarget = { ...prev.targetIdxByLesson };
        delete nextTarget[target.id];
        const nextQuiz = { ...prev.quizAnswersByLesson };
        delete nextQuiz[target.id];
        return {
          ...prev,
          foundSquaresByLesson: nextFound,
          targetIdxByLesson: nextTarget,
          quizAnswersByLesson: nextQuiz,
          ...(target.kind === 'bot' ? { botFen: undefined, botHistory: undefined, botLastMove: null } : {}),
        };
      });
    },
    [updateSavedState]
  );

  // Remember last visited lesson and hydrate its saved progress
  useEffect(() => {
    updateSavedState((prev) => (prev.lastLessonId === lesson.id ? prev : { ...prev, lastLessonId: lesson.id }));
    hydrateLesson(lesson);
    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
      liveEngine.stop();
    };
  }, [lesson, hydrateLesson, updateSavedState]);

  // Persist bot level & Blunder Guard preferences
  useEffect(() => {
    updateSavedState((prev) =>
      prev.botLevel === botLevel && prev.blunderGuard === blunderGuard
        ? prev
        : { ...prev, botLevel, blunderGuard }
    );
  }, [botLevel, blunderGuard, updateSavedState]);

  // Dynamic Elo estimate meter (0 -> 500+ Elo)
  const totalLessons = BEGINNER_LESSONS.length;
  const totalXp = BEGINNER_LESSONS.reduce((s, l) => s + l.xp, 0);
  const earnedXp = BEGINNER_LESSONS.filter((l) => completedIds.includes(l.id)).reduce((s, l) => s + l.xp, 0);
  const estimatedElo = Math.min(550, Math.round(100 + (earnedXp / Math.max(1, totalXp)) * 420));
  const completionPct = Math.round((completedIds.length / Math.max(1, totalLessons)) * 100);

  // Active highlights & arrows per lesson
  const safeBoardFen = useMemo(() => {
    try {
      new Chess(fen, lesson.skipValidation ? { skipValidation: true } : undefined);
      return fen;
    } catch {
      return lesson.fen;
    }
  }, [fen, lesson.fen, lesson.skipValidation]);
  const zoneHighlightSquares = useMemo(() => {
    if (lesson.kind === 'click-squares') {
      if (zoneOverlay === 'center') return ['d4', 'e4', 'd5', 'e5'];
      if (zoneOverlay === 'files') return ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8'];
      if (zoneOverlay === 'ranks') return ['a4', 'b4', 'c4', 'd4', 'e4', 'f4', 'g4', 'h4'];
      if (zoneOverlay === 'h1') return ['h1'];
    }
    return lesson.highlightSquares ?? [];
  }, [lesson, zoneOverlay]);

  const activeTargetSquares = useMemo(() => {
    if (lesson.kind === 'move-sequence' && lesson.targetSquares && !isDone) {
      const next = lesson.targetSquares[targetIdx];
      return next ? [next] : [];
    }
    return [];
  }, [lesson, targetIdx, isDone]);

  const activeArrows = useMemo<BoardArrow[]>(() => {
    const arr: BoardArrow[] = [];
    if (showHint && lesson.kind === 'puzzle' && lesson.solutionSans?.[0]) {
      try {
        const tmp = new Chess(fen);
        const m = tmp.move(lesson.solutionSans[0]);
        if (m) arr.push({ from: m.from, to: m.to, color: 'cyan' });
      } catch {
        // Ignore transient mismatch while switching lessons
      }
      return arr;
    }
    if (showHint && lesson.kind === 'move-sequence' && activeTargetSquares[0]) {
      try {
        const tmp = new Chess(fen, { skipValidation: true });
        const mv = tmp.moves({ verbose: true }).find((m) => m.to === activeTargetSquares[0]);
        if (mv) arr.push({ from: mv.from, to: mv.to, color: 'cyan' });
      } catch {
        // ignore
      }
      return arr;
    }
    if (!isDone && lesson.arrows) {
      arr.push(...lesson.arrows);
    }
    return arr;
  }, [showHint, lesson, fen, activeTargetSquares, isDone]);

  // Handler for clicking squares in "Meet the Chessboard"
  const handleSquareClick = useCallback(
    (sq: string) => {
      if (lesson.kind !== 'click-squares') return;
      const shade = isLightSquare(sq) ? 'light' : 'dark';
      setLastClickedInfo(`Square ${sq} — ${shade} square (file ${sq[0].toUpperCase()}, rank ${sq[1]})`);
      const required = lesson.requiredClickSquares ?? [];
      if (required.includes(sq)) {
        if (!foundSquares.includes(sq)) {
          const next = [...foundSquares, sq];
          setFoundSquares(next);
          updateSavedState((prev) => ({
            ...prev,
            foundSquaresByLesson: { ...prev.foundSquaresByLesson, [lesson.id]: next },
          }));
          soundEngine.play('correct');
          triggerWave(sq, 'brilliant');
          if (next.length === required.length) {
            setIsDone(true);
            markCompleted(lesson.id);
            soundEngine.play('gameEnd');
            setFeedback({
              tone: 'done',
              title: 'Lesson Complete! (+30 XP)',
              body: lesson.successText,
            });
          } else {
            setFeedback({
              tone: 'good',
              title: `Found ${sq}! (${next.length}/${required.length})`,
              body: `Great! Keep clicking the remaining center squares.`,
            });
          }
        }
      } else {
        soundEngine.play('select');
        triggerWave(sq, 'normal');
      }
    },
    [foundSquares, lesson, markCompleted, triggerWave, updateSavedState]
  );

  // Bot reply helper (plays as Black!)
  const makeSproutBotReply = useCallback(
    async (fenAfterUser: string, historySoFar: string[]) => {
      const checkBoard = new Chess(fenAfterUser);
      if (checkBoard.isGameOver()) {
        if (checkBoard.isCheckmate()) {
          setBotGameOver('win');
          setIsDone(true);
          markCompleted(lesson.id);
          soundEngine.play('gameEnd');
          setBotStatus('CHECKMATE! You defeated Sprout Bot — Welcome to 500+ Elo!');
        } else {
          setBotGameOver('draw');
          setBotStatus('It’s a draw! Great practice — play again for checkmate!');
        }
        return;
      }

      setBotThinking(true);
      onBusyChange(true);
      setBotStatus(`Sprout Bot (~${botLevel}) is thinking…`);
      try {
        const snap = await liveEngine.analyze(fenAfterUser, {
          depth: botLevel === 300 ? 4 : botLevel === 500 ? 5 : 7,
          multiPv: 4,
        });
        const legal = checkBoard.moves({ verbose: true }).map((m) => `${m.from}${m.to}${m.promotion ?? ''}`);
        const pickedUci = pickBotMoveUci(snap.lines, legal, botLevel);
        const parts = pickedUci ? uciToParts(pickedUci) : null;
        if (!parts) return;

        botTimerRef.current = window.setTimeout(() => {
          const b = new Chess(fenAfterUser);
          const mv = b.move({ from: parts.from, to: parts.to, promotion: parts.promotion as PieceType | undefined });
          if (!mv) return;
          const newHistory = [...historySoFar, mv.san];
          const newFen = b.fen();
          setFen(newFen);
          setLastMove({ from: mv.from, to: mv.to });
          setBotHistory(newHistory);
          updateSavedState((prev) => ({
            ...prev,
            botFen: newFen,
            botHistory: newHistory,
            botLastMove: { from: mv.from, to: mv.to },
          }));
          if (b.isCheckmate()) {
            soundEngine.play('blunder');
            setBotGameOver('loss');
            setBotStatus(`Sprout Bot played ${mv.san} — checkmate! Click Restart and try guarding your King!`);
          } else if (b.isDraw() || b.isStalemate()) {
            setBotGameOver('draw');
            setBotStatus(`Game drawn after ${mv.san}!`);
          } else if (b.inCheck()) {
            soundEngine.play('check');
            triggerWave(mv.to, 'check');
            setBotStatus(`Check! Sprout Bot played ${mv.san} — use C–B–M (Capture, Block, or Move)!`);
          } else {
            soundEngine.play(mv.captured ? 'capture' : 'move');
            triggerWave(mv.to, mv.captured ? 'capture' : 'normal');
            setBotStatus(`Sprout Bot played ${mv.san}. Your turn! (Checks → Captures → Threats)`);
          }
          setBotThinking(false);
          onBusyChange(false);
        }, 380);
      } catch {
        setBotThinking(false);
        onBusyChange(false);
      }
    },
    [botLevel, lesson.id, markCompleted, onBusyChange, triggerWave, updateSavedState]
  );

  // Core interactive move handler across all beginner lesson kinds!
  const handleMove = useCallback(
    async ({ from, to, promotion }: { from: string; to: string; promotion?: PieceType }) => {
      if (isChecking || botThinking) return false;

      // 1. PIECE MOVEMENT DRILL (kingless or isolation boards)
      if (lesson.kind === 'move-sequence') {
        const targets = lesson.targetSquares ?? [];
        const expectedSq = targets[targetIdx];
        const c = new Chess(fen, { skipValidation: true });
        let played;
        try {
          played = c.move({ from, to, promotion });
        } catch {
          return false;
        }
        if (!played) return false;

        if (played.to !== expectedSq) {
          soundEngine.play('wrong');
          triggerWave(played.to, 'warning');
          setShakeTrigger((s) => s + 1);
          setFeedback({
            tone: 'warn',
            title: `Almost! Aim for the star on ${expectedSq}`,
            body: `Good legal move, now try moving straight to the glowing golden star on ${expectedSq}!`,
          });
          return false;
        }

        // Valid step! Flip turn back to White so learner keeps piloting the hero piece.
        const parts = c.fen().split(' ');
        parts[1] = 'w';
        const nextFen = parts.join(' ');
        setFen(nextFen);
        setLastMove({ from: played.from, to: played.to });
        setShowHint(false);
        soundEngine.play(played.captured ? 'capture' : 'correct');
        triggerWave(played.to, 'brilliant');

        const nextIdx = targetIdx + 1;
        setTargetIdx(nextIdx);
        updateSavedState((prev) => ({
          ...prev,
          targetIdxByLesson: { ...prev.targetIdxByLesson, [lesson.id]: nextIdx },
        }));
        if (nextIdx >= targets.length) {
          setIsDone(true);
          markCompleted(lesson.id);
          soundEngine.play('gameEnd');
          setFeedback({
            tone: 'done',
            title: `Lesson Complete! (+${lesson.xp} XP)`,
            body: lesson.successText,
          });
        } else {
          setFeedback({
            tone: 'good',
            title: `Nice! Now reach the star on ${targets[nextIdx]}`,
            body: `${nextIdx}/${targets.length} stars cleared — keep going!`,
          });
        }
        return true;
      }

      // 2. GUIDED PUZZLE DRILLS
      if (lesson.kind === 'puzzle') {
        if (isDone) return false;
        const c = new Chess(fen);
        let played;
        try {
          played = c.move({ from, to, promotion });
        } catch {
          return false;
        }
        if (!played) return false;

        const solutions = lesson.solutionSans ?? [];
        const normalizedPlayed = played.san.replace(/[!?]/g, '');
        const isCorrect = solutions.some((s) => s.replace(/[!?]/g, '') === normalizedPlayed) || c.isCheckmate();

        if (isCorrect) {
          setFen(c.fen());
          setLastMove({ from: played.from, to: played.to });
          setShowHint(false);
          setIsDone(true);
          markCompleted(lesson.id);
          soundEngine.play('brilliant');
          triggerWave(played.to, 'brilliant');
          setFeedback({
            tone: 'done',
            title: `Nailed it! ${played.san} (+${lesson.xp} XP)`,
            body: lesson.successText,
          });
          return true;
        }

        // Wrong move feedback! Custom tip first, otherwise Stockfish 19 explanation!
        const customHint = lesson.wrongMoveHints?.[played.san] ?? lesson.wrongMoveHints?.[normalizedPlayed];
        if (c.isStalemate()) {
          soundEngine.play('wrong');
          triggerWave(played.to, 'warning');
          setShakeTrigger((s) => s + 1);
          setFeedback({
            tone: 'warn',
            title: 'Stalemate! That would be a DRAW!',
            body: 'Black’s king is not in check, yet has zero legal moves. Try a move that actually gives CHECK!',
          });
          return false;
        }
        if (customHint) {
          soundEngine.play('wrong');
          triggerWave(played.to, 'warning');
          setShakeTrigger((s) => s + 1);
          setFeedback({ tone: 'warn', title: `Not quite (${played.san})`, body: customHint });
          return false;
        }

        setIsChecking(true);
        soundEngine.play('wrong');
        triggerWave(played.to, 'warning');
        setShakeTrigger((s) => s + 1);
        try {
          const snap = await liveEngine.analyze(c.fen(), { depth: 9, multiPv: 1 });
          const sc = snap.lines[0]?.score;
          const reply = snap.lines[0]?.pvSan[0];
          const msg = reply
            ? `${played.san} allows ${reply}${sc ? ` (eval ${formatEval(sc)})` : ''}. Click Hint if you’d like a clue!`
            : `That wasn’t the best move for this lesson — try again or click Hint!`;
          setFeedback({ tone: 'warn', title: `Try another move!`, body: msg });
        } catch {
          setFeedback({
            tone: 'warn',
            title: `Try again (${played.san})`,
            body: 'Click Hint to see a glowing arrow for the lesson’s goal move!',
          });
        } finally {
          setIsChecking(false);
        }
        return false;
      }

      // 3. SPARRING MATCH vs SPROUT BOT (~500 Elo)
      if (lesson.kind === 'bot') {
        if (botGameOver || botWarning) return false;
        const beforeFen = fen;
        const c = new Chess(beforeFen);
        let played;
        try {
          played = c.move({ from, to, promotion });
        } catch {
          return false;
        }
        if (!played) return false;

        const afterFen = c.fen();
        const nextHistory = [...botHistory, played.san];
        setFen(afterFen);
        setLastMove({ from: played.from, to: played.to });
        setBotHistory(nextHistory);
        updateSavedState((prev) => ({
          ...prev,
          botFen: afterFen,
          botHistory: nextHistory,
          botLastMove: { from: played.from, to: played.to },
        }));

        if (c.isCheckmate()) soundEngine.play('gameEnd');
        else if (c.inCheck()) soundEngine.play('check');
        else if (played.flags.includes('k') || played.flags.includes('q')) soundEngine.play('castle');
        else if (played.captured) soundEngine.play('capture');
        else soundEngine.play('move');
        triggerWave(played.to, c.inCheck() ? 'check' : played.captured ? 'capture' : 'normal');

        // Optional Blunder Guard check!
        if (blunderGuard && !c.isGameOver()) {
          const hanging = findHangingPieces(afterFen, 'w');
          if (hanging.length > 0) {
            const top = hanging[0];
            setBotWarning({
              playedSan: played.san,
              fenBefore: beforeFen,
              reason: 'hanging',
              message: `Careful! ${played.san} leaves your ${PIECE_NAMES[top.type]} on ${top.square} undefended!`,
            });
            soundEngine.play('wrong');
            return true;
          }
          // Also check if user walked into forced mate in 1 or huge blunder via Stockfish!
          try {
            const beforeSnap = await liveEngine.analyze(beforeFen, { depth: 6, multiPv: 1 });
            const afterSnap = await liveEngine.analyze(afterFen, { depth: 6, multiPv: 1 });
            const eb = beforeSnap.lines[0]?.score;
            const ea = afterSnap.lines[0]?.score;
            if (eb && ea) {
              const loss = evalToExpectedFor(eb, 'w') - evalToExpectedFor(ea, 'w');
              if (ea.mate !== null && ea.mate < 0) {
                setBotWarning({
                  playedSan: played.san,
                  fenBefore: beforeFen,
                  reason: 'mate',
                  message: `Danger! ${played.san} allows Sprout Bot to checkmate you in ${Math.abs(ea.mate)}!`,
                });
                soundEngine.play('wrong');
                return true;
              }
              if (loss >= 0.24) {
                const reply = afterSnap.lines[0]?.pvSan[0];
                setBotWarning({
                  playedSan: played.san,
                  fenBefore: beforeFen,
                  reason: 'blunder',
                  message: `Heads up! ${played.san} drops big material${reply ? ` — Black could strike with ${reply}` : ''}.`,
                });
                soundEngine.play('wrong');
                return true;
              }
            }
          } catch {
            // proceed cleanly if engine busy
          }
        }

        void makeSproutBotReply(afterFen, nextHistory);
        return true;
      }

      return false;
    },
    [
      blunderGuard,
      botGameOver,
      botHistory,
      botThinking,
      botWarning,
      fen,
      isChecking,
      isDone,
      lesson,
      makeSproutBotReply,
      markCompleted,
      targetIdx,
      triggerWave,
      updateSavedState,
    ]
  );

  const handleUndoBotWarning = () => {
    if (!botWarning) return;
    const nextHist = botHistory.slice(0, -1);
    setFen(botWarning.fenBefore);
    setBotHistory(nextHist);
    setLastMove(null);
    setBotWarning(null);
    setBotStatus('Smart takeback! Scan for safer squares and try again.');
    updateSavedState((prev) => ({
      ...prev,
      botFen: nextHist.length > 0 ? botWarning.fenBefore : undefined,
      botHistory: nextHist.length > 0 ? nextHist : undefined,
      botLastMove: null,
    }));
    soundEngine.play('select');
  };

  const handleKeepBotMove = () => {
    if (!botWarning) return;
    const f = fen;
    const h = botHistory;
    setBotWarning(null);
    void makeSproutBotReply(f, h);
  };

  const currentIdx = BEGINNER_LESSONS.findIndex((l) => l.id === lesson.id);
  const prevLesson = currentIdx > 0 ? BEGINNER_LESSONS[currentIdx - 1] : null;
  const nextLesson = currentIdx < BEGINNER_LESSONS.length - 1 ? BEGINNER_LESSONS[currentIdx + 1] : null;

  return (
    <div className="openings-layout">
      {/* Mobile / Tablet Quick Lesson Switcher Bar */}
      <div className="mobile-selector-bar">
        <button
          type="button"
          className="mobile-selector-btn"
          onClick={() => setDrawerOpen((v) => !v)}
          aria-expanded={drawerOpen}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
            <span className="beginner-piece-badge">{lesson.pieceBadge}</span>
            <span style={{ display: 'flex', flexDirection: 'column', textAlign: 'left', minWidth: 0 }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {lesson.order}. {lesson.title}
              </span>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                {completedIds.length}/{totalLessons} done · ~{estimatedElo} Elo
              </span>
            </span>
          </span>
          <span className="pill" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)', borderColor: 'transparent', flexShrink: 0 }}>
            {drawerOpen ? 'Close ▲' : 'Lessons ▼'}
          </span>
        </button>
      </div>

      {/* Left Curriculum Roadmap (Collapsible on mobile/tablet!) */}
      <aside className={`card sidebar-drawer ${drawerOpen ? 'open' : ''}`} style={{ padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <GraduationCap size={20} color="var(--accent)" />
              <span style={{ fontWeight: 800, fontSize: '0.98rem' }}>Road to 500 Elo</span>
            </div>
            <span className="pill mono" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)', borderColor: 'transparent' }}>
              ~{estimatedElo} Elo
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${completionPct}%` }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            <span>{completedIds.length} / {totalLessons} lessons done</span>
            <span className="mono">{earnedXp} XP</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
            <span>Progress saved automatically</span>
            {completedIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (!confirmReset) {
                    setConfirmReset(true);
                    window.setTimeout(() => setConfirmReset(false), 3500);
                    return;
                  }
                  clearBeginnerProgress();
                  setCompletedIds([]);
                  setSavedState(readBeginnerState());
                  setConfirmReset(false);
                  resetLesson(lesson);
                }}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: 0,
                  color: confirmReset ? 'var(--danger)' : 'var(--text-muted)',
                  fontWeight: 700,
                  textDecoration: 'underline',
                  fontSize: '0.68rem',
                }}
              >
                {confirmReset ? 'Click again to reset' : 'Reset'}
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', maxHeight: 580, overflowY: 'auto', paddingRight: 3 }}>
          {BEGINNER_STAGES.map((stage) => {
            const stageLessons = BEGINNER_LESSONS.filter((l) => l.stage === stage.id);
            return (
              <div key={stage.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.24rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.2rem 0.25rem' }}>
                  <span style={{ fontSize: '0.73rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>
                    {stage.title}
                  </span>
                  <span className="mono" style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>{stage.elo}</span>
                </div>
                {stageLessons.map((item) => {
                  const done = completedIds.includes(item.id);
                  const active = item.id === lesson.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`opening-list-item ${active ? 'active' : ''}`}
                      style={{ padding: '0.5rem 0.65rem' }}
                      onClick={() => selectLessonById(item.id)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.46rem', fontSize: '0.8rem', fontWeight: 700, minWidth: 0 }}>
                          <span className="beginner-piece-badge">{item.pieceBadge}</span>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                        </span>
                        {done && <CheckCircle2 size={14} color="var(--accent)" style={{ flexShrink: 0 }} />}
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </aside>

      {/* Main Interactive Lesson Area */}
      <div className="workspace-grid">
        <div className="board-column">
          <div className="board-stage" style={{ maxWidth: 640, margin: '0 auto', width: '100%' }}>
            <ChessBoard
              fen={safeBoardFen}
              orientation={orientation}
              skipValidation={lesson.skipValidation}
              interactive={lesson.kind !== 'click-squares' && !botThinking && !botWarning && !botGameOver}
              movableColor={lesson.movableColor ?? 'w'}
              lastMove={lastMove}
              arrows={activeArrows}
              targetSquares={activeTargetSquares}
              highlightSquares={zoneHighlightSquares}
              foundSquares={foundSquares}
              shockwave={shockwave}
              shakeTrigger={shakeTrigger}
              showCoords={true}
              animatePieces={settings.animatePieces}
              onSquareClick={lesson.kind === 'click-squares' ? handleSquareClick : undefined}
              onMove={(m) => {
                void handleMove(m);
              }}
            />
          </div>

          <div className="board-controls-bar" style={{ maxWidth: 640 }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {lesson.kind !== 'click-squares' && lesson.kind !== 'bot' && (
                <button type="button" className="btn btn-sm" onClick={() => setShowHint((h) => !h)}>
                  <Lightbulb size={14} /> {showHint ? 'Hide Hint' : 'Hint'}
                </button>
              )}
              <button type="button" className="btn btn-sm" onClick={() => resetLesson(lesson)}>
                <RotateCcw size={14} /> Restart
              </button>
              {prevLesson && (
                <button type="button" className="btn btn-sm" onClick={() => selectLessonById(prevLesson.id)}>
                  <ArrowLeft size={14} /> Prev
                </button>
              )}
            </div>
            {nextLesson ? (
              <button type="button" className={`btn btn-sm ${isDone ? 'btn-primary' : ''}`} onClick={() => selectLessonById(nextLesson.id)}>
                Next Lesson <ArrowRight size={14} />
              </button>
            ) : (
              <button type="button" className="btn btn-sm btn-primary" onClick={onOpenOpenings}>
                Explore Openings →
              </button>
            )}
          </div>

          {/* Interactive Board Explorer buttons for Lesson 1 */}
          {lesson.kind === 'click-squares' && (
            <div className="card" style={{ padding: '0.75rem 0.95rem', maxWidth: 640, margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.45rem' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Highlight Board Zones:
                </span>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  {(
                    [
                      ['center', 'Center (d4–e5)'],
                      ['files', 'File (e-column)'],
                      ['ranks', 'Rank (4th row)'],
                      ['h1', 'Corner h1 (Light!)'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`btn btn-sm ${zoneOverlay === key ? 'btn-primary' : ''}`}
                      onClick={() => setZoneOverlay(zoneOverlay === key ? 'none' : key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {lastClickedInfo && (
                <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent-strong)', fontWeight: 700 }}>
                  {lastClickedInfo}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Friendly Coach Panel */}
        <div className="side-panel">
          <div className="card" style={{ padding: '1.05rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.82rem' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.6rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '1.14rem', fontWeight: 800 }}>{lesson.title}</span>
                  {completedIds.includes(lesson.id) && (
                    <span className="pill" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)', borderColor: 'transparent' }}>
                      ✓ Done
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  {lesson.subtitle} · <span className="mono">{lesson.eloRange}</span> · +{lesson.xp} XP
                </div>
              </div>
              <span className="beginner-hero-badge">{lesson.pieceBadge}</span>
            </div>

            <p style={{ margin: 0, fontSize: '0.87rem', color: 'var(--text-secondary)', lineHeight: 1.56 }}>
              {lesson.intro}
            </p>

            {/* Goal Callout */}
            <div className="coach-card" style={{ borderLeftColor: isDone ? '#1baca6' : 'var(--accent)' }}>
              <div className="coach-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                {isDone ? <Trophy size={16} color="#1baca6" /> : <Sparkles size={15} color="var(--accent)" />}
                {isDone ? 'Mission Accomplished!' : 'Your Challenge'}
              </div>
              <div className="coach-body">{lesson.howToWin}</div>
            </div>

            {/* Bot Controls */}
            {lesson.kind === 'bot' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Bot size={15} color="var(--accent)" /> Bot Strength
                  </span>
                  <div className="subtabs" style={{ width: 'auto' }}>
                    {([300, 500, 700] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        className={`subtab ${botLevel === lvl ? 'active' : ''}`}
                        onClick={() => setBotLevel(lvl)}
                        style={{ padding: '0.28rem 0.58rem', fontSize: '0.75rem' }}
                      >
                        {lvl} Elo
                      </button>
                    ))}
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', fontWeight: 700, padding: '0.5rem 0.72rem', borderRadius: 10, background: 'var(--surface-inset)', border: '1px solid var(--border)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={blunderGuard}
                    onChange={(e) => setBlunderGuard(e.target.checked)}
                    style={{ accentColor: 'var(--accent)', width: 15, height: 15 }}
                  />
                  <Shield size={14} color="var(--accent)" />
                  Blunder Guard (warn me before losing a piece!)
                </label>

                <div className="coach-card" style={{ borderLeftColor: botGameOver === 'win' ? '#1baca6' : botGameOver === 'loss' ? 'var(--danger)' : 'var(--info)' }}>
                  <div className="coach-body" style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                    {botThinking && <Loader2 size={14} className="spin" />}
                    {botStatus}
                  </div>
                </div>

                {botWarning && (
                  <div className="coach-card" style={{ borderLeftColor: 'var(--warning)', background: 'var(--warning-soft)' }}>
                    <div className="coach-title">Sprout Coach Warning</div>
                    <div className="coach-body">{botWarning.message}</div>
                    <div style={{ display: 'flex', gap: '0.45rem', marginTop: 4 }}>
                      <button type="button" className="btn btn-sm btn-primary" onClick={handleUndoBotWarning}>
                        <Undo2 size={13} /> Undo & Fix
                      </button>
                      <button type="button" className="btn btn-sm" onClick={handleKeepBotMove}>
                        Play Anyway
                      </button>
                    </div>
                  </div>
                )}

                {botHistory.length > 0 && (
                  <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)', padding: '0.45rem 0.65rem', borderRadius: 9, background: 'var(--surface-inset)', maxHeight: 80, overflowY: 'auto' }}>
                    {botHistory.map((m, i) => (i % 2 === 0 ? `${Math.floor(i / 2) + 1}.${m} ` : `${m}  `)).join('')}
                  </div>
                )}
              </div>
            )}

            {/* Live Check/Feedback Banner */}
            {isChecking && (
              <div className="coach-card" style={{ borderLeftColor: 'var(--info)' }}>
                <div className="coach-body" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Loader2 size={14} className="spin" /> Checking your move with Stockfish 19…
                </div>
              </div>
            )}

            {feedback && !isChecking && (
              <div
                className="coach-card"
                style={{
                  borderLeftColor:
                    feedback.tone === 'done'
                      ? '#1baca6'
                      : feedback.tone === 'good'
                        ? 'var(--accent)'
                        : feedback.tone === 'warn'
                          ? 'var(--warning)'
                          : 'var(--info)',
                  background:
                    feedback.tone === 'warn'
                      ? 'var(--warning-soft)'
                      : feedback.tone === 'done'
                        ? 'var(--cyan-soft)'
                        : 'var(--accent-soft)',
                }}
              >
                <div className="coach-title">{feedback.title}</div>
                <div className="coach-body">{feedback.body}</div>
                {feedback.tone === 'done' && (
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: 4 }}>
                    {nextLesson && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => selectLessonById(nextLesson.id)}
                      >
                        Next: {nextLesson.title} →
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => resetLesson(lesson)}
                    >
                      <RotateCcw size={13} /> Practice Again
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Optional Quick Quiz */}
            {lesson.quickQuiz && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.72rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 800 }}>Quick Check: {lesson.quickQuiz.question}</div>
                {lesson.quickQuiz.options.map((opt, idx) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setQuizAnswerIdx(idx);
                      updateSavedState((prev) => ({
                        ...prev,
                        quizAnswersByLesson: { ...prev.quizAnswersByLesson, [lesson.id]: idx },
                      }));
                      soundEngine.play(opt.correct ? 'correct' : 'wrong');
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '0.52rem 0.72rem',
                      borderRadius: 10,
                      border: `1px solid ${quizAnswerIdx === idx ? (opt.correct ? 'var(--accent)' : 'var(--danger)') : 'var(--border)'}`,
                      background: quizAnswerIdx === idx ? (opt.correct ? 'var(--accent-soft)' : 'var(--danger-soft)') : 'var(--surface-inset)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                    }}
                  >
                    {opt.label}
                    {quizAnswerIdx === idx && (
                      <span style={{ display: 'block', marginTop: 3, fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
                        {opt.feedback}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Beginner Golden Tips Card */}
          <div className="card" style={{ padding: '0.95rem 1.05rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--accent-strong)' }}>
              Key Tips to Reach 500 Elo
            </div>
            <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.32rem', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.48 }}>
              {lesson.tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border)', paddingTop: '0.5rem', marginTop: '0.15rem' }}>
              Piece Value Cheat Sheet: <strong>♙ 1 · ♘ 3 · ♗ 3 · ♖ 5 · ♕ 9 · ♔ ∞</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
