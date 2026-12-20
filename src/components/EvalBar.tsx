import React from 'react';
import type { EvalScore } from '../types';
import { evalToBarPercent, formatEval } from '../lib/boardUtils';

interface EvalBarProps {
  score: EvalScore;
  flipped?: boolean;
}

export const EvalBar: React.FC<EvalBarProps> = ({ score, flipped = false }) => {
  const whitePct = evalToBarPercent(score);
  const label = formatEval(score);
  const whiteWinning = score.mate !== null ? score.mate > 0 : (score.cp ?? 0) >= 0;

  return (
    <div className={`eval-bar ${flipped ? 'flipped' : ''}`} title={`Evaluation: ${label}`}>
      <div className="eval-bar-fill" style={{ height: `${whitePct}%` }} />
      <div className="eval-bar-midline" />
      {whiteWinning ? (
        <span className={`eval-bar-label ${flipped ? 'top' : 'bottom'}`} style={{ color: '#16291c' }}>
          {label.replace('+', '')}
        </span>
      ) : (
        <span className={`eval-bar-label ${flipped ? 'bottom' : 'top'}`} style={{ color: '#edf5ec' }}>
          {label.replace('-', '')}
        </span>
      )}
    </div>
  );
};
