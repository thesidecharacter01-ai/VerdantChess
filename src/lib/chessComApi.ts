import { Chess } from 'chess.js';
import type { ChessComGameItem, GameMetadata } from '../types';

const CHESS_COM_API = 'https://api.chess.com/pub';

export interface ArchiveEntry {
  url: string;
  year: number;
  month: number;
  label: string;
}

export async function fetchPlayerArchives(username: string): Promise<ArchiveEntry[]> {
  const clean = username.trim().toLowerCase();
  if (!clean) throw new Error('Please enter a Chess.com username.');
  if (!/^[a-z0-9_-]{2,32}$/i.test(clean)) {
    throw new Error('Username may only contain letters, numbers, hyphens, and underscores.');
  }

  const res = await fetch(`${CHESS_COM_API}/player/${encodeURIComponent(clean)}/games/archives`);
  if (res.status === 404) {
    throw new Error(`Chess.com player "${clean}" was not found.`);
  }
  if (!res.ok) {
    throw new Error(`Chess.com API returned status ${res.status}. Please try again.`);
  }

  const data = (await res.json()) as { archives?: string[] };
  const urls = Array.isArray(data.archives) ? data.archives : [];
  if (urls.length === 0) {
    throw new Error(`No public games found for "${clean}".`);
  }

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return urls
    .map((url) => {
      const m = url.match(/\/games\/(\d{4})\/(\d{2})$/);
      const year = m ? parseInt(m[1], 10) : 0;
      const month = m ? parseInt(m[2], 10) : 0;
      const label = month >= 1 && month <= 12 ? `${monthNames[month - 1]} ${year}` : url;
      return { url, year, month, label };
    })
    .reverse(); // most recent first
}

export async function fetchGamesForArchive(archiveUrl: string): Promise<ChessComGameItem[]> {
  const res = await fetch(archiveUrl);
  if (!res.ok) {
    throw new Error(`Could not load games for this month (status ${res.status}).`);
  }
  const data = (await res.json()) as { games?: ChessComGameItem[] };
  const games = Array.isArray(data.games) ? data.games : [];
  // Filter to standard chess with PGN available, newest first
  return games
    .filter((g) => g.pgn && (!g.rules || g.rules === 'chess'))
    .sort((a, b) => (b.end_time ?? 0) - (a.end_time ?? 0));
}

export interface LastGamesResult {
  username: string;
  games: ChessComGameItem[];
  archives: ArchiveEntry[];
  monthsScanned: number;
}

/**
 * Fetches the player's most recent N standard chess games across monthly archives
 * (newest first), stopping as soon as N games are gathered.
 */
export async function fetchLastNGames(username: string, limit = 50): Promise<LastGamesResult> {
  const clean = username.trim().toLowerCase();
  const archives = await fetchPlayerArchives(clean);
  const collected: ChessComGameItem[] = [];
  const seen = new Set<string>();
  let monthsScanned = 0;

  for (const archive of archives) {
    if (collected.length >= limit || monthsScanned >= 18) break;
    monthsScanned += 1;
    const monthGames = await fetchGamesForArchive(archive.url);
    for (const g of monthGames) {
      if (seen.has(g.url)) continue;
      seen.add(g.url);
      collected.push(g);
      if (collected.length >= limit) break;
    }
  }

  collected.sort((a, b) => (b.end_time ?? 0) - (a.end_time ?? 0));
  return {
    username: clean,
    games: collected.slice(0, limit),
    archives,
    monthsScanned,
  };
}

export function estimateMoveCountFromPgn(pgn?: string): number {
  if (!pgn) return 0;
  const nums = pgn.match(/\b(\d+)\.\s+/g);
  if (!nums || nums.length === 0) return 0;
  const last = nums[nums.length - 1];
  const parsed = parseInt(last, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function extractOpeningFromEcoUrl(ecoUrl?: string): string | undefined {
  if (!ecoUrl) return undefined;
  const parts = ecoUrl.split('/openings/');
  if (parts.length < 2) return undefined;
  return decodeURIComponent(parts[1])
    .replace(/-/g, ' ')
    .replace(/\b\d+\./g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
}

export function parsePgnClocks(pgn: string): Record<number, number> {
  const clocks: Record<number, number> = {};
  // Strip header lines
  const body = pgn.replace(/^\[.*\]\s*$/gm, '');
  // Walk move tokens and clock annotations in order
  const tokenRegex = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]|([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|O-O-O|O-O)/g;
  let ply = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(body)) !== null) {
    if (match[4]) {
      ply++;
    } else if (match[1] !== undefined && ply > 0) {
      const h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      const s = parseFloat(match[3]);
      clocks[ply] = h * 3600 + m * 60 + s;
    }
  }
  return clocks;
}

export function parsePgnToMetadata(
  pgn: string,
  source: 'chess.com' | 'pgn' | 'sample',
  extra?: Partial<GameMetadata>
): GameMetadata {
  const headers: Record<string, string> = {};
  const headerRegex = /^\[(\w+)\s+"([^"]*)"\]/gm;
  let m: RegExpExecArray | null;
  while ((m = headerRegex.exec(pgn)) !== null) {
    headers[m[1]] = m[2];
  }

  // Validate PGN legality early
  const chess = new Chess();
  chess.loadPgn(pgn, { strict: false });
  if (chess.history().length === 0) {
    throw new Error('This PGN contains no valid chess moves.');
  }

  const openingFromEco = extractOpeningFromEcoUrl(headers.ECOUrl || extra?.url);
  const id =
    extra?.id ||
    headers.Link ||
    `${headers.White || 'White'}-${headers.Black || 'Black'}-${headers.Date || Date.now()}`;

  return {
    id,
    white: extra?.white || headers.White || 'White',
    black: extra?.black || headers.Black || 'Black',
    whiteRating: extra?.whiteRating ?? (headers.WhiteElo ? parseInt(headers.WhiteElo, 10) || undefined : undefined),
    blackRating: extra?.blackRating ?? (headers.BlackElo ? parseInt(headers.BlackElo, 10) || undefined : undefined),
    result: extra?.result || headers.Result || '*',
    date: extra?.date || headers.Date || undefined,
    timeClass: extra?.timeClass || headers.TimeClass || undefined,
    timeControl: extra?.timeControl || headers.TimeControl || undefined,
    event: extra?.event || headers.Event || undefined,
    opening: extra?.opening || headers.Opening || openingFromEco || undefined,
    eco: extra?.eco || headers.ECO || undefined,
    url: extra?.url || headers.Link || undefined,
    termination: extra?.termination || headers.Termination || undefined,
    source,
    pgn,
    clocks: parsePgnClocks(pgn),
  };
}

export function chessComGameToMetadata(item: ChessComGameItem): GameMetadata {
  const whiteResult = item.white.result;
  let result = '½-½';
  if (whiteResult === 'win') result = '1-0';
  else if (item.black.result === 'win') result = '0-1';

  const dateStr = new Date(item.end_time * 1000).toISOString().slice(0, 10).replace(/-/g, '.');

  return parsePgnToMetadata(item.pgn || '', 'chess.com', {
    id: item.url,
    white: item.white.username,
    black: item.black.username,
    whiteRating: item.white.rating,
    blackRating: item.black.rating,
    result,
    date: dateStr,
    timeClass: item.time_class,
    timeControl: item.time_control,
    opening: extractOpeningFromEcoUrl(item.eco),
    url: item.url,
    termination: whiteResult === 'win' ? `${item.white.username} won` : item.black.result === 'win' ? `${item.black.username} won` : 'Drawn',
  });
}

export function formatChessComResultLabel(result: string): string {
  const map: Record<string, string> = {
    win: 'Won',
    checkmated: 'Checkmated',
    agreed: 'Draw agreed',
    repetition: 'Repetition',
    timeout: 'Timeout',
    resigned: 'Resigned',
    stalemate: 'Stalemate',
    insufficient: 'Insufficient material',
    timevsinsufficient: 'Draw (time)',
    abandoned: 'Abandoned',
    '50move': '50-move rule',
  };
  return map[result] ?? result;
}
