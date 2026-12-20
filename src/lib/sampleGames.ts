import type { GameMetadata } from '../types';
import { parsePgnToMetadata } from './chessComApi';

const OPERA_GAME_PGN = `[Event "Paris Opera Casual"]
[Site "Paris FRA"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]
[ECO "C41"]
[Opening "Philidor Defense"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

const SCHOLAR_PUNISH_PGN = `[Event "Club Rapid Feature"]
[Site "Online"]
[Date "2026.06.14"]
[White "EmeraldTactician"]
[Black "KnightForker"]
[WhiteElo "1420"]
[BlackElo "1385"]
[Result "1-0"]
[ECO "C50"]
[Opening "Italian Game: Fried Liver Attack"]
[TimeClass "rapid"]
[TimeControl "600"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Nb4 9. O-O c6 10. d4 Qf6 11. Qe4 Qf5 12. Qe2 Kd7 13. dxe5 Kc7 14. a3 Nxc3 15. bxc3 Nd5 16. Bd3 Qg4 17. f3 Qh5 18. c4 Bc5+ 19. Kh1 Nc3 20. Qe1 Na4 21. Qa5+ b6 22. Qxa4 1-0`;

const EVERGREEN_MINI_PGN = `[Event "Berlin Casual"]
[Site "Berlin GER"]
[Date "1852.01.01"]
[White "Adolf Anderssen"]
[Black "Jean Dufresne"]
[Result "1-0"]
[ECO "C52"]
[Opening "Evans Gambit"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O d3 8. Qb3 Qf6 9. e5 Qg6 10. Re1 Nge7 11. Ba3 b5 12. Qxb5 Rb8 13. Qa4 Bb6 14. Nbd2 Bb7 15. Ne4 Qf5 16. Bxd3 Qh5 17. Nf6+ gxf6 18. exf6 Rg8 19. Rad1 Qxf3 20. Rxe7+ Nxe7 21. Qxd7+ Kxd7 22. Bf5+ Ke8 23. Bd7+ Kf8 24. Bxe7# 1-0`;

export function getSampleGames(): GameMetadata[] {
  return [
    parsePgnToMetadata(OPERA_GAME_PGN, 'sample', {
      id: 'sample-opera',
      event: 'Showcase Classic — Sacrifices & Brilliant Finds',
      timeClass: 'classical',
      opening: 'Philidor Defense (Opera Game)',
    }),
    parsePgnToMetadata(SCHOLAR_PUNISH_PGN, 'sample', {
      id: 'sample-fried-liver',
      event: 'Showcase Rapid — Fried Liver Attack',
      timeClass: 'rapid',
      opening: 'Italian Game: Fried Liver Attack',
    }),
    parsePgnToMetadata(EVERGREEN_MINI_PGN, 'sample', {
      id: 'sample-evergreen',
      event: 'Showcase Classic — The Evergreen Game',
      timeClass: 'classical',
      opening: 'Evans Gambit (Evergreen)',
    }),
  ];
}
