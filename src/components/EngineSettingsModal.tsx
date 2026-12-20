import React from 'react';
import { Cpu, Info, X } from 'lucide-react';
import type { EngineSettings } from '../types';

interface EngineSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  engineName: string;
  settings: EngineSettings;
  onChange: (next: EngineSettings) => void;
}

export const EngineSettingsModal: React.FC<EngineSettingsModalProps> = ({
  isOpen,
  onClose,
  engineName,
  settings,
  onChange,
}) => {
  if (!isOpen) return null;

  const update = <K extends keyof EngineSettings>(key: K, value: EngineSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ width: 'min(520px, 100%)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Engine and board settings"
      >
        <div className="panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Cpu size={19} color="var(--accent)" />
            <div>
              <div style={{ fontSize: '1rem', fontWeight: 800 }}>Engine & Board Settings</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Running live in-browser WebAssembly
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem' }}>
          {/* Exact active engine info */}
          <div
            style={{
              padding: '0.8rem 0.95rem',
              borderRadius: 13,
              background: 'var(--accent-soft)',
              border: '1px solid var(--border-strong)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.28rem',
            }}
          >
            <div style={{ fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--accent-strong)' }}>
              Active Engine Build
            </div>
            <div className="mono" style={{ fontSize: '0.9rem', fontWeight: 700 }}>
              {engineName} (Lite NNUE WASM · 1.8 MB)
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', display: 'flex', gap: '0.4rem', alignItems: 'flex-start', marginTop: 2 }}>
              <Info size={14} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                Matches the modern <strong>Stockfish 19 NNUE</strong> engine generation powering Chess.com’s analysis. Exact server-side CAPS2 weights and proprietary depth differ slightly on edge cases — increase depth below for even deeper local precision.
              </span>
            </div>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', fontWeight: 700 }}>
              <span>Game Review Depth</span>
              <span className="mono" style={{ color: 'var(--accent-strong)' }}>Depth {settings.reviewDepth}</span>
            </div>
            <input
              type="range"
              min={8}
              max={18}
              step={1}
              value={settings.reviewDepth}
              onChange={(e) => update('reviewDepth', parseInt(e.target.value, 10))}
              style={{ accentColor: 'var(--accent)' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              <span>Fast (8)</span>
              <span>Balanced (12–13)</span>
              <span>Deep (18)</span>
            </div>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', fontWeight: 700 }}>
              <span>Live Analysis & What-If Depth</span>
              <span className="mono" style={{ color: 'var(--accent-strong)' }}>Depth {settings.liveDepth}</span>
            </div>
            <input
              type="range"
              min={10}
              max={22}
              step={1}
              value={settings.liveDepth}
              onChange={(e) => update('liveDepth', parseInt(e.target.value, 10))}
              style={{ accentColor: 'var(--accent)' }}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', fontWeight: 700 }}>
              <span>Candidate Lines (MultiPV)</span>
              <span className="mono" style={{ color: 'var(--accent-strong)' }}>{settings.multiPv} lines</span>
            </div>
            <input
              type="range"
              min={1}
              max={4}
              step={1}
              value={settings.multiPv}
              onChange={(e) => update('multiPv', parseInt(e.target.value, 10))}
              style={{ accentColor: 'var(--accent)' }}
            />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            {(
              [
                ['showCoords', 'Board Coordinates'],
                ['showArrows', 'Best-Move Arrows'],
                ['showThreat', 'Threat Arrows'],
                ['animatePieces', 'Piece Glide Animation'],
                ['soundEnabled', 'Wooden Board Sounds'],
              ] as Array<[keyof EngineSettings, string]>
            ).map(([key, label]) => (
              <label
                key={key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.52rem',
                  padding: '0.55rem 0.72rem',
                  borderRadius: 10,
                  background: 'var(--surface-inset)',
                  border: '1px solid var(--border)',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={Boolean(settings[key])}
                  onChange={(e) => update(key, e.target.checked as EngineSettings[typeof key])}
                  style={{ accentColor: 'var(--accent)', width: 15, height: 15 }}
                />
                {label}
              </label>
            ))}
          </div>

          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border)', paddingTop: '0.7rem' }}>
            Neo-inspired vector chess pieces: <strong>Kaneo</strong> by Kadagaden (CC-BY-4.0). Engine: <strong>Stockfish 19</strong> via <code>nmrugg/stockfish.js</code> (GPL-3.0). Board audio synthesized in-browser via Web Audio API.
          </div>
        </div>
      </div>
    </div>
  );
};
