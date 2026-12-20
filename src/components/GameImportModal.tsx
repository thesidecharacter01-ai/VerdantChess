import React, { useState } from 'react';
import {
  Clock,
  FileText,
  Globe,
  Loader2,
  Search,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { ChessComGameItem, GameMetadata } from '../types';
import {
  type ArchiveEntry,
  chessComGameToMetadata,
  estimateMoveCountFromPgn,
  extractOpeningFromEcoUrl,
  fetchGamesForArchive,
  fetchLastNGames,
  formatChessComResultLabel,
  parsePgnToMetadata,
} from '../lib/chessComApi';
import { getSampleGames } from '../lib/sampleGames';

interface GameImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectGame: (meta: GameMetadata, autoStartReview: boolean, perspective?: 'w' | 'b') => void;
}

type ImportTab = 'chesscom' | 'pgn' | 'samples';

export const GameImportModal: React.FC<GameImportModalProps> = ({
  isOpen,
  onClose,
  onSelectGame,
}) => {
  const [tab, setTab] = useState<ImportTab>('chesscom');
  const [username, setUsername] = useState('');
  const [archives, setArchives] = useState<ArchiveEntry[]>([]);
  const [selectedArchive, setSelectedArchive] = useState('last-50');
  const [games, setGames] = useState<ChessComGameItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pgnInput, setPgnInput] = useState('');
  const [lookedUpUser, setLookedUpUser] = useState('');
  const [timeFilter, setTimeFilter] = useState<'all' | 'bullet' | 'blitz' | 'rapid' | 'daily'>('all');

  if (!isOpen) return null;

  const sampleGames = getSampleGames();

  const handleLookup = async (nameOverride?: string) => {
    const target = (nameOverride ?? username).trim();
    if (!target) {
      setError('Enter a Chess.com username to fetch their last 50 games.');
      return;
    }
    setLoading(true);
    setError(null);
    setGames([]);
    setArchives([]);
    setTimeFilter('all');
    try {
      const result = await fetchLastNGames(target, 50);
      setArchives(result.archives);
      setLookedUpUser(result.username);
      setSelectedArchive('last-50');
      setGames(result.games);
      try {
        localStorage.setItem('verdant-chess-username', result.username);
      } catch {
        // ignore storage errors
      }
      if (result.games.length === 0) {
        setError(`No standard chess games found for "${result.username}".`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach Chess.com API.');
    } finally {
      setLoading(false);
    }
  };

  const handleArchiveChange = async (url: string) => {
    setSelectedArchive(url);
    setLoading(true);
    setError(null);
    try {
      if (url === 'last-50') {
        const result = await fetchLastNGames(lookedUpUser, 50);
        setGames(result.games);
        if (result.games.length === 0) setError('No standard games found.');
      } else {
        const list = await fetchGamesForArchive(url);
        setGames(list);
        if (list.length === 0) setError('No standard games found in that month.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load archive.');
    } finally {
      setLoading(false);
    }
  };

  const filteredGames =
    timeFilter === 'all' ? games : games.filter((g) => g.time_class === timeFilter);

  const handleChooseChessComGame = (item: ChessComGameItem) => {
    try {
      const meta = chessComGameToMetadata(item);
      const perspective = item.black.username.toLowerCase() === lookedUpUser ? 'b' : 'w';
      onSelectGame(meta, true, perspective);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to parse this game PGN.');
    }
  };

  const handleLoadPgn = () => {
    setError(null);
    try {
      const meta = parsePgnToMetadata(pgnInput.trim(), 'pgn');
      onSelectGame(meta, true);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid PGN format. Please paste a complete game.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Import game">
        <div className="panel-header">
          <div>
            <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>Import a Game to Review</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Pull directly from Chess.com’s public API, paste PGN, or pick a showcase classic.
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '0.75rem 1.3rem 0' }}>
          <div className="subtabs">
            <button type="button" className={`subtab ${tab === 'chesscom' ? 'active' : ''}`} onClick={() => { setTab('chesscom'); setError(null); }}>
              <Globe size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} /> Chess.com Username
            </button>
            <button type="button" className={`subtab ${tab === 'pgn' ? 'active' : ''}`} onClick={() => { setTab('pgn'); setError(null); }}>
              <FileText size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} /> Paste PGN
            </button>
            <button type="button" className={`subtab ${tab === 'samples' ? 'active' : ''}`} onClick={() => { setTab('samples'); setError(null); }}>
              <Sparkles size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} /> Showcases
            </button>
          </div>
        </div>

        <div className="modal-body">
          {tab === 'chesscom' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleLookup();
                }}
                style={{ display: 'flex', gap: '0.5rem' }}
              >
                <input
                  className="input"
                  placeholder="Enter Chess.com username (e.g. Hikaru)"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoFocus
                />
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? <Loader2 size={16} className="spin" /> : <Search size={16} />}
                  Last 50 Games
                </button>
              </form>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                <span>Try:</span>
                {['Hikaru', 'MagnusCarlsen', 'GothamChess', 'DanielNaroditsky'].map((u) => (
                  <button
                    key={u}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setUsername(u);
                      void handleLookup(u);
                    }}
                  >
                    {u}
                  </button>
                ))}
              </div>

              {archives.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                      Showing {filteredGames.length} of {games.length} {selectedArchive === 'last-50' ? 'most recent' : ''} games for <strong>{lookedUpUser}</strong>
                    </span>
                    <select
                      className="input"
                      style={{ width: 'auto', minWidth: 168, padding: '0.4rem 0.65rem', fontSize: '0.82rem' }}
                      value={selectedArchive}
                      onChange={(e) => void handleArchiveChange(e.target.value)}
                    >
                      <option value="last-50">Last 50 Games</option>
                      {archives.slice(0, 24).map((a) => (
                        <option key={a.url} value={a.url}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="subtabs">
                    {(['all', 'rapid', 'blitz', 'bullet', 'daily'] as const).map((tc) => (
                      <button
                        key={tc}
                        type="button"
                        className={`subtab ${timeFilter === tc ? 'active' : ''}`}
                        onClick={() => setTimeFilter(tc)}
                        style={{ textTransform: 'capitalize' }}
                      >
                        {tc}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {error && (
                <div style={{ padding: '0.68rem 0.85rem', borderRadius: 11, background: 'var(--danger-soft)', color: 'var(--danger)', fontSize: '0.84rem', fontWeight: 600 }}>
                  {error}
                </div>
              )}

              {loading && (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                  <Loader2 size={24} className="spin" />
                  <span style={{ fontSize: '0.85rem' }}>Fetching last 50 games from Chess.com…</span>
                </div>
              )}

              {!loading && filteredGames.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: 330, overflowY: 'auto', paddingRight: 2 }}>
                  {filteredGames.slice(0, 50).map((g, idx) => {
                    const userIsWhite = g.white.username.toLowerCase() === lookedUpUser;
                    const userResult = userIsWhite ? g.white.result : g.black.result;
                    const won = userResult === 'win';
                    const drew = ['agreed', 'repetition', 'stalemate', 'insufficient', 'timevsinsufficient', '50move'].includes(userResult);
                    const opening = extractOpeningFromEcoUrl(g.eco);
                    const moveCount = estimateMoveCountFromPgn(g.pgn);
                    const date = new Date(g.end_time * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
                    return (
                      <button
                        key={g.url}
                        type="button"
                        onClick={() => handleChooseChessComGame(g)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '0.72rem 0.88rem',
                          borderRadius: 13,
                          border: '1px solid var(--border)',
                          background: 'var(--surface-soft)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.75rem',
                          transition: 'border-color 140ms ease, background 140ms ease',
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: '0.86rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>#{idx + 1}</span>
                            <span>{g.white.username} <span className="player-rating">({g.white.rating})</span></span>
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>vs</span>
                            <span>{g.black.username} <span className="player-rating">({g.black.rating})</span></span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 3, display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                            <span style={{ textTransform: 'capitalize', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <Clock size={12} /> {g.time_class || 'chess'}
                            </span>
                            {moveCount > 0 && <span>{moveCount} moves</span>}
                            <span>{date}</span>
                            {opening && <span style={{ color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 230 }}>{opening}</span>}
                          </div>
                        </div>
                        <span
                          className="pill"
                          style={{
                            borderColor: 'transparent',
                            background: won ? 'var(--accent-soft)' : drew ? 'var(--surface-inset)' : 'var(--danger-soft)',
                            color: won ? 'var(--accent-strong)' : drew ? 'var(--text-secondary)' : 'var(--danger)',
                          }}
                        >
                          {formatChessComResultLabel(userResult)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'pgn' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              <textarea
                className="input mono"
                rows={9}
                placeholder={`Paste any PGN from Chess.com or Lichess...\n\n[White "Player 1"]\n[Black "Player 2"]\n1. e4 e5 2. Nf3 Nc6 ...`}
                value={pgnInput}
                onChange={(e) => setPgnInput(e.target.value)}
                style={{ fontSize: '0.8rem', resize: 'vertical' }}
              />
              {error && (
                <div style={{ padding: '0.62rem 0.85rem', borderRadius: 11, background: 'var(--danger-soft)', color: 'var(--danger)', fontSize: '0.83rem', fontWeight: 600 }}>
                  {error}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-primary" onClick={handleLoadPgn} disabled={!pgnInput.trim()}>
                  <Sparkles size={15} /> Load & Review Game
                </button>
              </div>
            </div>
          )}

          {tab === 'samples' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {sampleGames.map((sg) => (
                <button
                  key={sg.id}
                  type="button"
                  onClick={() => {
                    onSelectGame(sg, true);
                    onClose();
                  }}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '0.88rem 1rem',
                    borderRadius: 14,
                    border: '1px solid var(--border)',
                    background: 'var(--surface-soft)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.8rem',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, fontSize: '0.92rem' }}>
                      <Trophy size={15} color="var(--accent)" />
                      {sg.white} vs {sg.black}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      {sg.event} · {sg.opening} ({sg.result})
                    </div>
                  </div>
                  <span className="pill" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)', borderColor: 'transparent' }}>
                    Review →
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
