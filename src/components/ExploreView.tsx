import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  FlipVertical2,
  Loader2,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type {
  BoardArrow,
  EngineSettings,
  EngineSnapshot,
  EvalScore,
  PieceColor,
  PieceType,
  SquareShockwave,
} from '../types';
import { liveEngine } from '../lib/stockfishEngine';
import { detectOpeningFromMoves } from '../lib/openings';
import { formatEval, getCapturedPieces, PIECE_SPRITE_PATH, uciToParts } from '../lib/boardUtils';
import { soundEngine } from '../lib/sounds';
import { ChessBoard } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { MoveList } from './MoveList';

interface ExploreViewProps {
  settings: EngineSettings;
  engineName: string;
  onEngineName: (name: string) => void;
  onBusyChange: (busy: boolean) => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  settings,
  engineName,
  onEngineName,
  onBusyChange,
}) => {
  const [positions, setPositions] = useState<string[]>([new Chess().fen()]);
  const [sans, setSans] = useState<string[]>([]);
  const [lastMoves, setLastMoves] = useState<Array<{ from: string; to: string }>>([]);
  const [ply, setPly] = useState(0);
  const [orientation, setOrientation] = useState<PieceColor>('w');
  const [snapshot, setSnapshot] = useState<EngineSnapshot | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [fenInput, setFenInput] = useState('');
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shockwave, setShockwave] = useState<SquareShockwave | null>(null);
  const waveSeqRef = useRef(0);

  const activeFen = positions[Math.min(ply, positions.length - 1)];
  const activeLastMove = ply > 0 ? lastMoves[ply - 1] ?? null : null;
  const openingMatch = useMemo(() => detectOpeningFromMoves(sans.slice(0, ply)), [sans, ply]);
  const captured = useMemo(() => getCapturedPieces(activeFen), [activeFen]);

  // Run continuous live Stockfish 19 analysis on every position change!
  useEffect(() => {
    let cancelled = false;
    onBusyChange(true);
    setSnapshot(null);

    void liveEngine
      .init()
      .then((name) => {
        if (!cancelled) onEngineName(name);
        return liveEngine.analyze(activeFen, {
          depth: settings.liveDepth,
          multiPv: settings.multiPv,
          onUpdate: (snap) => {
            if (!cancelled && snap.fen === activeFen) {
              setSnapshot(snap);
            }
          },
        });
      })
      .then((snap) => {
        if (!cancelled) {
          setSnapshot(snap);
          onBusyChange(false);
        }
      })
      .catch(() => {
        if (!cancelled) onBusyChange(false);
      });

    return () => {
      cancelled = true;
      liveEngine.stop();
      onBusyChange(false);
    };
  }, [activeFen, onBusyChange, onEngineName, settings.liveDepth, settings.multiPv]);

  const evalScore: EvalScore = snapshot?.lines[0]?.score ?? { cp: 20, mate: null };

  const arrows = useMemo<BoardArrow[]>(() => {
    if (!settings.showArrows || !snapshot?.lines.length) return [];
    const colors: BoardArrow['color'][] = ['green', 'blue', 'amber', 'cyan'];
    return snapshot.lines.slice(0, 3).flatMap((line, i) => {
      const p = line.pv[0] ? uciToParts(line.pv[0]) : null;
      return p ? [{ from: p.from, to: p.to, color: colors[i] ?? 'green', opacity: i === 0 ? 0.9 : 0.52 }] : [];
    });
  }, [settings.showArrows, snapshot]);

  const triggerWave = useCallback((sq: string, kind: SquareShockwave['kind']) => {
    waveSeqRef.current += 1;
    setShockwave({ id: waveSeqRef.current, square: sq, kind });
  }, []);

  const handleMove = useCallback(
    ({ from, to, promotion }: { from: string; to: string; promotion?: PieceType }) => {
      const c = new Chess(activeFen);
      let m;
      try {
        m = c.move({ from, to, promotion });
      } catch {
        return false;
      }
      if (!m) return false;

      if (c.isCheckmate()) soundEngine.play('gameEnd');
      else if (c.inCheck()) soundEngine.play('check');
      else if (m.flags.includes('k') || m.flags.includes('q')) soundEngine.play('castle');
      else if (m.promotion) soundEngine.play('promote');
      else if (m.captured) soundEngine.play('capture');
      else soundEngine.play('move');

      triggerWave(m.to, c.inCheck() ? 'check' : m.captured ? 'capture' : 'normal');

      setPositions((prev) => [...prev.slice(0, ply + 1), c.fen()]);
      setSans((prev) => [...prev.slice(0, ply), m.san]);
      setLastMoves((prev) => [...prev.slice(0, ply), { from: m.from, to: m.to }]);
      setPly((p) => p + 1);
      return true;
    },
    [activeFen, ply, triggerWave]
  );

  const handleReset = () => {
    setPositions([new Chess().fen()]);
    setSans([]);
    setLastMoves([]);
    setPly(0);
    setError(null);
    soundEngine.play('gameStart');
  };

  const handleLoadFenOrPgn = () => {
    const text = fenInput.trim();
    if (!text) return;
    setError(null);
    try {
      // Try FEN first
      if (text.split('/').length === 8 && !text.includes('1.')) {
        const c = new Chess(text);
        setPositions([c.fen()]);
        setSans([]);
        setLastMoves([]);
        setPly(0);
        setShowImport(false);
        setFenInput('');
        return;
      }
      // Otherwise try PGN
      const c = new Chess();
      c.loadPgn(text, { strict: false });
      const verbose = c.history({ verbose: true });
      const w = new Chess();
      const posArr = [w.fen()];
      const sArr: string[] = [];
      const lmArr: Array<{ from: string; to: string }> = [];
      for (const mv of verbose) {
        w.move(mv);
        posArr.push(w.fen());
        sArr.push(mv.san);
        lmArr.push({ from: mv.from, to: mv.to });
      }
      setPositions(posArr);
      setSans(sArr);
      setLastMoves(lmArr);
      setPly(sArr.length);
      setShowImport(false);
      setFenInput('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid FEN or PGN.');
    }
  };

  const handleCopyFen = async () => {
    try {
      await navigator.clipboard.writeText(activeFen);
      setCopyToast('FEN copied!');
      setTimeout(() => setCopyToast(null), 1600);
    } catch {
      setCopyToast('Copy failed');
    }
  };

  const gameState = useMemo(() => {
    const c = new Chess(activeFen);
    if (c.isCheckmate()) return `Checkmate — ${c.turn() === 'w' ? 'Black' : 'White'} wins!`;
    if (c.isStalemate()) return 'Stalemate — Draw';
    if (c.isDraw()) return 'Draw';
    return `${c.turn() === 'w' ? 'White' : 'Black'} to move`;
  }, [activeFen]);

  return (
    <div className="workspace-grid">
      <div className="board-column">
        <div className="board-stage">
          <EvalBar score={evalScore} flipped={orientation === 'b'} />
          <ChessBoard
            fen={activeFen}
            orientation={orientation}
            lastMove={activeLastMove}
            arrows={arrows}
            shockwave={shockwave}
            showCoords={settings.showCoords}
            animatePieces={settings.animatePieces}
            onMove={handleMove}
          />
        </div>

        <div className="board-controls-bar">
          <div className="nav-btns">
            <button type="button" className="icon-btn" onClick={() => setPly((p) => Math.max(0, p - 1))} disabled={ply === 0} title="Undo / Back">
              <ChevronLeft size={18} />
            </button>
            <button type="button" className="icon-btn" onClick={() => setPly((p) => Math.min(sans.length, p + 1))} disabled={ply >= sans.length} title="Forward">
              <ChevronRight size={18} />
            </button>
            <button type="button" className="btn btn-sm" onClick={handleReset}>
              <RotateCcw size={14} /> Reset
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}>
              <FlipVertical2 size={14} /> Flip
            </button>
          </div>

          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <button type="button" className="btn btn-sm" onClick={() => void handleCopyFen()}>
              <Copy size={14} /> {copyToast || 'Copy FEN'}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setShowImport((v) => !v)}>
              <Upload size={14} /> Load FEN/PGN
            </button>
          </div>
        </div>

        {showImport && (
          <div className="card" style={{ padding: '0.85rem', maxWidth: 688, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <textarea
              className="input mono"
              rows={3}
              placeholder="Paste a FEN string or PGN text…"
              value={fenInput}
              onChange={(e) => setFenInput(e.target.value)}
              style={{ fontSize: '0.78rem' }}
            />
            {error && <div style={{ color: 'var(--danger)', fontSize: '0.8rem', fontWeight: 600 }}>{error}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
              <button type="button" className="btn btn-sm" onClick={() => setShowImport(false)}>Cancel</button>
              <button type="button" className="btn btn-sm btn-primary" onClick={handleLoadFenOrPgn}>Load Position</button>
            </div>
          </div>
        )}
      </div>

      <div className="side-panel">
        <div className="card" style={{ padding: '0.95rem 1.05rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Cpu size={17} color="var(--accent)" />
              <span style={{ fontWeight: 800, fontSize: '0.96rem' }}>{engineName}</span>
            </div>
            <span className="pill mono">
              {snapshot?.isSearching && <Loader2 size={12} className="spin" />}
              Depth {snapshot?.depth ?? 0}/{settings.liveDepth}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            <span><strong>{openingMatch?.name || 'Custom / Starting Position'}</strong>{openingMatch?.eco ? ` (${openingMatch.eco})` : ''}</span>
            <span className="pill">{gameState}</span>
          </div>

          {/* Captured Material summary */}
          {(captured.whiteCaptured.length > 0 || captured.blackCaptured.length > 0) && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', padding: '0.35rem 0.6rem', borderRadius: 9, background: 'var(--surface-inset)' }}>
              <span className="captured-row" style={{ marginLeft: 0 }}>
                {captured.whiteCaptured.map((t, i) => <img key={`w${i}`} src={PIECE_SPRITE_PATH('b', t)} alt={t} />)}
                {captured.whiteAdvantage > 0 && <span className="material-adv mono">+{captured.whiteAdvantage}</span>}
              </span>
              <span className="captured-row" style={{ marginLeft: 0 }}>
                {captured.blackCaptured.map((t, i) => <img key={`b${i}`} src={PIECE_SPRITE_PATH('w', t)} alt={t} />)}
                {captured.whiteAdvantage < 0 && <span className="material-adv mono">+{-captured.whiteAdvantage}</span>}
              </span>
            </div>
          )}

          {/* MultiPV Lines */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {snapshot?.lines.length ? (
              snapshot.lines.map((line) => {
                const whitePos = line.score.mate !== null ? line.score.mate > 0 : (line.score.cp ?? 0) >= 0;
                return (
                  <button
                    key={line.multipv}
                    type="button"
                    className="engine-line"
                    onClick={() => {
                      const p = line.pv[0] ? uciToParts(line.pv[0]) : null;
                      if (p) handleMove({ from: p.from, to: p.to, promotion: p.promotion as PieceType | undefined });
                    }}
                  >
                    <span className={`eval-chip ${whitePos ? 'white' : 'black'}`}>{formatEval(line.score)}</span>
                    <span className="mono" style={{ fontSize: '0.78rem', textAlign: 'left', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {line.pvSan.slice(0, 7).join(' ')}
                    </span>
                  </button>
                );
              })
            ) : (
              <div style={{ padding: '0.9rem', textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Calculating candidate lines…
              </div>
            )}
          </div>
        </div>

        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="panel-header">
            <span style={{ fontSize: '0.9rem', fontWeight: 800 }}>Move History</span>
            <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{sans.length} plies</span>
          </div>
          <MoveList moves={sans} currentPly={ply} onSelectPly={(p) => setPly(p)} />
        </div>
      </div>
    </div>
  );
};
