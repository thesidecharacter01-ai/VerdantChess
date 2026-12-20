import type { EngineLine, EngineSnapshot, EvalScore } from '../types';
import { pvUciToSan } from './boardUtils';

const ENGINE_WORKER_URL = '/engine/stockfish-19-lite-single.js';

interface PendingSearch {
  id: number;
  fen: string;
  multiPv: number;
  lines: Map<number, EngineLine>;
  onUpdate?: (snapshot: EngineSnapshot) => void;
  resolve: (snapshot: EngineSnapshot) => void;
}

function parseInfoLine(raw: string, fen: string): EngineLine | null {
  if (!raw.startsWith('info ')) return null;
  if (!raw.includes(' pv ') || !raw.includes(' score ')) return null;
  if (raw.includes(' upperbound ') || raw.includes(' lowerbound ')) return null;

  const depthMatch = raw.match(/\bdepth (\d+)/);
  const seldepthMatch = raw.match(/\bseldepth (\d+)/);
  const multipvMatch = raw.match(/\bmultipv (\d+)/);
  const cpMatch = raw.match(/\bscore cp (-?\d+)/);
  const mateMatch = raw.match(/\bscore mate (-?\d+)/);
  const nodesMatch = raw.match(/\bnodes (\d+)/);
  const npsMatch = raw.match(/\bnps (\d+)/);
  const timeMatch = raw.match(/\btime (\d+)/);
  const pvMatch = raw.match(/\bpv (.+)$/);

  if (!depthMatch || !pvMatch) return null;

  // Stockfish UCI always reports score from the SIDE TO MOVE's perspective.
  // Normalize to White's perspective immediately so every consumer agrees!
  const sideToMove = fen.split(' ')[1] === 'b' ? -1 : 1;
  let score: EvalScore;
  if (mateMatch) {
    score = { cp: null, mate: parseInt(mateMatch[1], 10) * sideToMove };
  } else if (cpMatch) {
    score = { cp: parseInt(cpMatch[1], 10) * sideToMove, mate: null };
  } else {
    return null;
  }

  const pv = pvMatch[1].trim().split(/\s+/).filter(Boolean);
  const pvSan = pvUciToSan(fen, pv, 8);

  return {
    multipv: multipvMatch ? parseInt(multipvMatch[1], 10) : 1,
    depth: parseInt(depthMatch[1], 10),
    seldepth: seldepthMatch ? parseInt(seldepthMatch[1], 10) : parseInt(depthMatch[1], 10),
    score,
    pv,
    pvSan,
    nodes: nodesMatch ? parseInt(nodesMatch[1], 10) : 0,
    nps: npsMatch ? parseInt(npsMatch[1], 10) : 0,
    timeMs: timeMatch ? parseInt(timeMatch[1], 10) : 0,
  };
}

export class StockfishClient {
  private worker: Worker | null = null;
  private initPromise: Promise<string> | null = null;
  private readyPromise: Promise<void> | null = null;
  private readyResolve: (() => void) | null = null;
  private uciResolve: ((name: string) => void) | null = null;
  private currentSearch: PendingSearch | null = null;
  private searchCounter = 0;
  private currentMultiPv = 1;
  private currentHash = 32;
  private engineName = 'Stockfish 19';
  private isReady = false;

  public getEngineName(): string {
    return this.engineName;
  }

  public isInitialized(): boolean {
    return this.isReady && this.worker !== null;
  }

  public async init(): Promise<string> {
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<string>((resolve, reject) => {
      try {
        const worker = new Worker(ENGINE_WORKER_URL);
        this.worker = worker;

        worker.onmessage = (event: MessageEvent<string>) => {
          const text = typeof event.data === 'string' ? event.data : String(event.data ?? '');
          const lines = text.split(/\r?\n/);
          for (const line of lines) {
            if (line) this.handleMessage(line.trim());
          }
        };

        worker.onerror = (err) => {
          console.error('[Stockfish] worker error:', err);
          if (!this.isReady) {
            this.initPromise = null;
            reject(new Error('Failed to load Stockfish 19 WebAssembly engine.'));
          }
        };

        this.uciResolve = (name: string) => {
          this.engineName = name;
          this.isReady = true;
          resolve(name);
        };

        worker.postMessage('uci');
      } catch (err) {
        this.initPromise = null;
        reject(err instanceof Error ? err : new Error('Web Workers unavailable'));
      }
    });

    return this.initPromise;
  }

  private handleMessage(msg: string) {
    if (msg.startsWith('id name ')) {
      const detected = msg.slice('id name '.length).trim();
      if (detected) this.engineName = detected;
      return;
    }

    if (msg === 'uciok') {
      this.worker?.postMessage(`setoption name Hash value ${this.currentHash}`);
      this.worker?.postMessage('setoption name MultiPV value 1');
      this.worker?.postMessage('isready');
      return;
    }

    if (msg === 'readyok') {
      if (this.uciResolve) {
        const r = this.uciResolve;
        this.uciResolve = null;
        r(this.engineName);
      }
      if (this.readyResolve) {
        const r = this.readyResolve;
        this.readyResolve = null;
        this.readyPromise = null;
        r();
      }
      return;
    }

    if (!this.currentSearch) return;

    if (msg.startsWith('info ')) {
      const parsed = parseInfoLine(msg, this.currentSearch.fen);
      if (parsed) {
        this.currentSearch.lines.set(parsed.multipv, parsed);
        if (this.currentSearch.onUpdate) {
          this.currentSearch.onUpdate(this.buildSnapshot(this.currentSearch, true, null, null));
        }
      }
      return;
    }

    if (msg.startsWith('bestmove ')) {
      const parts = msg.split(/\s+/);
      const bestMove = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
      const ponder = parts[3] && parts[3] !== '(none)' ? parts[3] : null;
      const done = this.currentSearch;
      this.currentSearch = null;
      done.resolve(this.buildSnapshot(done, false, bestMove, ponder));
    }
  }

  private buildSnapshot(
    search: PendingSearch,
    isSearching: boolean,
    bestMove: string | null,
    ponder: string | null
  ): EngineSnapshot {
    const sortedLines = Array.from(search.lines.values()).sort((a, b) => a.multipv - b.multipv);
    const topDepth = sortedLines.length > 0 ? Math.max(...sortedLines.map((l) => l.depth)) : 0;
    return {
      fen: search.fen,
      depth: topDepth,
      bestMove: bestMove ?? sortedLines[0]?.pv[0] ?? null,
      ponder,
      lines: sortedLines,
      isSearching,
    };
  }

  private async waitReady(): Promise<void> {
    if (!this.worker) return;
    if (!this.readyPromise) {
      this.readyPromise = new Promise<void>((resolve) => {
        this.readyResolve = resolve;
      });
      this.worker.postMessage('isready');
    }
    return this.readyPromise;
  }

  public stop(): void {
    if (this.worker && this.currentSearch) {
      this.worker.postMessage('stop');
    }
  }

  public async setHash(hashMb: number): Promise<void> {
    const clamped = Math.max(8, Math.min(128, Math.round(hashMb)));
    if (clamped === this.currentHash) return;
    this.currentHash = clamped;
    await this.init();
    this.stop();
    this.worker?.postMessage(`setoption name Hash value ${clamped}`);
    await this.waitReady();
  }

  public async newGame(): Promise<void> {
    await this.init();
    this.stop();
    this.worker?.postMessage('ucinewgame');
    await this.waitReady();
  }

  public async analyze(
    fen: string,
    options: {
      depth?: number;
      multiPv?: number;
      moveTimeMs?: number;
      onUpdate?: (snapshot: EngineSnapshot) => void;
    } = {}
  ): Promise<EngineSnapshot> {
    await this.init();
    if (!this.worker) {
      return { fen, depth: 0, bestMove: null, ponder: null, lines: [], isSearching: false };
    }

    // Cancel any active search cleanly first
    if (this.currentSearch) {
      const prev = this.currentSearch;
      this.worker.postMessage('stop');
      await new Promise<void>((resolve) => {
        const origResolve = prev.resolve;
        prev.resolve = (snap) => {
          origResolve(snap);
          resolve();
        };
        // Safety fallback in case worker already finished
        setTimeout(resolve, 60);
      });
    }

    const targetMultiPv = Math.max(1, Math.min(4, options.multiPv ?? 1));
    if (targetMultiPv !== this.currentMultiPv) {
      this.currentMultiPv = targetMultiPv;
      this.worker.postMessage(`setoption name MultiPV value ${targetMultiPv}`);
    }

    await this.waitReady();

    return new Promise<EngineSnapshot>((resolve) => {
      const id = ++this.searchCounter;
      const search: PendingSearch = {
        id,
        fen,
        multiPv: targetMultiPv,
        lines: new Map(),
        onUpdate: options.onUpdate,
        resolve,
      };
      this.currentSearch = search;

      this.worker!.postMessage(`position fen ${fen}`);
      if (options.moveTimeMs && options.moveTimeMs > 0) {
        this.worker!.postMessage(`go movetime ${Math.round(options.moveTimeMs)}`);
      } else {
        const depth = Math.max(4, Math.min(26, options.depth ?? 14));
        this.worker!.postMessage(`go depth ${depth}`);
      }
    });
  }

  public terminate(): void {
    if (this.currentSearch) {
      const s = this.currentSearch;
      this.currentSearch = null;
      s.resolve(this.buildSnapshot(s, false, null, null));
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.initPromise = null;
    this.isReady = false;
  }
}

/** Shared engine for live Free Explore / What-If / Openings refutation. */
export const liveEngine = new StockfishClient();

/** Dedicated engine factory for Game Review batch processing so it never fights the live board. */
export function createReviewEngine(): StockfishClient {
  return new StockfishClient();
}
