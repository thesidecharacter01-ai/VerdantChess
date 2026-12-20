import React, { useRef } from 'react';
import type { AnalyzedMove } from '../types';
import { CLASSIFICATION_META, evalToExpectedWhite } from '../lib/boardUtils';

interface EvalGraphProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

export const EvalGraph: React.FC<EvalGraphProps> = ({ moves, currentPly, onSelectPly }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = 400;
  const height = 104;

  // Points include ply 0 (start = 0.5) plus every analyzed move's evalAfter
  const points = [
    { ply: 0, y: 0.5, classification: undefined as AnalyzedMove['classification'] | undefined },
    ...moves.map((m) => ({
      ply: m.ply,
      y: evalToExpectedWhite(m.evalAfter),
      classification: m.classification,
    })),
  ];

  const maxPly = Math.max(1, points.length - 1);
  const toX = (ply: number) => (ply / maxPly) * width;
  const toY = (expectedWhite: number) => height - expectedWhite * (height - 12) - 6;

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.ply).toFixed(1)} ${toY(p.y).toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  const handleInteract = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || moves.length === 0) return;
    const rect = svg.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ply = Math.round(frac * moves.length);
    onSelectPly(ply);
  };

  const activePoint = points[Math.min(currentPly, points.length - 1)] ?? points[0];

  return (
    <div className="eval-graph-wrap" title="Click anywhere on the graph to jump to that move">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ width: '100%', height: '100%', display: 'block' }}
        onClick={handleInteract}
      >
        <defs>
          <linearGradient id="evalFillGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(244, 250, 240, 0.96)" />
            <stop offset="100%" stopColor="rgba(218, 232, 212, 0.72)" />
          </linearGradient>
        </defs>
        {/* Dark background for Black winning zone */}
        <rect x="0" y="0" width={width} height={height} fill="#1f3024" />
        {/* White advantage fill */}
        <path d={areaPath} fill="url(#evalFillGrad)" />
        {/* Center equality line */}
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="rgba(84, 168, 72, 0.55)"
          strokeDasharray="4 4"
          strokeWidth="1"
        />
        {/* Crisp eval curve */}
        <path d={linePath} fill="none" stroke="#4eb85f" strokeWidth="2.2" strokeLinejoin="round" />

        {/* Key moment dots */}
        {points.map((p) => {
          if (!p.classification) return null;
          if (!['brilliant', 'great', 'blunder', 'mistake', 'miss'].includes(p.classification)) return null;
          const meta = CLASSIFICATION_META[p.classification];
          return (
            <circle
              key={p.ply}
              cx={toX(p.ply)}
              cy={toY(p.y)}
              r={p.ply === currentPly ? 4.8 : 3.2}
              fill={meta.color}
              stroke="#fff"
              strokeWidth="1.2"
            />
          );
        })}

        {/* Active playhead */}
        <line
          x1={toX(activePoint.ply)}
          y1="0"
          x2={toX(activePoint.ply)}
          y2={height}
          stroke="#2dd4bf"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
};
