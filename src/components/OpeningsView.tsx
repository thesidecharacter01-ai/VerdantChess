import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Compass,
  FlipVertical2,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Undo2,
} from 'lucide-react';
import type {
  BoardArrow,
  EngineSettings,
  EvalScore,
  OpeningLesson,
  OpeningVariation,
  PieceColor,
  PieceType,
  SquareShockwave,
} from '../types';
import { OPENING_LESSONS } from '../lib/openings';
import { explainOpeningDeviation } from '../lib/analysis';
import { liveEngine } from '../lib/stockfishEngine';
import { evalToExpectedFor, formatEval, uciToParts } from '../lib/boardUtils';
import { soundEngine } from '../lib/sounds';
import {
  STORAGE_KEYS,
  clearOpeningsProgress,
  readOpeningsMastered,
  readOpeningsState,
  writeOpeningsMastered,
  writeOpeningsState,
  type SavedOpeningsState,
} from '../lib/storage';
import { ChessBoard } from './ChessBoard';
import { EvalBar } from './EvalBar';

interface OpeningsViewProps {
  settings: EngineSettings;
  initialLessonId?: string | null;
  onBusyChange: (busy: boolean) => void;
}

interface RefutationState {
  playedSan: string;
  fenAfterWrong: string;
  expectedSan: string;
  punishmentUci: string | null;
  punishmentLineSan: string[];
  headline: string;
  reason: string;
  severity: 'critical' | 'danger' | 'inaccuracy' | 'good-alt';
  evalAfter: EvalScore;
  showingPunishment: boolean;
}

export const OpeningsView: React.FC<OpeningsViewProps> = ({
  settings,
  initialLessonId,
  onBusyChange,
}) => {
  const [savedOpeningsState, setSavedOpeningsState] = useState<SavedOpeningsState>(readOpeningsState);
  const [confirmReset, setConfirmReset] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [colorFilter, setColorFilter] = useState<'all' | PieceColor>(() => readOpeningsState().colorFilter);
  const [selectedLessonId, setSelectedLessonId] = useState<string>(() => {
    if (initialLessonId && OPENING_LESSONS.some((l) => l.id === initialLessonId)) return initialLessonId;
    const saved = readOpeningsState().lastLessonId;
    if (saved && OPENING_LESSONS.some((l) => l.id === saved)) return saved;
    return OPENING_LESSONS[0].id;
  });
  const [variationIdx, setVariationIdx] = useState<number>(() => {
    if (initialLessonId) return 0;
    return readOpeningsState().lastVariationIdx;
  });
  const [mode, setMode] = useState<'guided' | 'test'>(() => readOpeningsState().mode);
  const [orientation, setOrientation] = useState<PieceColor>('w');

  // Interactive board progression
  const [stepIndex, setStepIndex] = useState(0); // number of moves already played in line
  const [fen, setFen] = useState(() => new Chess().fen());
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [evalScore, setEvalScore] = useState<EvalScore>({ cp: 20, mate: null });
  const [coachText, setCoachText] = useState<{ title: string; body: string; tone: 'neutral' | 'good' | 'warn' | 'done'; tag?: string }>({
    title: 'Ready to learn',
    body: 'Play the first move right on the board by dragging or clicking a piece!',
    tone: 'neutral',
  });
  const [showHint, setShowHint] = useState(false);
  const [isCheckingWrong, setIsCheckingWrong] = useState(false);
  const [refutation, setRefutation] = useState<RefutationState | null>(null);
  const [wrongCount, setWrongCount] = useState(0);
  const [shockwave, setShockwave] = useState<SquareShockwave | null>(null);
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const waveSeqRef = useRef(0);
  const autoTimerRef = useRef<number | null>(null);

  const [mastered, setMastered] = useState<string[]>(readOpeningsMastered);

  const updateOpeningsState = useCallback(
    (updater: (prev: SavedOpeningsState) => SavedOpeningsState) => {
      setSavedOpeningsState((prev) => {
        const next = updater(prev);
        writeOpeningsState(next);
        return next;
      });
    },
    []
  );

  // Persist user's active opening lesson, variation, filter, and study mode
  useEffect(() => {
    updateOpeningsState((prev) =>
      prev.colorFilter === colorFilter &&
      prev.lastLessonId === selectedLessonId &&
      prev.lastVariationIdx === variationIdx &&
      prev.mode === mode
        ? prev
        : { ...prev, colorFilter, lastLessonId: selectedLessonId, lastVariationIdx: variationIdx, mode }
    );
  }, [colorFilter, selectedLessonId, variationIdx, mode, updateOpeningsState]);

  // Live cross-tab sync for mastered openings & state
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.openingsMastered) {
        setMastered(readOpeningsMastered());
      } else if (e.key === STORAGE_KEYS.openingsState) {
        setSavedOpeningsState(readOpeningsState());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const filteredLessons = useMemo(
    () => OPENING_LESSONS.filter((l) => colorFilter === 'all' || l.color === colorFilter),
    [colorFilter]
  );

  const lesson: OpeningLesson = useMemo(
    () => OPENING_LESSONS.find((l) => l.id === selectedLessonId) ?? OPENING_LESSONS[0],
    [selectedLessonId]
  );

  const variation: OpeningVariation = lesson.variations[Math.min(variationIdx, lesson.variations.length - 1)];
  const isComplete = stepIndex >= variation.steps.length && !refutation;

  useEffect(() => {
    if (initialLessonId && OPENING_LESSONS.some((l) => l.id === initialLessonId)) {
      setSelectedLessonId(initialLessonId);
      setVariationIdx(0);
    }
  }, [initialLessonId]);

  const triggerWave = useCallback((sq: string, kind: SquareShockwave['kind']) => {
    waveSeqRef.current += 1;
    setShockwave({ id: waveSeqRef.current, square: sq, kind });
  }, []);

  // If a lesson was already mastered earlier, also update its button note cleanly on load
  const resetToVariation = useCallback(
    (targetLesson: OpeningLesson, targetVar: OpeningVariation) => {
      if (autoTimerRef.current) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      liveEngine.stop();
      setOrientation(targetLesson.color);
      setRefutation(null);
      setIsCheckingWrong(false);
      setShowHint(false);
      setWrongCount(0);
      setEvalScore({ cp: 20, mate: null });

      const start = new Chess();
      // If learning a Black opening, automatically play White's opening move so user responds immediately!
      if (targetLesson.color === 'b' && targetVar.steps.length > 0) {
        setFen(start.fen());
        setLastMove(null);
        setStepIndex(0);
        setCoachText({
          title: `Learning ${targetLesson.name} (Black)`,
          body: `White opens with ${targetVar.steps[0].san} — your turn to strike back!`,
          tone: 'neutral',
        });
        autoTimerRef.current = window.setTimeout(() => {
          const opp = start.move(targetVar.steps[0].san);
          if (opp) {
            setFen(start.fen());
            setLastMove({ from: opp.from, to: opp.to });
            setStepIndex(1);
            soundEngine.play('move');
            triggerWave(opp.to, 'book');
            setCoachText({
              title: `White played ${opp.san}`,
              body: `${targetVar.steps[0].note} Now find Black’s reply!`,
              tone: 'neutral',
            });
          }
        }, 460);
      } else {
        setFen(start.fen());
        setLastMove(null);
        setStepIndex(0);
        setCoachText({
          title: `Learning ${targetLesson.name} (White)`,
          body: targetLesson.tagline + ' Make White’s opening move on the board!',
          tone: 'neutral',
        });
      }
    },
    [triggerWave]
  );

  // Reset board cleanly whenever lesson or variation changes
  useEffect(() => {
    resetToVariation(lesson, variation);
    return () => {
      if (autoTimerRef.current) window.clearTimeout(autoTimerRef.current);
      liveEngine.stop();
    };
  }, [lesson, variation, resetToVariation]);

  // Expected next move (always user's turn when idle)
  const expectedStep = !isComplete && stepIndex < variation.steps.length ? variation.steps[stepIndex] : null;
  const chessCurrent = useMemo(() => new Chess(fen), [fen]);
  const isUserTurn = !refutation && !isCheckingWrong && !isComplete && chessCurrent.turn() === lesson.color;

  // Compute hint squares & arrows when user clicks Hint or guided step explains last move
  const hintInfo = useMemo<{ squares: string[]; arrows: BoardArrow[] }>(() => {
    if (refutation) {
      const arrows: BoardArrow[] = [];
      if (refutation.punishmentUci && !refutation.showingPunishment) {
        const p = uciToParts(refutation.punishmentUci);
        if (p) arrows.push({ from: p.from, to: p.to, color: 'red' });
      }
      // Also show expected move from pre-wrong position? Only draw red punishment threat while on wrong board!
      return { squares: [], arrows };
    }
    if (showHint && expectedStep && mode === 'guided') {
      const tmp = new Chess(fen);
      try {
        const m = tmp.move(expectedStep.san);
        if (m) {
          return {
            squares: [m.from, m.to],
            arrows: [{ from: m.from, to: m.to, color: 'cyan' }],
          };
        }
      } catch {
        // ignore
      }
    }
    // Show previous step's educational arrows right after a correct book move!
    if (mode === 'guided' && stepIndex > 0 && variation.steps[stepIndex - 1]?.arrows) {
      return { squares: [], arrows: variation.steps[stepIndex - 1].arrows! };
    }
    return { squares: [], arrows: [] };
  }, [refutation, showHint, expectedStep, mode, fen, stepIndex, variation.steps]);

  const markVariationMastered = useCallback(
    (varId: string) => {
      setMastered((prev) => {
        if (prev.includes(varId)) return prev;
        const next = [...prev, varId];
        writeOpeningsMastered(next);
        return next;
      });
      updateOpeningsState((prev) => ({
        ...prev,
        completionsByVariation: {
          ...prev.completionsByVariation,
          [varId]: (prev.completionsByVariation[varId] ?? 0) + 1,
        },
      }));
    },
    [updateOpeningsState]
  );

  // Reconstruct canonical FEN right before stepIndex (used when undoing a wrong move)
  const canonicalFenAt = useCallback(
    (idx: number) => {
      const c = new Chess();
      let lm: { from: string; to: string } | null = null;
      for (let i = 0; i < idx && i < variation.steps.length; i++) {
        const m = c.move(variation.steps[i].san);
        if (m) lm = { from: m.from, to: m.to };
      }
      return { fen: c.fen(), lastMove: lm };
    },
    [variation.steps]
  );

  // Core interactive move handler! Checks book line OR runs Stockfish 19 refutation coach!
  const handleMove = useCallback(
    async ({ from, to, promotion }: { from: string; to: string; promotion?: PieceType }) => {
      if (refutation || isCheckingWrong || isComplete) return false;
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
      const targetStep = variation.steps[stepIndex];

      // 1. User played the exact lesson move!
      if (targetStep && played.san === targetStep.san) {
        setFen(afterFen);
        setLastMove({ from: played.from, to: played.to });
        setShowHint(false);
        setRefutation(null);
        soundEngine.play('correct');
        triggerWave(played.to, 'brilliant');

        const nextIdx = stepIndex + 1;
        setStepIndex(nextIdx);
        updateOpeningsState((prev) => {
          const prevBest = prev.bestStepByVariation[variation.id] ?? 0;
          if (nextIdx <= prevBest) return prev;
          return {
            ...prev,
            bestStepByVariation: { ...prev.bestStepByVariation, [variation.id]: nextIdx },
          };
        });
        setCoachText({
          title: `Nice! ${played.san} is spot on`,
          body: targetStep.note,
          tone: 'good',
          tag: targetStep.ideaTag,
        });

        // Finish variation?
        if (nextIdx >= variation.steps.length) {
          soundEngine.play('gameEnd');
          markVariationMastered(variation.id);
          setCoachText({
            title: `Variation Mastered: ${variation.name}!`,
            body: variation.summary,
            tone: 'done',
          });
          return true;
        }

        // Auto-play opponent's reply smoothly!
        const oppStep = variation.steps[nextIdx];
        autoTimerRef.current = window.setTimeout(() => {
          const replyBoard = new Chess(afterFen);
          const oppMove = replyBoard.move(oppStep.san);
          if (!oppMove) return;
          setFen(replyBoard.fen());
          setLastMove({ from: oppMove.from, to: oppMove.to });
          const afterOppIdx = nextIdx + 1;
          setStepIndex(afterOppIdx);

          if (oppMove.flags.includes('c') || oppMove.flags.includes('e')) soundEngine.play('capture');
          else if (oppMove.flags.includes('k') || oppMove.flags.includes('q')) soundEngine.play('castle');
          else soundEngine.play('move');
          triggerWave(oppMove.to, oppMove.captured ? 'capture' : 'book');

          if (afterOppIdx >= variation.steps.length) {
            soundEngine.play('gameEnd');
            markVariationMastered(variation.id);
            setCoachText({
              title: `Variation Mastered: ${variation.name}!`,
              body: `${oppStep.note} ${variation.summary}`,
              tone: 'done',
            });
          } else {
            setCoachText({
              title: `Opponent replied ${oppMove.san}`,
              body: `${oppStep.note} — Your turn to respond!`,
              tone: 'neutral',
            });
          }
        }, 560);

        return true;
      }

      // 2. User explored a different move! Ask Stockfish 19 whether it's a solid idea or dangerous blunder!
      setFen(afterFen);
      setLastMove({ from: played.from, to: played.to });
      setWrongCount((w) => w + 1);
      setShowHint(false);
      setIsCheckingWrong(true);
      onBusyChange(true);
      soundEngine.play('move');
      triggerWave(played.to, 'normal');

      try {
        const expectedMoveSan = targetStep?.san ?? 'the mainline';
        const depth = Math.min(13, Math.max(10, settings.reviewDepth));
        const beforeSnap = await liveEngine.analyze(beforeFen, { depth, multiPv: 1 });
        const afterSnap = await liveEngine.analyze(afterFen, { depth, multiPv: 1 });

        const evalBefore = beforeSnap.lines[0]?.score ?? { cp: 0, mate: null };
        const evalAfter = afterSnap.lines[0]?.score ?? { cp: 0, mate: null };
        setEvalScore(evalAfter);

        const loss = Math.max(0, evalToExpectedFor(evalBefore, lesson.color) - evalToExpectedFor(evalAfter, lesson.color));
        const punishUci = afterSnap.lines[0]?.pv[0] ?? afterSnap.bestMove ?? null;
        const punishSan = afterSnap.lines[0]?.pvSan ?? [];

        if (loss < 0.055 && !(evalAfter.mate !== null && ((lesson.color === 'w' && evalAfter.mate < 0) || (lesson.color === 'b' && evalAfter.mate > 0)))) {
          soundEngine.play('great');
          triggerWave(played.to, 'great');
          setRefutation({
            playedSan: played.san,
            fenAfterWrong: afterFen,
            expectedSan: expectedMoveSan,
            punishmentUci: punishUci,
            punishmentLineSan: punishSan,
            headline: `${played.san} is a playable alternative!`,
            reason: `Stockfish 19 approves (${formatEval(evalAfter)}) — it only gives up ${(loss * 100).toFixed(0)}% winning chances. Still, the lesson’s main idea is ${expectedMoveSan}.`,
            severity: 'good-alt',
            evalAfter,
            showingPunishment: false,
          });
        } else {
          const explained = explainOpeningDeviation({
            playedSan: played.san,
            expectedSan: expectedMoveSan,
            fenAfter: afterFen,
            userColor: lesson.color,
            evalBefore,
            evalAfter,
            punishmentLineSan: punishSan,
            punishmentMoveUci: punishUci,
          });
          soundEngine.play('wrong');
          triggerWave(played.to, 'warning');
          setShakeTrigger((s) => s + 1);
          setRefutation({
            playedSan: played.san,
            fenAfterWrong: afterFen,
            expectedSan: expectedMoveSan,
            punishmentUci: punishUci,
            punishmentLineSan: punishSan,
            headline: explained.headline,
            reason: explained.reason,
            severity: explained.severity,
            evalAfter,
            showingPunishment: false,
          });
        }
      } catch {
        soundEngine.play('wrong');
        triggerWave(played.to, 'warning');
        setRefutation({
          playedSan: played.san,
          fenAfterWrong: afterFen,
          expectedSan: targetStep?.san ?? 'the mainline',
          punishmentUci: null,
          punishmentLineSan: [],
          headline: `${played.san} leaves the opening plan`,
          reason: `In this lesson we aim for ${targetStep?.san ?? 'the main continuation'} to keep strong central control and piece harmony.`,
          severity: 'danger',
          evalAfter: evalScore,
          showingPunishment: false,
        });
      } finally {
        setIsCheckingWrong(false);
        onBusyChange(false);
      }

      return true;
    },
    [
      evalScore,
      fen,
      isCheckingWrong,
      isComplete,
      lesson.color,
      markVariationMastered,
      onBusyChange,
      refutation,
      settings.reviewDepth,
      stepIndex,
      triggerWave,
      updateOpeningsState,
      variation,
    ]
  );

  const handleShowPunishment = () => {
    if (!refutation?.punishmentUci) return;
    const parts = uciToParts(refutation.punishmentUci);
    if (!parts) return;
    const c = new Chess(refutation.fenAfterWrong);
    try {
      const m = c.move({ from: parts.from, to: parts.to, promotion: parts.promotion as PieceType | undefined });
      if (!m) return;
      setFen(c.fen());
      setLastMove({ from: m.from, to: m.to });
      soundEngine.play(m.captured ? 'capture' : 'check');
      triggerWave(m.to, 'warning');
      setRefutation({ ...refutation, showingPunishment: true });
    } catch {
      // ignore
    }
  };

  const handleUndoWrong = () => {
    const restored = canonicalFenAt(stepIndex);
    setFen(restored.fen);
    setLastMove(restored.lastMove);
    setRefutation(null);
    setEvalScore({ cp: 20, mate: null });
    soundEngine.play('select');
  };

  const handlePlayExpected = () => {
    if (!expectedStep) return;
    const restored = canonicalFenAt(stepIndex);
    const c = new Chess(restored.fen);
    try {
      const m = c.move(expectedStep.san);
      if (m) {
        setRefutation(null);
        setFen(restored.fen);
        void handleMove({ from: m.from, to: m.to, promotion: m.promotion as PieceType | undefined });
      }
    } catch {
      // ignore
    }
  };

  const nextVariation = () => {
    if (variationIdx + 1 < lesson.variations.length) {
      setVariationIdx(variationIdx + 1);
    } else {
      const idx = OPENING_LESSONS.findIndex((l) => l.id === lesson.id);
      const next = OPENING_LESSONS[(idx + 1) % OPENING_LESSONS.length];
      setSelectedLessonId(next.id);
      setVariationIdx(0);
    }
  };

  const progressPct = Math.round((Math.min(stepIndex, variation.steps.length) / Math.max(1, variation.steps.length)) * 100);
  const totalVariations = OPENING_LESSONS.reduce((s, l) => s + l.variations.length, 0);

  return (
    <div className="openings-layout">
      {/* Mobile / Tablet Quick Opening Switcher Bar */}
      <div className="mobile-selector-bar">
        <button
          type="button"
          className="mobile-selector-btn"
          onClick={() => setDrawerOpen((v) => !v)}
          aria-expanded={drawerOpen}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
            <span className={`player-swatch ${lesson.color}`} style={{ width: 26, height: 26, fontSize: '0.85rem' }}>
              {lesson.color === 'w' ? '♔' : '♚'}
            </span>
            <span style={{ display: 'flex', flexDirection: 'column', textAlign: 'left', minWidth: 0 }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {lesson.name} ({lesson.eco})
              </span>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                {mastered.length}/{totalVariations} lines mastered · {lesson.color === 'w' ? 'White' : 'Black'}
              </span>
            </span>
          </span>
          <span className="pill" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)', borderColor: 'transparent', flexShrink: 0 }}>
            {drawerOpen ? 'Close ▲' : 'Openings ▼'}
          </span>
        </button>
      </div>

      {/* Left Repertoire Sidebar (Collapsible on mobile/tablet!) */}
      <aside className={`card sidebar-drawer ${drawerOpen ? 'open' : ''}`} style={{ padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <div>
            <div style={{ fontSize: '0.98rem', fontWeight: 800 }}>Openings Lab</div>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
              {mastered.length} / {totalVariations} lines mastered
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.67rem', color: 'var(--text-muted)', marginTop: 2 }}>
              <span>Saved automatically</span>
              {mastered.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmReset) {
                      setConfirmReset(true);
                      window.setTimeout(() => setConfirmReset(false), 3500);
                      return;
                    }
                    clearOpeningsProgress();
                    setMastered([]);
                    setSavedOpeningsState(readOpeningsState());
                    setConfirmReset(false);
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    padding: 0,
                    color: confirmReset ? 'var(--danger)' : 'var(--text-muted)',
                    fontWeight: 700,
                    textDecoration: 'underline',
                    fontSize: '0.67rem',
                  }}
                >
                  {confirmReset ? 'Confirm reset' : 'Reset'}
                </button>
              )}
            </div>
          </div>
          <Award size={20} color="var(--accent)" />
        </div>

        <div className="subtabs">
          <button type="button" className={`subtab ${colorFilter === 'all' ? 'active' : ''}`} onClick={() => setColorFilter('all')}>
            All (12)
          </button>
          <button type="button" className={`subtab ${colorFilter === 'w' ? 'active' : ''}`} onClick={() => setColorFilter('w')}>
            ♔ White
          </button>
          <button type="button" className={`subtab ${colorFilter === 'b' ? 'active' : ''}`} onClick={() => setColorFilter('b')}>
            ♚ Black
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.26rem', maxHeight: 540, overflowY: 'auto', paddingRight: 2 }}>
          {filteredLessons.map((item) => {
            const doneCount = item.variations.filter((v) => mastered.includes(v.id)).length;
            const active = item.id === lesson.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`opening-list-item ${active ? 'active' : ''}`}
                onClick={() => {
                  setSelectedLessonId(item.id);
                  setVariationIdx(0);
                  setDrawerOpen(false);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.42rem', fontSize: '0.84rem', fontWeight: 800 }}>
                    <span className={`player-swatch ${item.color}`} style={{ width: 20, height: 20, fontSize: '0.74rem' }}>
                      {item.color === 'w' ? '♔' : '♚'}
                    </span>
                    {item.name}
                  </span>
                  {doneCount === item.variations.length && <CheckCircle2 size={15} color="var(--accent)" />}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.71rem', color: 'var(--text-muted)', paddingLeft: 27 }}>
                  <span className="mono">{item.eco}</span>
                  <span>·</span>
                  <span>{item.difficulty}</span>
                  <span>·</span>
                  <span>{item.style}</span>
                  {(() => {
                    const best = Math.max(
                      ...item.variations.map((v) =>
                        mastered.includes(v.id)
                          ? 100
                          : Math.round(((savedOpeningsState.bestStepByVariation[v.id] ?? 0) / Math.max(1, v.steps.length)) * 100)
                      )
                    );
                    return best > 0 && best < 100 ? (
                      <span className="mono" style={{ color: 'var(--accent-strong)', fontWeight: 700 }}>· {best}%</span>
                    ) : null;
                  })()}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Interactive Lesson Area */}
      <div className="workspace-grid" style={{ alignItems: 'start' }}>
        <div className="board-column">
          <div className="board-stage">
            <EvalBar score={evalScore} flipped={orientation === 'b'} />
            <ChessBoard
              fen={fen}
              orientation={orientation}
              movableColor={lesson.color}
              interactive={isUserTurn && !isCheckingWrong && !refutation && !isComplete}
              lastMove={lastMove}
              arrows={hintInfo.arrows}
              hintSquares={hintInfo.squares}
              shockwave={shockwave}
              shakeTrigger={shakeTrigger}
              showCoords={settings.showCoords}
              animatePieces={settings.animatePieces}
              onMove={(m) => {
                void handleMove(m);
              }}
            />
          </div>

          <div className="board-controls-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowHint((h) => !h)}
                disabled={!expectedStep || Boolean(refutation) || mode === 'test'}
              >
                <Lightbulb size={14} /> {showHint ? 'Hide Hint' : 'Hint'}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => resetToVariation(lesson, variation)}>
                <RotateCcw size={14} /> Restart
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}>
                <FlipVertical2 size={14} /> Flip
              </button>
            </div>
            <div className="subtabs" style={{ width: 'auto' }}>
              <button type="button" className={`subtab ${mode === 'guided' ? 'active' : ''}`} onClick={() => setMode('guided')}>
                Guided
              </button>
              <button type="button" className={`subtab ${mode === 'test' ? 'active' : ''}`} onClick={() => { setMode('test'); setShowHint(false); }}>
                Test Me
              </button>
            </div>
          </div>
        </div>

        {/* Right Coach & Lesson Guide */}
        <div className="side-panel">
          <div className="card" style={{ padding: '1rem 1.1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '1.12rem', fontWeight: 800 }}>{lesson.name}</span>
                  <span className="pill mono">{lesson.eco}</span>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Play as <strong>{lesson.color === 'w' ? 'White' : 'Black'}</strong> · {lesson.difficulty} · {lesson.style}
                </div>
              </div>
              {wrongCount > 0 && (
                <span className="pill" style={{ background: 'var(--warning-soft)', color: 'var(--warning)', borderColor: 'transparent' }}>
                  {wrongCount} {wrongCount === 1 ? 'detour' : 'detours'}
                </span>
              )}
            </div>

            {lesson.variations.length > 1 && (
              <div className="subtabs">
                {lesson.variations.map((v, idx) => (
                  <button
                    key={v.id}
                    type="button"
                    className={`subtab ${idx === variationIdx ? 'active' : ''}`}
                    onClick={() => setVariationIdx(idx)}
                  >
                    {mastered.includes(v.id) ? '✓ ' : ''}
                    {v.name.replace(/\s*\(.*?\)/g, '')}
                  </button>
                ))}
              </div>
            )}

            {/* Progress bar */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', fontWeight: 700, marginBottom: 4, color: 'var(--text-secondary)' }}>
                <span>{variation.name}</span>
                <span className="mono">{progressPct}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
            </div>

            {/* Live Stockfish Checking State */}
            {isCheckingWrong && (
              <div className="coach-card" style={{ borderLeftColor: 'var(--info)' }}>
                <div className="coach-title" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Loader2 size={15} className="spin" color="var(--info)" />
                  Stockfish 19 is inspecting your move…
                </div>
                <div className="coach-body">
                  Checking whether this move is a sound alternative or opens a dangerous tactic.
                </div>
              </div>
            )}

            {/* Engine Refutation Alert when user plays off-book! */}
            {refutation && !isCheckingWrong && (
              <div
                className="coach-card"
                style={{
                  borderLeftColor:
                    refutation.severity === 'good-alt'
                      ? 'var(--info)'
                      : refutation.severity === 'critical'
                        ? 'var(--danger)'
                        : 'var(--warning)',
                  background:
                    refutation.severity === 'good-alt'
                      ? 'var(--info-soft)'
                      : refutation.severity === 'critical'
                        ? 'var(--danger-soft)'
                        : 'var(--warning-soft)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  {refutation.severity === 'good-alt' ? (
                    <Compass size={17} color="var(--info)" />
                  ) : refutation.severity === 'critical' ? (
                    <ShieldAlert size={17} color="var(--danger)" />
                  ) : (
                    <AlertTriangle size={17} color="var(--warning)" />
                  )}
                  <div className="coach-title">{refutation.headline}</div>
                </div>
                <div className="coach-body">{refutation.reason}</div>
                {refutation.punishmentLineSan.length > 0 && refutation.severity !== 'good-alt' && (
                  <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--text)', background: 'var(--surface)', padding: '0.4rem 0.6rem', borderRadius: 8, border: '1px solid var(--border)' }}>
                    <strong>Refutation line:</strong> {refutation.punishmentLineSan.slice(0, 4).join(' ')}
                  </div>
                )}
                <div style={{ display: 'flex', gap: '0.42rem', flexWrap: 'wrap', marginTop: 4 }}>
                  <button type="button" className="btn btn-sm btn-primary" onClick={handleUndoWrong}>
                    <Undo2 size={13} /> Undo & Retry
                  </button>
                  {refutation.punishmentUci && !refutation.showingPunishment && refutation.severity !== 'good-alt' && (
                    <button type="button" className="btn btn-sm btn-danger" onClick={handleShowPunishment}>
                      <Play size={12} fill="currentColor" /> See Punishment
                    </button>
                  )}
                  <button type="button" className="btn btn-sm" onClick={handlePlayExpected}>
                    Play {refutation.expectedSan}
                  </button>
                </div>
              </div>
            )}

            {/* Main Teaching Coach Card */}
            {!refutation && !isCheckingWrong && (
              <div
                className="coach-card"
                style={{
                  borderLeftColor:
                    coachText.tone === 'done'
                      ? '#1baca6'
                      : coachText.tone === 'good'
                        ? 'var(--accent)'
                        : 'var(--accent)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                  <span className="coach-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    {coachText.tone === 'done' ? <Sparkles size={16} color="#1baca6" /> : null}
                    {coachText.title}
                  </span>
                  {coachText.tag && (
                    <span className="pill" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)', borderColor: 'transparent', fontSize: '0.68rem' }}>
                      {coachText.tag}
                    </span>
                  )}
                </div>
                <div className="coach-body">{coachText.body}</div>

                {showHint && expectedStep?.hint && mode === 'guided' && (
                  <div style={{ marginTop: 4, fontSize: '0.79rem', fontWeight: 700, color: 'var(--cyan)' }}>
                    Hint: {expectedStep.hint}
                  </div>
                )}

                {isComplete && (
                  <div style={{ display: 'flex', gap: '0.45rem', marginTop: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-sm btn-primary" onClick={nextVariation}>
                      Next Lesson →
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => resetToVariation(lesson, variation)}>
                      <RotateCcw size={13} /> Practice Again
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Line Move Breadcrumbs */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
              {variation.steps.map((s, idx) => {
                const played = idx < stepIndex;
                const current = idx === stepIndex && !isComplete;
                return (
                  <span
                    key={`${idx}-${s.san}`}
                    className="mono"
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: current ? 800 : 600,
                      padding: '0.18rem 0.44rem',
                      borderRadius: 6,
                      background: played ? 'var(--accent-soft)' : current ? 'var(--surface-strong)' : 'var(--surface-inset)',
                      color: played ? 'var(--accent-strong)' : current ? 'var(--text)' : 'var(--text-muted)',
                      border: current ? '1px solid var(--accent)' : '1px solid var(--border)',
                    }}
                  >
                    {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                    {played || (mode === 'guided' && idx === 0 && lesson.color === 'b') ? s.san : current ? '?' : '···'}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Core Plans & Watch-outs */}
          <div className="card" style={{ padding: '0.95rem 1.05rem', display: 'flex', flexDirection: 'column', gap: '0.68rem' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
              Core Strategic Plan
            </div>
            <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.28rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              {lesson.keyIdeas.map((idea) => (
                <li key={idea}>{idea}</li>
              ))}
            </ul>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--danger)', marginTop: 4 }}>
              Danger Zones to Avoid
            </div>
            <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.26rem', fontSize: '0.81rem', color: 'var(--text-secondary)' }}>
              {lesson.dangerZones.map((dz) => (
                <li key={dz}>{dz}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
