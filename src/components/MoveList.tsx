import React, { useEffect, useRef } from 'react';
import type { AnalyzedMove } from '../types';
import { CLASSIFICATION_META } from '../lib/boardUtils';

interface MoveListProps {
  /** Supports either full AnalyzedMove[] (post-review) or raw SAN string[] (pre-review / explore). */
  moves: AnalyzedMove[] | string[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

export const MoveList: React.FC<MoveListProps> = ({ moves, currentPly, onSelectPly }) => {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (activeRef.current) {
      activeRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [currentPly]);

  if (moves.length === 0) {
    return (
      <div style={{ padding: '1.25rem', textAlign: 'center', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
        Moves will appear here once the game begins.
      </div>
    );
  }

  const rows: Array<{
    moveNumber: number;
    white?: AnalyzedMove | { san: string; ply: number };
    black?: AnalyzedMove | { san: string; ply: number };
  }> = [];

  for (let i = 0; i < moves.length; i += 2) {
    const wRaw = moves[i];
    const bRaw = moves[i + 1];
    rows.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: typeof wRaw === 'string' ? { san: wRaw, ply: i + 1 } : wRaw,
      black: bRaw ? (typeof bRaw === 'string' ? { san: bRaw, ply: i + 2 } : bRaw) : undefined,
    });
  }

  const renderChip = (entry?: AnalyzedMove | { san: string; ply: number }) => {
    if (!entry) return <span />;
    const isActive = entry.ply === currentPly;
    const analyzed = 'classification' in entry ? entry : null;
    const meta = analyzed ? CLASSIFICATION_META[analyzed.classification] : null;
    const showDot =
      analyzed &&
      ['brilliant', 'great', 'best', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'].includes(
        analyzed.classification
      );

    return (
      <button
        ref={isActive ? activeRef : undefined}
        type="button"
        className={`move-chip ${isActive ? 'active' : ''}`}
        onClick={() => onSelectPly(entry.ply)}
        title={analyzed ? `${analyzed.san} — ${meta!.label} (${analyzed.accuracy}% accuracy)` : entry.san}
      >
        <span>{entry.san}</span>
        {showDot && meta && (
          <span className="move-dot" style={{ background: meta.color }}>
            {meta.short}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="move-list-scroll">
      {rows.map((row) => (
        <div key={row.moveNumber} className="move-row">
          <span className="move-num">{row.moveNumber}.</span>
          {renderChip(row.white)}
          {renderChip(row.black)}
        </div>
      ))}
    </div>
  );
};
