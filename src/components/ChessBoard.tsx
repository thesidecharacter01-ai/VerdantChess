import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Move, type Square } from 'chess.js';
import type {
  ArrowColor,
  BoardArrow,
  MoveClassification,
  PieceColor,
  PieceType,
  SquareShockwave,
} from '../types';
import {
  ARROW_HEX,
  CLASSIFICATION_META,
  FILES,
  PIECE_SPRITE_PATH,
  RANKS,
  coordsToSquare,
  getKingSquare,
  squareToCoords,
} from '../lib/boardUtils';
import { soundEngine } from '../lib/sounds';

export interface ChessBoardProps {
  fen: string;
  orientation?: PieceColor;
  interactive?: boolean;
  /** Restrict which side can be picked up ('both' | 'w' | 'b'). */
  movableColor?: 'both' | PieceColor;
  /** Allow kingless pedagogical boards (used in Beginner piece-movement lessons). */
  skipValidation?: boolean;
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  badge?: { square: string; classification: MoveClassification } | null;
  hintSquares?: string[];
  /** Glowing goal stars for Beginner piece-movement and board exploration lessons. */
  targetSquares?: string[];
  /** Soft persistent green overlays for explaining board zones, files, ranks, diagonals. */
  highlightSquares?: string[];
  /** Completed/found squares (shown with checkmark ring in click-squares drills). */
  foundSquares?: string[];
  shockwave?: SquareShockwave | null;
  showCoords?: boolean;
  animatePieces?: boolean;
  shakeTrigger?: number;
  onMove?: (move: { from: string; to: string; promotion?: PieceType }) => boolean | void;
  onSelectPiece?: (square: string | null) => void;
  onSquareClick?: (square: string) => void;
}

interface DragState {
  from: string;
  color: PieceColor;
  type: PieceType;
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  active: boolean; // passed threshold
  squareSize: number;
  hoverSquare: string | null;
}

interface PendingPromo {
  from: string;
  to: string;
  color: PieceColor;
}

interface RenderPiece {
  id: string;
  square: string;
  color: PieceColor;
  type: PieceType;
}

const FALLBACK_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function safeCreateChess(fen: string, skipValidation = false): Chess {
  try {
    return new Chess(fen, skipValidation ? { skipValidation: true } : undefined);
  } catch {
    try {
      return new Chess(fen, { skipValidation: true });
    } catch {
      return new Chess(FALLBACK_START_FEN);
    }
  }
}

function getBoardPieces(fen: string, skipValidation = false): RenderPiece[] {
  const chess = safeCreateChess(fen, skipValidation);
  const result: RenderPiece[] = [];
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      result.push({
        id: `${cell.square}-${cell.color}${cell.type}`,
        square: cell.square,
        color: cell.color,
        type: cell.type,
      });
    }
  }
  return result;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation = 'w',
  interactive = true,
  movableColor = 'both',
  skipValidation = false,
  lastMove = null,
  arrows = [],
  badge = null,
  hintSquares = [],
  targetSquares = [],
  highlightSquares = [],
  foundSquares = [],
  shockwave = null,
  showCoords = true,
  animatePieces = true,
  shakeTrigger = 0,
  onMove,
  onSelectPiece,
  onSquareClick,
}) => {
  const flipped = orientation === 'b';
  const boardRef = useRef<HTMLDivElement | null>(null);
  const dragElRef = useRef<HTMLDivElement | null>(null);
  const dragPhysicsRef = useRef({
    targetX: 0,
    targetY: 0,
    curX: 0,
    curY: 0,
    lastX: 0,
    tilt: 0,
    rafId: 0,
  });

  const [selectedSq, setSelectedSq] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [pendingPromo, setPendingPromo] = useState<PendingPromo | null>(null);
  const [userArrows, setUserArrows] = useState<BoardArrow[]>([]);
  const [userHighlights, setUserHighlights] = useState<Record<string, ArrowColor>>({});
  const [rightDragFrom, setRightDragFrom] = useState<string | null>(null);
  const [landedSq, setLandedSq] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);

  // Track which shockwaves are actively rendering
  const [activeWaves, setActiveWaves] = useState<SquareShockwave[]>([]);
  const lastWaveIdRef = useRef<number>(0);

  // Piece animation map (smooth glide between squares when moves happen via click/arrow keys)
  const prevFenRef = useRef(fen);
  const prevLastMoveRef = useRef<{ from: string; to: string } | null>(lastMove);
  const [skipTransition, setSkipTransition] = useState(false);

  const chess = useMemo(() => safeCreateChess(fen, skipValidation), [fen, skipValidation]);
  const pieces = useMemo(() => getBoardPieces(fen, skipValidation), [fen, skipValidation]);

  const turn = chess.turn() as PieceColor;
  const inCheckSq = useMemo(() => {
    if (skipValidation) return null;
    try {
      return chess.inCheck() ? getKingSquare(fen, turn) : null;
    } catch {
      return null;
    }
  }, [chess, fen, skipValidation, turn]);

  // Clear selection and user drawings when FEN changes significantly
  useEffect(() => {
    if (prevFenRef.current !== fen) {
      prevFenRef.current = fen;
      setSelectedSq(null);
      setPendingPromo(null);
      setUserArrows([]);
      setUserHighlights({});
      if (lastMove && (lastMove.from !== prevLastMoveRef.current?.from || lastMove.to !== prevLastMoveRef.current?.to)) {
        setLandedSq(lastMove.to);
        const timer = window.setTimeout(() => setLandedSq((cur) => (cur === lastMove.to ? null : cur)), 320);
        prevLastMoveRef.current = lastMove;
        return () => window.clearTimeout(timer);
      }
      prevLastMoveRef.current = lastMove;
    }
  }, [fen, lastMove]);

  // Trigger square shockwave whenever a new shockwave prop arrives
  useEffect(() => {
    if (!shockwave || shockwave.id === lastWaveIdRef.current) return;
    lastWaveIdRef.current = shockwave.id;
    setActiveWaves((prev) => [...prev.slice(-3), shockwave]);
    const t = window.setTimeout(() => {
      setActiveWaves((prev) => prev.filter((w) => w.id !== shockwave.id));
    }, 760);
    return () => window.clearTimeout(t);
  }, [shockwave]);

  // Trigger micro-shake (for wrong opening moves / blunders)
  useEffect(() => {
    if (!shakeTrigger) return;
    setIsShaking(true);
    const t = window.setTimeout(() => setIsShaking(false), 360);
    return () => window.clearTimeout(t);
  }, [shakeTrigger]);

  // Compute legal candidate moves for selected OR dragged piece
  const activeSourceSq = drag?.active ? drag.from : selectedSq;
  const legalMoves = useMemo<Move[]>(() => {
    if (!activeSourceSq || !interactive) return [];
    try {
      return chess.moves({ square: activeSourceSq as Square, verbose: true });
    } catch {
      return [];
    }
  }, [activeSourceSq, chess, interactive]);

  const legalTargetMap = useMemo(() => {
    const map = new Map<string, Move[]>();
    for (const m of legalMoves) {
      const existing = map.get(m.to) ?? [];
      existing.push(m);
      map.set(m.to, existing);
    }
    return map;
  }, [legalMoves]);

  const canMovePiece = useCallback(
    (color: PieceColor) => {
      if (!interactive) return false;
      if (color !== turn) return false;
      if (movableColor !== 'both' && color !== movableColor) return false;
      return true;
    },
    [interactive, turn, movableColor]
  );

  const clientPointToSquare = useCallback(
    (clientX: number, clientY: number): string | null => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
      const col = Math.floor((x / rect.width) * 8);
      const row = Math.floor((y / rect.height) * 8);
      return coordsToSquare(col, row, flipped);
    },
    [flipped]
  );

  const executeMove = useCallback(
    (from: string, to: string, viaDrag: boolean) => {
      const candidates = chess.moves({ square: from as Square, verbose: true }).filter((m) => m.to === to);
      if (candidates.length === 0) return false;

      if (candidates.some((m) => m.promotion)) {
        const piece = chess.get(from as Square);
        if (piece) {
          setPendingPromo({ from, to, color: piece.color as PieceColor });
          return true;
        }
      }

      if (viaDrag) {
        setSkipTransition(true);
        requestAnimationFrame(() => setSkipTransition(false));
      }

      setSelectedSq(null);
      onSelectPiece?.(null);
      onMove?.({ from, to });
      return true;
    },
    [chess, onMove, onSelectPiece]
  );

  // Smooth RAF spring loop for the physically lifted dragged piece
  const dragActive = Boolean(drag?.active);
  const dragSquareSize = drag?.squareSize ?? 0;

  useEffect(() => {
    if (!dragActive) {
      if (dragPhysicsRef.current.rafId) {
        cancelAnimationFrame(dragPhysicsRef.current.rafId);
        dragPhysicsRef.current.rafId = 0;
      }
      return;
    }

    const p = dragPhysicsRef.current;
    p.curX = p.targetX;
    p.curY = p.targetY;
    p.lastX = p.targetX;
    p.tilt = 0;

    const tick = () => {
      const dx = p.targetX - p.curX;
      const dy = p.targetY - p.curY;
      // Snappy tactile follow with tiny physical inertia
      p.curX += dx * 0.62;
      p.curY += dy * 0.62;
      const vx = p.curX - p.lastX;
      p.lastX = p.curX;
      const desiredTilt = Math.max(-13, Math.min(13, vx * 0.85));
      p.tilt += (desiredTilt - p.tilt) * 0.3;

      if (dragElRef.current) {
        const size = dragSquareSize;
        const offsetX = p.curX - size * 0.5;
        const offsetY = p.curY - size * 0.64; // lifts slightly above pointer like holding a real piece!
        dragElRef.current.style.transform = `translate3d(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px, 0) scale(1.18) rotate(${p.tilt.toFixed(2)}deg)`;
      }
      p.rafId = requestAnimationFrame(tick);
    };

    p.rafId = requestAnimationFrame(tick);
    return () => {
      if (p.rafId) cancelAnimationFrame(p.rafId);
      p.rafId = 0;
    };
  }, [dragActive, dragSquareSize]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore clicks inside promo picker
    if ((e.target as HTMLElement).closest('.promo-picker')) return;

    const sq = clientPointToSquare(e.clientX, e.clientY);
    if (!sq) return;

    // Right-click starts annotation arrow / square highlight
    if (e.button === 2) {
      setRightDragFrom(sq);
      return;
    }

    if (e.button !== 0) return;

    // Left-click clears user drawings
    if (userArrows.length > 0) setUserArrows([]);
    if (Object.keys(userHighlights).length > 0) setUserHighlights({});

    if (onSquareClick) {
      onSquareClick(sq);
      if (!interactive) return;
    }

    if (!interactive || pendingPromo) return;

    const piece = chess.get(sq as Square);

    // If a piece is already selected and user clicks a legal destination, move there!
    if (selectedSq && selectedSq !== sq && legalTargetMap.has(sq)) {
      executeMove(selectedSq, sq, false);
      return;
    }

    if (piece && canMovePiece(piece.color as PieceColor)) {
      const rect = boardRef.current!.getBoundingClientRect();
      const squareSize = rect.width / 8;
      if (selectedSq !== sq) {
        soundEngine.play('select');
      }
      setSelectedSq(sq);
      onSelectPiece?.(sq);
      dragPhysicsRef.current.targetX = e.clientX;
      dragPhysicsRef.current.targetY = e.clientY;
      setDrag({
        from: sq,
        color: piece.color as PieceColor,
        type: piece.type as PieceType,
        startX: e.clientX,
        startY: e.clientY,
        curX: e.clientX,
        curY: e.clientY,
        active: false,
        squareSize,
        hoverSquare: sq,
      });
      e.currentTarget.setPointerCapture(e.pointerId);
    } else {
      setSelectedSq(null);
      onSelectPiece?.(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    dragPhysicsRef.current.targetX = e.clientX;
    dragPhysicsRef.current.targetY = e.clientY;

    const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    const hoverSquare = clientPointToSquare(e.clientX, e.clientY);

    if (!drag.active && dist >= 5) {
      setDrag((prev) => (prev ? { ...prev, active: true, curX: e.clientX, curY: e.clientY, hoverSquare } : null));
    } else if (drag.active && hoverSquare !== drag.hoverSquare) {
      setDrag((prev) => (prev ? { ...prev, curX: e.clientX, curY: e.clientY, hoverSquare } : null));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const sq = clientPointToSquare(e.clientX, e.clientY);

    // Handle right-click arrow/highlight completion
    if (e.button === 2 && rightDragFrom) {
      const color: ArrowColor = e.shiftKey ? 'amber' : e.altKey ? 'blue' : e.ctrlKey || e.metaKey ? 'red' : 'green';
      if (sq && sq === rightDragFrom) {
        setUserHighlights((prev) => {
          const next = { ...prev };
          if (next[sq] === color) delete next[sq];
          else next[sq] = color;
          return next;
        });
      } else if (sq && sq !== rightDragFrom) {
        setUserArrows((prev) => {
          const idx = prev.findIndex((a) => a.from === rightDragFrom && a.to === sq);
          if (idx >= 0) return prev.filter((_, i) => i !== idx);
          return [...prev, { from: rightDragFrom, to: sq, color }];
        });
      }
      setRightDragFrom(null);
      return;
    }

    if (!drag) return;
    const wasActive = drag.active;
    const from = drag.from;
    setDrag(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }

    if (wasActive && sq && sq !== from) {
      const moved = executeMove(from, sq, true);
      if (!moved) {
        // Invalid drop: keep piece selected? Better: deselect cleanly so user sees board clearly
        setSelectedSq(null);
        onSelectPiece?.(null);
      }
    }
  };

  const handlePromoPick = (promoType: PieceType) => {
    if (!pendingPromo) return;
    const { from, to } = pendingPromo;
    setPendingPromo(null);
    setSelectedSq(null);
    onSelectPiece?.(null);
    onMove?.({ from, to, promotion: promoType });
  };

  const combinedArrows = useMemo(() => [...arrows, ...userArrows], [arrows, userArrows]);

  // Render square background tiles
  const squareTiles = useMemo(() => {
    const tiles: React.ReactNode[] = [];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const sq = coordsToSquare(col, row, flipped)!;
        const isLight = (row + col) % 2 === 0;
        const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
        const isSel = selectedSq === sq;
        const isCheck = inCheckSq === sq;
        const isHint = hintSquares.includes(sq);
        const isTarget = targetSquares.includes(sq);
        const isZoneHighlight = highlightSquares.includes(sq);
        const isFound = foundSquares.includes(sq);
        const candidates = legalTargetMap.get(sq);
        const hasLegal = Boolean(candidates && candidates.length > 0);
        const isCaptureTarget = hasLegal && Boolean(chess.get(sq as Square) || candidates!.some((m) => m.flags.includes('e')));
        const isHover = drag?.active && drag.hoverSquare === sq;
        const hlColor = userHighlights[sq];

        const rankLabel = showCoords && col === 0 ? (flipped ? RANKS[7 - row] : RANKS[row]) : null;
        const fileLabel = showCoords && row === 7 ? (flipped ? FILES[7 - col] : FILES[col]) : null;

        tiles.push(
          <div
            key={sq}
            data-square={sq}
            className={[
              'square',
              isLight ? 'light' : 'dark',
              isLast ? 'last-move' : '',
              isSel ? 'selected' : '',
              isCheck ? 'king-check' : '',
              isHover ? 'drop-hover' : '',
              isHover && !hasLegal && sq !== drag?.from ? 'drop-invalid' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {hlColor && (
              <div
                className="sq-highlight"
                style={{
                  backgroundColor:
                    hlColor === 'red'
                      ? 'rgba(224, 68, 56, 0.48)'
                      : hlColor === 'amber'
                        ? 'rgba(232, 168, 42, 0.46)'
                        : hlColor === 'blue'
                          ? 'rgba(72, 146, 214, 0.45)'
                          : 'rgba(84, 168, 72, 0.42)',
                }}
              />
            )}
            {isZoneHighlight && !isFound && (
              <div className="zone-highlight" />
            )}
            {isTarget && (
              <div className="target-star" aria-hidden="true" />
            )}
            {isHint && <div className="hint-pulse" />}
            {rankLabel && <span className="sq-coord rank">{rankLabel}</span>}
            {fileLabel && <span className="sq-coord file">{fileLabel}</span>}
            {hasLegal && !isCaptureTarget && <span className="candidate-dot" />}
            {hasLegal && isCaptureTarget && <span className="candidate-ring" />}
          </div>
        );
      }
    }
    return tiles;
  }, [
    flipped,
    lastMove,
    selectedSq,
    inCheckSq,
    hintSquares,
    targetSquares,
    highlightSquares,
    foundSquares,
    legalTargetMap,
    chess,
    drag?.active,
    drag?.hoverSquare,
    drag?.from,
    userHighlights,
    showCoords,
  ]);

  const promoCoords = pendingPromo ? squareToCoords(pendingPromo.to, flipped) : null;
  const promoIsTop = promoCoords ? promoCoords.row === 0 : true;

  return (
    <div className={`board-wrap-outer ${isShaking ? 'shake' : ''}`}>
      <div
        ref={boardRef}
        className="chessboard"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        role="application"
        aria-label="Interactive chessboard"
      >
        <div className="squares-grid">{squareTiles}</div>

        {/* Shockwave ripple layer */}
        <div className="shockwave-layer">
          {activeWaves.map((w) => {
            const { col, row } = squareToCoords(w.square, flipped);
            return (
              <div
                key={w.id}
                className={`shockwave-anchor ${w.kind}`}
                style={{ left: `${col * 12.5}%`, top: `${row * 12.5}%` }}
              >
                <span className="shockwave-flash" />
                <span className="shockwave-ring" />
                {(w.kind === 'brilliant' || w.kind === 'great' || w.kind === 'capture' || w.kind === 'check') && (
                  <span className="shockwave-ring secondary" />
                )}
              </div>
            );
          })}
        </div>

        {/* Neo Pieces layer */}
        <div className="pieces-layer">
          {pieces.map((p) => {
            const { col, row } = squareToCoords(p.square, flipped);
            const isLifted = drag?.active && drag.from === p.square;
            const justLanded = landedSq === p.square && !isLifted;
            return (
              <div
                key={p.id}
                className={[
                  'piece-slot',
                  animatePieces && !skipTransition ? 'animate' : '',
                  isLifted ? 'lifted-origin' : '',
                  justLanded ? 'just-landed' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={{
                  transform: `translate3d(${col * 100}%, ${row * 100}%, 0)`,
                }}
              >
                <img
                  src={PIECE_SPRITE_PATH(p.color, p.type)}
                  alt={`${p.color === 'w' ? 'White' : 'Black'} ${p.type}`}
                  className="piece-img"
                  draggable={false}
                />
              </div>
            );
          })}
        </div>

        {/* SVG Tactical & Coaching Arrows */}
        {combinedArrows.length > 0 && (
          <svg className="arrows-layer" viewBox="0 0 800 800">
            <defs>
              {(['green', 'blue', 'amber', 'red', 'cyan'] as ArrowColor[]).map((c) => (
                <marker
                  key={c}
                  id={`arrow-head-${c}`}
                  markerWidth="4.2"
                  markerHeight="4.2"
                  refX="2.8"
                  refY="2.1"
                  orient="auto"
                >
                  <polygon points="0 0, 4.2 2.1, 0 4.2" fill={ARROW_HEX[c]} />
                </marker>
              ))}
            </defs>
            {combinedArrows.map((arrow, idx) => {
              const s = squareToCoords(arrow.from, flipped);
              const e = squareToCoords(arrow.to, flipped);
              const x1 = s.col * 100 + 50;
              const y1 = s.row * 100 + 50;
              const x2 = e.col * 100 + 50;
              const y2 = e.row * 100 + 50;
              const dx = x2 - x1;
              const dy = y2 - y1;
              const len = Math.hypot(dx, dy);
              if (len < 10) return null;
              const ux = dx / len;
              const uy = dy / len;
              const sx = x1 + ux * 18;
              const sy = y1 + uy * 18;
              const ex = x2 - ux * 26;
              const ey = y2 - uy * 26;
              return (
                <line
                  key={`${arrow.from}-${arrow.to}-${arrow.color}-${idx}`}
                  x1={sx}
                  y1={sy}
                  x2={ex}
                  y2={ey}
                  stroke={ARROW_HEX[arrow.color]}
                  strokeWidth="15"
                  strokeLinecap="round"
                  strokeDasharray={arrow.dashed ? '20 14' : undefined}
                  opacity={arrow.opacity ?? 0.88}
                  markerEnd={`url(#arrow-head-${arrow.color})`}
                />
              );
            })}
          </svg>
        )}

        {/* Target Star & Found Check Overlay (sits above pieces for crystal clarity) */}
        {(targetSquares.length > 0 || foundSquares.length > 0) && (
          <div className="square-badge-layer">
            {targetSquares.map((sq) => {
              const { col, row } = squareToCoords(sq, flipped);
              return (
                <div
                  key={`star-${sq}`}
                  className="target-badge-corner"
                  style={{ left: `${col * 12.5}%`, top: `${row * 12.5}%` }}
                  aria-hidden="true"
                >
                  <span>★</span>
                </div>
              );
            })}
            {foundSquares.map((sq) => {
              const { col, row } = squareToCoords(sq, flipped);
              return (
                <div
                  key={`found-${sq}`}
                  className="found-square-badge"
                  style={{ left: `${col * 12.5}%`, top: `${row * 12.5}%`, width: '12.5%', height: '12.5%' }}
                >
                  ✓
                </div>
              );
            })}
          </div>
        )}

        {/* Move Classification Badge on Square */}
        {badge && (() => {
          const { col, row } = squareToCoords(badge.square, flipped);
          const meta = CLASSIFICATION_META[badge.classification];
          return (
            <div className="square-badge-layer">
              <div
                className="square-badge"
                style={{
                  left: `${(col + 1) * 12.5 - 3.1}%`,
                  top: `${row * 12.5 - 0.5}%`,
                  background: meta.color,
                }}
                title={`${meta.label}: ${meta.description}`}
              >
                {meta.short}
              </div>
            </div>
          );
        })()}

        {/* Floating Promotion Picker */}
        {pendingPromo && promoCoords && (
          <div className="promo-overlay" onClick={() => setPendingPromo(null)}>
            <div
              className="promo-picker"
              style={{
                left: `${promoCoords.col * 12.5}%`,
                top: promoIsTop ? '0%' : undefined,
                bottom: !promoIsTop ? '0%' : undefined,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {(['q', 'r', 'b', 'n'] as PieceType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className="promo-option"
                  onClick={() => handlePromoPick(t)}
                  aria-label={`Promote to ${t}`}
                >
                  <img src={PIECE_SPRITE_PATH(pendingPromo.color, t)} alt={t} draggable={false} />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Elevated physical piece following pointer while dragging */}
      {drag?.active && (
        <div
          ref={dragElRef}
          className="floating-drag-piece"
          style={{
            width: `${drag.squareSize}px`,
            height: `${drag.squareSize}px`,
            transform: `translate3d(${drag.curX - drag.squareSize * 0.5}px, ${drag.curY - drag.squareSize * 0.64}px, 0) scale(1.18)`,
          }}
        >
          <span className="drag-shadow" />
          <img src={PIECE_SPRITE_PATH(drag.color, drag.type)} alt="" draggable={false} />
        </div>
      )}
    </div>
  );
};
