import type { OpeningLesson } from '../types';

export const OPENING_LESSONS: OpeningLesson[] = [
  // ==================== WHITE OPENINGS ====================
  {
    id: 'italian-game',
    name: 'Italian Game',
    eco: 'C50',
    color: 'w',
    difficulty: 'Beginner',
    style: 'Classical',
    tagline: 'Rapid development aimed right at Black’s weakest square: f7.',
    description:
      'One of chess’s oldest and most intuitive openings. You claim the center, develop smoothly, castle fast, and line up your light-squared bishop on the vulnerable f7 pawn.',
    keyIdeas: [
      'Control d4 and e4 with pawns and pieces.',
      'Aim the bishop at f7 — only the Black king defends it at the start.',
      'Prepare c3 + d4 or solid d3 to build a strong central presence.',
      'Castle early (O-O) so your rook can enter via e1.',
    ],
    dangerZones: [
      'Don’t hang the e4 pawn by leaving Nc6 unchallenged after Nf6.',
      'Watch out for Black’s ...Nd4 or ...Bxf2+ tactical tricks if f2 loses protection.',
    ],
    variations: [
      {
        id: 'italian-giuoco',
        name: 'Giuoco Piano (Main Line)',
        subtitle: 'Classic central buildup with c3 and d4',
        summary: 'You developed actively, castled safely, and prepared a textbook central break with d4.',
        steps: [
          {
            san: 'e4',
            note: 'Claims central space and opens diagonals for your queen and light-squared bishop immediately.',
            hint: 'Stake a claim in the center with the king’s pawn.',
            ideaTag: 'Center',
            arrows: [
              { from: 'e4', to: 'd5', color: 'green' },
              { from: 'e4', to: 'f5', color: 'green' },
            ],
          },
          { san: 'e5', note: 'Black mirrors you and fights directly for the center.' },
          {
            san: 'Nf3',
            note: 'Develops a knight toward the center while attacking Black’s e5 pawn with tempo.',
            hint: 'Develop your kingside knight and attack e5.',
            ideaTag: 'Attack e5',
            arrows: [{ from: 'f3', to: 'e5', color: 'amber' }],
          },
          { san: 'Nc6', note: 'Black defends e5 solidly while developing a knight.' },
          {
            san: 'Bc4',
            note: 'The signature Italian move! Your bishop eyes f7, the softest spot in Black’s camp.',
            hint: 'Place your light-squared bishop where it targets f7.',
            ideaTag: 'Target f7',
            arrows: [{ from: 'c4', to: 'f7', color: 'cyan' }],
          },
          { san: 'Bc5', note: 'Black responds actively, aiming back at your f2 pawn.' },
          {
            san: 'c3',
            note: 'A clever pawn move preparing the powerful d4 push to seize the full center with tempo against Black’s bishop.',
            hint: 'Support a future d4 pawn break with the c-pawn.',
            ideaTag: 'Prep d4',
            arrows: [{ from: 'c3', to: 'd4', color: 'green' }],
          },
          { san: 'Nf6', note: 'Black counterattacks your e4 pawn immediately.' },
          {
            san: 'd4',
            note: 'Strike the center! You attack both e5 and the c5 bishop at the same time.',
            hint: 'Execute the central break you prepared with c3.',
            ideaTag: 'Break',
            arrows: [
              { from: 'd4', to: 'e5', color: 'amber' },
              { from: 'd4', to: 'c5', color: 'amber' },
            ],
          },
          { san: 'exd4', note: 'Black captures to break the tension.' },
          {
            san: 'cxd4',
            note: 'Recapture with the c-pawn so you build a monster pawn duo (d4 + e4) and hit the bishop on c5!',
            hint: 'Recapture with a pawn to keep both central pawns side by side.',
            ideaTag: 'Strong center',
            arrows: [{ from: 'd4', to: 'c5', color: 'amber' }],
          },
          { san: 'Bb4+', note: 'Black checks to avoid losing tempo and force a response.' },
          {
            san: 'Bd2',
            note: 'Calmly blocks the check while developing a piece and trading off Black’s most active attacker if they capture.',
            hint: 'Block the check with a piece that develops cleanly.',
            ideaTag: 'Develop',
          },
        ],
      },
      {
        id: 'italian-fried-liver',
        name: 'Two Knights Attack (Ng5)',
        subtitle: 'Sharp pressure straight on f7',
        summary: 'You learned the iconic f7 assault — aggressive, forcing, and deadly against unprepared players.',
        steps: [
          { san: 'e4', note: 'Take the center and open lines for both kingside pieces.', hint: 'Push the king’s pawn two squares.', ideaTag: 'Center' },
          { san: 'e5', note: 'Black replies symmetrically.' },
          { san: 'Nf3', note: 'Develop with tempo against e5.', hint: 'Bring the kingside knight out to attack e5.', ideaTag: 'Tempo' },
          { san: 'Nc6', note: 'Defends e5 cleanly.' },
          { san: 'Bc4', note: 'Eye f7 right away!', hint: 'Aim your bishop at f7.', ideaTag: 'Target f7' },
          { san: 'Nf6', note: 'Black chooses the Two Knights Defense, attacking e4 — leaving f7 vulnerable to a direct double attack.' },
          {
            san: 'Ng5',
            note: 'Maximum pressure! Now both Knight and Bishop strike f7, forcing Black to react accurately right now.',
            hint: 'Add a second attacker to the weak f7 pawn.',
            ideaTag: 'Double attack',
            arrows: [
              { from: 'g5', to: 'f7', color: 'red' },
              { from: 'c4', to: 'f7', color: 'red' },
            ],
          },
          { san: 'd5', note: 'The only good reply — Black blocks your bishop’s diagonal.' },
          {
            san: 'exd5',
            note: 'Win the pawn and challenge the c6 knight immediately.',
            hint: 'Capture the blocking d5 pawn.',
            ideaTag: 'Win center',
          },
          { san: 'Na5', note: 'The safest book move: Black avoids the Fried Liver trap (...Nxd5 loses to Nxf7!) and hits your bishop.' },
          {
            san: 'Bb5+',
            note: 'Keep the initiative with a strong check before retreating!',
            hint: 'Give a forcing check with your attacked bishop.',
            ideaTag: 'Zwischenzug',
            arrows: [{ from: 'b5', to: 'e8', color: 'cyan' }],
          },
          { san: 'c6', note: 'Black blocks with a pawn.' },
          {
            san: 'dxc6',
            note: 'Keep opening lines toward Black’s uncastled king!',
            hint: 'Capture the pawn to keep the pressure alive.',
            ideaTag: 'Initiative',
          },
          { san: 'bxc6', note: 'Black recaptures and attacks your bishop.' },
          {
            san: 'Be2',
            note: 'Tuck the bishop safely away with an extra pawn and a great attacking game.',
            hint: 'Retreat your attacked bishop to safety.',
            ideaTag: 'Consolidate',
          },
        ],
      },
    ],
  },
  {
    id: 'london-system',
    name: 'London System',
    eco: 'D02',
    color: 'w',
    difficulty: 'Beginner',
    style: 'Solid',
    tagline: 'A rock-solid pyramid that works smoothly against almost any setup.',
    description:
      'Favorite of both beginners and Grandmasters! You build a resilient d4-e3-c3 pawn triangle, bring the dark-squared bishop outside the chain to f4, and maneuver pieces to dominating squares.',
    keyIdeas: [
      'Always develop Bf4 BEFORE locking it behind e3.',
      'Build the tough triangle: c3, d4, e3.',
      'Drop the knight onto the powerful e5 outpost whenever possible.',
      'If Black attacks Bf4 with ...Bd6, drop back to g3 — ...Bxg3 hxg3 opens the h-file for your rook!',
    ],
    dangerZones: [
      'Watch out for ...c5 and ...Qb6 attacking your b2 pawn once Bf4 leaves the queenside.',
      'Avoid playing passively — use e5, Ne5, and a kingside attack when Black castles short.',
    ],
    variations: [
      {
        id: 'london-main',
        name: 'Classic Pyramid Setup',
        subtitle: 'd4 + Bf4 + e3 + c3 universal formation',
        summary: 'You locked in the classic London triangle with an active bishop and an easy middlegame plan.',
        steps: [
          {
            san: 'd4',
            note: 'Stake out central space on the dark squares and open a path for your dark-squared bishop.',
            hint: 'Start with the queen’s pawn to d4.',
            ideaTag: 'Center',
          },
          { san: 'd5', note: 'Black fights directly for the center.' },
          {
            san: 'Bf4',
            note: 'The hallmark London move! Get the bishop outside the pawn chain BEFORE playing e3.',
            hint: 'Bring your dark-squared bishop to f4.',
            ideaTag: 'Signature',
            arrows: [{ from: 'f4', to: 'c7', color: 'cyan' }],
          },
          { san: 'Nf6', note: 'Black develops smoothly and controls e4.' },
          {
            san: 'e3',
            note: 'Supports d4 solidly and clears the diagonal for your light-squared bishop.',
            hint: 'Reinforce d4 with the e-pawn.',
            ideaTag: 'Pyramid',
          },
          { san: 'c5', note: 'Black strikes at your center immediately.' },
          {
            san: 'c3',
            note: 'Completes the bulletproof London pyramid! Now if ...cxd4, you recapture exd4 cleanly keeping the bishop open.',
            hint: 'Complete your central pawn triangle with c3.',
            ideaTag: 'Anchor',
          },
          { san: 'Nc6', note: 'Black continues developing.' },
          {
            san: 'Nf3',
            note: 'Develops toward the e5 outpost and protects d4.',
            hint: 'Bring out your kingside knight.',
            ideaTag: 'Develop',
          },
          { san: 'e6', note: 'Black prepares ...Bd6 to challenge your strong bishop.' },
          {
            san: 'Nbd2',
            note: 'Keeps the c-file flexible, defends f3, and eyes e4. Classic harmonious London development!',
            hint: 'Develop the queenside knight to d2, not c3.',
            ideaTag: 'Harmony',
          },
          { san: 'Bd6', note: 'Black offers a trade of your prized dark-squared bishop.' },
          {
            san: 'Bg3',
            note: 'The classic London trick! If Black captures ...Bxg3, you play hxg3 and gain a free open h-file for your rook!',
            hint: 'Tuck the bishop back to g3 instead of trading.',
            ideaTag: 'Open h-file',
            arrows: [{ from: 'h1', to: 'h8', color: 'green' }],
          },
        ],
      },
      {
        id: 'london-ne5',
        name: 'Outpost Attack (Ne5)',
        subtitle: 'Seize e5 and launch kingside pressure',
        summary: 'With your knight anchored on e5, your pieces flow toward Black’s king effortlessly.',
        steps: [
          { san: 'd4', note: 'Control the center with d4.', hint: 'Push the d-pawn two squares.', ideaTag: 'Center' },
          { san: 'Nf6', note: 'Black plays flexibly.' },
          { san: 'Bf4', note: 'Develop the dark-squared bishop outside early.', hint: 'Move your bishop to f4.', ideaTag: 'Signature' },
          { san: 'e6', note: 'Solid kingside structure.' },
          { san: 'e3', note: 'Brace d4 and open your light bishop.', hint: 'Support d4 with e3.', ideaTag: 'Pyramid' },
          { san: 'd5', note: 'Black stakes out the center.' },
          { san: 'Nf3', note: 'Control e5 and develop cleanly.', hint: 'Develop the knight to f3.', ideaTag: 'Develop' },
          { san: 'Bd6', note: 'Challenging f4.' },
          { san: 'Bg3', note: 'Keep the bishop active and threaten the h-file if traded.', hint: 'Drop back to g3.', ideaTag: 'Trap' },
          { san: 'O-O', note: 'Black castles straight into your potential attack.' },
          {
            san: 'Ne5',
            note: 'Plant the knight deep inside Black’s territory! Supported by the f-pawn or d-pawn, this knight dominates the board.',
            hint: 'Leap the knight onto the juicy e5 outpost.',
            ideaTag: 'Outpost',
            arrows: [
              { from: 'e5', to: 'f7', color: 'amber' },
              { from: 'e5', to: 'g6', color: 'amber' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'queens-gambit',
    name: "Queen's Gambit",
    eco: 'D06',
    color: 'w',
    difficulty: 'Intermediate',
    style: 'Positional',
    tagline: 'Offer a wing pawn to dominate the center of the board.',
    description:
      'Not really a sacrifice — if Black takes on c4, White easily wins it back with a massive center. Used in more World Championship matches than almost any other opening.',
    keyIdeas: [
      'Use c4 to lure Black’s d5 pawn off the center.',
      'Control the key e4 square and build a space advantage.',
      'Pressure Black’s cramped queenside with Rc1, Nc3, and Bg5.',
    ],
    dangerZones: [
      'In the Queen’s Gambit Accepted, don’t leave b5 unstopped if you want to recapture c4 easily.',
      'Keep an eye on ...dxc4 followed by ...b5 trapping your hopes of quick recovery.',
    ],
    variations: [
      {
        id: 'qg-declined',
        name: "Against Queen's Gambit Declined",
        subtitle: 'Develop smoothly and pin the f6 knight',
        summary: 'You established tremendous central tension and classic queenside pressure.',
        steps: [
          { san: 'd4', note: 'Claim the center and open the queen’s bishop.', hint: 'Start with d4.', ideaTag: 'Center' },
          { san: 'd5', note: 'Black matches your central pawn.' },
          {
            san: 'c4',
            note: 'The Queen’s Gambit! Attack d5 directly. If Black takes ...dxc4, your center dominates.',
            hint: 'Challenge d5 immediately with the c-pawn.',
            ideaTag: 'Gambit',
            arrows: [{ from: 'c4', to: 'd5', color: 'amber' }],
          },
          { san: 'e6', note: 'Black declines, keeping a solid pawn on d5.' },
          {
            san: 'Nc3',
            note: 'Develops while adding pressure onto d5 and fighting for e4.',
            hint: 'Develop your queenside knight to c3.',
            ideaTag: 'Pressure',
          },
          { san: 'Nf6', note: 'Black guards d5 and develops.' },
          {
            san: 'Bg5',
            note: 'Pin the f6 knight! Indirectly undermines Black’s defense of the d5 pawn.',
            hint: 'Pin the knight on f6 with your dark-squared bishop.',
            ideaTag: 'Pin',
            arrows: [{ from: 'g5', to: 'd8', color: 'cyan' }],
          },
          { san: 'Be7', note: 'Black calmly breaks the pin.' },
          {
            san: 'e3',
            note: 'Reinforces d4 and opens the path for your light-squared bishop.',
            hint: 'Support d4 and free your kingside bishop.',
            ideaTag: 'Structure',
          },
          { san: 'O-O', note: 'Black castles early.' },
          {
            san: 'Nf3',
            note: 'Harmonious development toward the center and readying castling.',
            hint: 'Develop your kingside knight.',
            ideaTag: 'Develop',
          },
        ],
      },
      {
        id: 'qg-accepted',
        name: "Punishing the Greedy Accepted",
        subtitle: 'Seize the center after 2...dxc4',
        summary: 'By playing e4 or e3 smoothly, you take over the full center and regain the c4 pawn effortlessly.',
        steps: [
          { san: 'd4', note: 'Take the center.', hint: 'Push the d-pawn.', ideaTag: 'Center' },
          { san: 'd5', note: 'Black mirrors you.' },
          { san: 'c4', note: 'Challenge d5!', hint: 'Play the Queen’s Gambit.', ideaTag: 'Gambit' },
          { san: 'dxc4', note: 'Black accepts the pawn!' },
          {
            san: 'Nf3',
            note: 'Stops Black from trying ...e5 right away while developing cleanly toward the center.',
            hint: 'Develop the kingside knight to stop ...e5.',
            ideaTag: 'Prevent e5',
          },
          { san: 'Nf6', note: 'Black prevents e4 temporarily.' },
          {
            san: 'e3',
            note: 'Opens your light-squared bishop immediately so it can win back the c4 pawn!',
            hint: 'Free your f1 bishop to target c4.',
            ideaTag: 'Recover pawn',
            arrows: [{ from: 'f1', to: 'c4', color: 'green' }],
          },
          { san: 'e6', note: 'Black prepares ...c5.' },
          {
            san: 'Bxc4',
            note: 'Pawn regained with an effortless lead in development and king safety!',
            hint: 'Recapture the c4 pawn with the bishop.',
            ideaTag: 'Lead',
          },
        ],
      },
    ],
  },
  {
    id: 'ruy-lopez',
    name: 'Ruy Lopez',
    eco: 'C60',
    color: 'w',
    difficulty: 'Intermediate',
    style: 'Classical',
    tagline: 'The Spanish Opening — relentless strategic pressure on e5.',
    description:
      'Named after a 16th-century Spanish priest and favored by legends from Morphy to Carlsen. Instead of aiming straight at f7, Bb5 pressures the knight that defends Black’s center.',
    keyIdeas: [
      'Attack e5 indirectly by targeting its defender on c6.',
      'Castle quickly, defend e4 with Re1, and build c3 + d4.',
      'Even after 3...a6 4. Ba4, your bishop remains a powerful long-term weapon.',
    ],
    dangerZones: [
      'After 3...a6 4. Bxc6 dxc6, don’t grab 5. Nxe5 blindly — Black wins it back with ...Qd4!',
      'Watch out for the Noah’s Ark Trap where your light bishop gets cornered by ...b5 and ...c4.',
    ],
    variations: [
      {
        id: 'ruy-morphy',
        name: 'Morphy Defense (Main Line)',
        subtitle: 'Classic Bb5 → Ba4 → O-O → Re1 blueprint',
        summary: 'You built the textbook Spanish harmony — castle early, fortify e4, and squeeze the center.',
        steps: [
          { san: 'e4', note: 'Control the center and free both diagonals.', hint: 'Start with e4.', ideaTag: 'Center' },
          { san: 'e5', note: 'Black meets you directly.' },
          { san: 'Nf3', note: 'Develop with tempo against e5.', hint: 'Bring the knight to f3.', ideaTag: 'Attack e5' },
          { san: 'Nc6', note: 'Black defends e5.' },
          {
            san: 'Bb5',
            note: 'The iconic Ruy Lopez! Pressure the defender of e5 immediately.',
            hint: 'Develop your bishop to b5 to challenge the c6 knight.',
            ideaTag: 'Indirect pressure',
            arrows: [
              { from: 'b5', to: 'c6', color: 'cyan' },
              { from: 'c6', to: 'e5', color: 'amber' },
            ],
          },
          { san: 'a6', note: 'Black asks the bishop to make a decision.' },
          {
            san: 'Ba4',
            note: 'Keep the tension! Your bishop preserves its fierce diagonal toward the Black king.',
            hint: 'Retreat one square to keep pinning pressure alive.',
            ideaTag: 'Keep tension',
          },
          { san: 'Nf6', note: 'Black counterattacks e4.' },
          {
            san: 'O-O',
            note: 'Surprisingly, e4 is poisoned! If Black grabs it, Re1 wins it back with a devastating pin on the e-file.',
            hint: 'Castle early — don’t fear ...Nxe4.',
            ideaTag: 'King safety',
            arrows: [{ from: 'f1', to: 'e1', color: 'green' }],
          },
          { san: 'Be7', note: 'Black prepares to castle and threatens ...Nxe4 for real now.' },
          {
            san: 'Re1',
            note: 'Now you defend e4 solidly AND threaten Bxc6 + Nxe5 to win a pawn!',
            hint: 'Slide the rook onto e1 to back up e4.',
            ideaTag: 'Fortify',
          },
        ],
      },
      {
        id: 'ruy-exchange',
        name: 'Exchange Variation (Solid Grip)',
        subtitle: 'Damage Black’s queenside pawn structure',
        summary: 'A clean positional battle where Black’s doubled c-pawns become a long-term endgame target.',
        steps: [
          { san: 'e4', note: 'Central claim.', hint: 'Push e4.', ideaTag: 'Center' },
          { san: 'e5', note: 'Black replies symmetrically.' },
          { san: 'Nf3', note: 'Develop attacking e5.', hint: 'Play Nf3.', ideaTag: 'Tempo' },
          { san: 'Nc6', note: 'Guards e5.' },
          { san: 'Bb5', note: 'Challenge the c6 knight.', hint: 'Play Bb5.', ideaTag: 'Pressure' },
          { san: 'a6', note: 'Kick the bishop.' },
          {
            san: 'Bxc6',
            note: 'Trade immediately to inflict permanent doubled pawns on Black’s queenside.',
            hint: 'Capture the knight on c6.',
            ideaTag: 'Structure',
          },
          { san: 'dxc6', note: 'Black recaptures toward the center (bxc6 leaves c6 weaker).' },
          {
            san: 'O-O',
            note: 'Remember: 5. Nxe5 allows ...Qd4! So castle calmly first while keeping the position clean.',
            hint: 'Avoid the e5 trap and castle safely.',
            ideaTag: 'Avoid trap',
          },
        ],
      },
    ],
  },
  {
    id: 'scotch-game',
    name: 'Scotch Game',
    eco: 'C45',
    color: 'w',
    difficulty: 'Beginner',
    style: 'Aggressive',
    tagline: 'Blast open the center on move three — no slow maneuvering!',
    description:
      'Revived by Garry Kasparov, the Scotch challenges Black immediately with 3. d4. It leads to open, tactical games where central control and fast piece activity shine.',
    keyIdeas: [
      'Open the center early to give your pieces free highways.',
      'Recapture cleanly with Nxd4 and keep a dominant central knight.',
      'Punish slow replies by building pressure with Bc4, Nc3, and Be3.',
    ],
    dangerZones: [
      'After 4...Bc5, watch out for double pressure on your d4 knight.',
      'Avoid trading blindly when you hold a space advantage.',
    ],
    variations: [
      {
        id: 'scotch-classical',
        name: 'Open Center Main Line',
        subtitle: 'Immediate d4 break seizing initiative',
        summary: 'Fast, clear, tactical chess — you opened the board and forced Black on the defensive early.',
        steps: [
          { san: 'e4', note: 'Claim the center.', hint: 'Start with e4.', ideaTag: 'Center' },
          { san: 'e5', note: 'Black matches.' },
          { san: 'Nf3', note: 'Attack e5.', hint: 'Develop Nf3.', ideaTag: 'Tempo' },
          { san: 'Nc6', note: 'Defend e5.' },
          {
            san: 'd4',
            note: 'The Scotch! Break the center wide open immediately instead of slow buildup.',
            hint: 'Strike the center on move 3 with d4.',
            ideaTag: 'Open game',
            arrows: [{ from: 'd4', to: 'e5', color: 'amber' }],
          },
          { san: 'exd4', note: 'Black is almost forced to take.' },
          {
            san: 'Nxd4',
            note: 'Recapture centrally — your knight sits like a monster on d4!',
            hint: 'Take back with the knight.',
            ideaTag: 'Central knight',
          },
          { san: 'Bc5', note: 'Black counters by hitting the d4 knight twice.' },
          {
            san: 'Be3',
            note: 'Develop with tempo defending d4 AND setting up a sneaky discovered attack threat on c5 if Black isn’t careful!',
            hint: 'Reinforce d4 with your dark-squared bishop.',
            ideaTag: 'Develop + trap',
            arrows: [{ from: 'e3', to: 'c5', color: 'cyan' }],
          },
          { san: 'Qf6', note: 'Black keeps adding pressure onto d4.' },
          {
            san: 'c3',
            note: 'Rocks-solid reinforcement of your dominant d4 knight while opening queenside lines.',
            hint: 'Anchor d4 cleanly with the c-pawn.',
            ideaTag: 'Anchor',
          },
        ],
      },
    ],
  },
  {
    id: 'vienna-game',
    name: 'Vienna Game',
    eco: 'C25',
    color: 'w',
    difficulty: 'Sharp',
    style: 'Aggressive',
    tagline: 'A flexible, tricky surprise weapon packed with f4 attacks.',
    description:
      'Protect e4 solidly with Nc3 first — keeping the f-pawn free to smash forward with f4! Great for catching e4 e5 players off guard while keeping sound fundamentals.',
    keyIdeas: [
      'Develop Nc3 before Nf3 so the f-pawn can march to f4.',
      'Against 2...Nf6, the fierce Vienna Gambit (3. f4!) seizes the initiative.',
      'Keep central pressure and aim for devastating f-file attacks after castling.',
    ],
    dangerZones: [
      'If you play f4, make sure ...Qh4+ isn’t winning your rook on h1!',
      'Respect ...d5 counterbreaks in the center — react immediately.',
    ],
    variations: [
      {
        id: 'vienna-gambit',
        name: 'Vienna Gambit (3. f4!)',
        subtitle: 'Explosive kingside attack against ...Nf6',
        summary: 'You unleashed the feared Vienna Gambit — threatening e5 with crushing central tempo.',
        steps: [
          { san: 'e4', note: 'Open the board.', hint: 'Start with e4.', ideaTag: 'Center' },
          { san: 'e5', note: 'Black replies symmetrically.' },
          {
            san: 'Nc3',
            note: 'The Vienna! Guards e4 while keeping the f-pawn unblocked for a surprise kingside punch.',
            hint: 'Develop your queenside knight first.',
            ideaTag: 'Flexible',
          },
          { san: 'Nf6', note: 'Black develops — right into the Vienna Gambit!' },
          {
            san: 'f4',
            note: 'Fire! Strike e5 immediately and threaten e5 chasing Black’s knight back!',
            hint: 'Push the f-pawn two squares to attack e5.',
            ideaTag: 'Gambit',
            arrows: [{ from: 'f4', to: 'e5', color: 'red' }],
          },
          { san: 'd5', note: 'Black’s best defense — counterattacking the center right away.' },
          {
            san: 'fxe5',
            note: 'Take the pawn and kick the knight immediately!',
            hint: 'Capture the e5 pawn with your f-pawn.',
            ideaTag: 'Attack knight',
          },
          { san: 'Nxe4', note: 'Black jumps forward.' },
          {
            san: 'Qf3',
            note: 'Defends the danger zone on h4, eyes e4, and sets up big attacking threats!',
            hint: 'Bring the queen to f3 to challenge the e4 knight.',
            ideaTag: 'Active queen',
          },
        ],
      },
    ],
  },

  // ==================== BLACK OPENINGS ====================
  {
    id: 'sicilian-defense',
    name: 'Sicilian Defense',
    eco: 'B20',
    color: 'b',
    difficulty: 'Sharp',
    style: 'Counterattack',
    tagline: 'Chess’s fiercest weapon against 1. e4 — fight to win from move one!',
    description:
      'Instead of mirroring e5, you fight for d4 asymmetrically with 1...c5. Trading a wing pawn (c) for a center pawn (d) gives Black an extra central pawn and furious queenside counterplay.',
    keyIdeas: [
      'Trade your c-pawn for White’s d-pawn to create a central pawn majority.',
      'Use the half-open c-file for your rook (...Rc8).',
      'Watch White’s sacrifices on d5, e6, and f5 — strike back with ...d5 when ready!',
    ],
    dangerZones: [
      'Falling behind in development in the Open Sicilian can invite crushing attacks on e6 or g6.',
      'Never leave your king stuck in the center after White opens the e-file.',
    ],
    variations: [
      {
        id: 'sicilian-open',
        name: 'Open Sicilian (Classical)',
        subtitle: 'Counterattacking dynamically with ...d6 and ...Nf6',
        summary: 'You carved out the razor-sharp asymmetric battleground where Black wins tons of games.',
        steps: [
          { san: 'e4', note: 'White claims the center.' },
          {
            san: 'c5',
            note: 'The Sicilian! Fight immediately for the d4 square asymmetrically.',
            hint: 'Respond with the c-pawn to contest d4.',
            ideaTag: 'Asymmetry',
            arrows: [{ from: 'c5', to: 'd4', color: 'cyan' }],
          },
          { san: 'Nf3', note: 'White prepares d4.' },
          {
            san: 'd6',
            note: 'Solidly stops e5 while opening the diagonal for your light-squared bishop.',
            hint: 'Support e5/c5 control with d6.',
            ideaTag: 'Prophylaxis',
          },
          { san: 'd4', note: 'White cracks open the center.' },
          {
            san: 'cxd4',
            note: 'Always trade your wing c-pawn for White’s precious central d-pawn! You gain the semi-open c-file.',
            hint: 'Capture the d4 pawn with your c-pawn.',
            ideaTag: 'Half-open c-file',
          },
          { san: 'Nxd4', note: 'White centralizes the knight.' },
          {
            san: 'Nf6',
            note: 'Develop with tempo! Directly attack White’s undefended e4 pawn.',
            hint: 'Develop your kingside knight and hit e4.',
            ideaTag: 'Attack e4',
            arrows: [{ from: 'f6', to: 'e4', color: 'amber' }],
          },
          { san: 'Nc3', note: 'White defends e4.' },
          {
            san: 'a6',
            note: 'The legendary Najdorf move! Takes b5 away from White’s knights and bishops while launching future ...b5 expansion.',
            hint: 'Stop Nb5/Bb5 with a prophylactic pawn move.',
            ideaTag: 'Najdorf',
            arrows: [
              { from: 'a6', to: 'b5', color: 'green' },
              { from: 'b7', to: 'b5', color: 'cyan' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'caro-kann',
    name: 'Caro-Kann Defense',
    eco: 'B10',
    color: 'b',
    difficulty: 'Beginner',
    style: 'Solid',
    tagline: 'Ultra-reliable, easy to learn, and deadly in the endgame.',
    description:
      'Build a bulletproof base with ...c6 and strike back with ...d5! Unlike the French Defense, your light-squared bishop escapes freely to f5 BEFORE you play ...e6.',
    keyIdeas: [
      'Support ...d5 with ...c6 so your queen stays safe and central.',
      'Bring your light-squared bishop out to f5 or g4 before closing the chain with ...e6.',
      'Enjoy a rock-solid pawn structure that often crushes White in endgames.',
    ],
    dangerZones: [
      'Against the Advance Variation (3. e5), don’t leave your c8 bishop trapped inside.',
      'Watch out for early attacks on e6 or premature ...Qb6 blundering tactics.',
    ],
    variations: [
      {
        id: 'caro-classical',
        name: 'Classical Main Line',
        subtitle: 'Safe, harmonious development with ...Bf5',
        summary: 'Zero weaknesses, active light bishop, and total strategic clarity!',
        steps: [
          { san: 'e4', note: 'White starts with the king’s pawn.' },
          {
            san: 'c6',
            note: 'Quiet but deadly solid — prepares ...d5 while keeping your c8 bishop free!',
            hint: 'Prepare ...d5 with the c-pawn.',
            ideaTag: 'Prep ...d5',
          },
          { san: 'd4', note: 'White claims the full center.' },
          {
            san: 'd5',
            note: 'Challenge e4 right away!',
            hint: 'Strike e4 with the d-pawn.',
            ideaTag: 'Challenge',
            arrows: [{ from: 'd5', to: 'e4', color: 'amber' }],
          },
          { san: 'Nc3', note: 'White guards e4.' },
          {
            san: 'dxe4',
            note: 'Release the tension cleanly to open lines for your light bishop.',
            hint: 'Capture e4 with your d-pawn.',
            ideaTag: 'Open lines',
          },
          { san: 'Nxe4', note: 'White puts the knight in the center.' },
          {
            san: 'Bf5',
            note: 'The jewel of the Caro-Kann! Develop your bishop outside with tempo on White’s knight.',
            hint: 'Develop your light-squared bishop outside to attack the knight.',
            ideaTag: 'Tempo',
            arrows: [{ from: 'f5', to: 'e4', color: 'cyan' }],
          },
          { san: 'Ng3', note: 'White attacks your bishop.' },
          {
            san: 'Bg6',
            note: 'Tuck it cleanly back — still eyeing the heart of White’s queenside!',
            hint: 'Retreat safely to g6.',
            ideaTag: 'Safe diagonal',
          },
        ],
      },
      {
        id: 'caro-advance',
        name: 'Against the Advance (3. e5)',
        subtitle: 'Active bishop + ...e6 + ...c5 strike',
        summary: 'You kept the bishop outside and struck back at White’s central base.',
        steps: [
          { san: 'e4', note: 'White takes space.' },
          { san: 'c6', note: 'Prepare ...d5.', hint: 'Play c6.', ideaTag: 'Solid' },
          { san: 'd4', note: 'White expands.' },
          { san: 'd5', note: 'Challenge e4.', hint: 'Push d5.', ideaTag: 'Strike' },
          { san: 'e5', note: 'White pushes past to gain space and cramp your kingside.' },
          {
            san: 'Bf5',
            note: 'Immediately get the bishop outside BEFORE playing ...e6!',
            hint: 'Bring your light bishop to f5 right now.',
            ideaTag: 'Free bishop',
          },
          { san: 'Nf3', note: 'White develops.' },
          {
            san: 'e6',
            note: 'Lock down the center solidly — with the light bishop safely outside!',
            hint: 'Now shore up the center with e6.',
            ideaTag: 'Chain',
          },
          { san: 'Be2', note: 'White prepares castling.' },
          {
            san: 'c5',
            note: 'Always strike the base of White’s pawn chain! Pressures d4 immediately.',
            hint: 'Challenge White’s d4 pawn with c5.',
            ideaTag: 'Break',
            arrows: [{ from: 'c5', to: 'd4', color: 'amber' }],
          },
        ],
      },
    ],
  },
  {
    id: 'french-defense',
    name: 'French Defense',
    eco: 'C00',
    color: 'b',
    difficulty: 'Intermediate',
    style: 'Counterattack',
    tagline: 'Lock up the center, then blow it apart with ...c5 and ...Qb6!',
    description:
      'A gritty counterpunching defense. You protect d5 with ...e6, lure White to overextend with e5, and systematically gang up on the base of White’s pawn chain at d4.',
    keyIdeas: [
      'Pile maximum pressure onto d4 using ...c5, ...Nc6, and ...Qb6.',
      'Trade off your locked light-squared bishop or break free later with ...f6.',
      'Keep your king safe before cracking the center open.',
    ],
    dangerZones: [
      'Never forget to attack d4 — passive play lets White crush your kingside with space.',
      'Watch out for Greek Gift sacrifices (Bxh7+) after castling kingside!',
    ],
    variations: [
      {
        id: 'french-advance',
        name: 'Advance Counterattack (...c5 + ...Qb6)',
        subtitle: 'Gang up relentlessly on the d4 pawn',
        summary: 'Text-book French play — White’s center buckles under triple pressure!',
        steps: [
          { san: 'e4', note: 'White takes central space.' },
          {
            san: 'e6',
            note: 'The French! Solid support for ...d5 while neutralizing attacks on f7.',
            hint: 'Prepare ...d5 with e6.',
            ideaTag: 'Shield f7',
          },
          { san: 'd4', note: 'White builds the full pawn center.' },
          {
            san: 'd5',
            note: 'Strike straight at e4!',
            hint: 'Challenge e4 with d5.',
            ideaTag: 'Strike',
          },
          { san: 'e5', note: 'White closes the center and threatens kingside space.' },
          {
            san: 'c5',
            note: 'The #1 rule of the French Defense: smash the base of White’s pawn chain immediately!',
            hint: 'Attack the d4 base right now with c5.',
            ideaTag: 'Hit base',
            arrows: [{ from: 'c5', to: 'd4', color: 'red' }],
          },
          { san: 'c3', note: 'White reinforces d4.' },
          {
            san: 'Nc6',
            note: 'Add a second attacker directly onto d4!',
            hint: 'Develop your knight to target d4.',
            ideaTag: 'Pressure d4',
          },
          { san: 'Nf3', note: 'White defends d4 again.' },
          {
            san: 'Qb6',
            note: 'Triple pressure on d4 AND eyes b2 — forcing White into awkward defense!',
            hint: 'Swing the queen to b6 to hit d4 and b2.',
            ideaTag: 'Triple hit',
            arrows: [
              { from: 'b6', to: 'd4', color: 'amber' },
              { from: 'b6', to: 'b2', color: 'cyan' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'scandinavian-defense',
    name: 'Scandinavian Defense',
    eco: 'B01',
    color: 'b',
    difficulty: 'Beginner',
    style: 'Solid',
    tagline: 'Instant central confrontation on move one — simple and practical!',
    description:
      'Cut through mountains of theory on move 1 by challenging e4 immediately with 1...d5. After 2. exd5 Qxd5 3. Nc3, tuck the queen safely on a5 and build a Caro-Kann style fortress.',
    keyIdeas: [
      'Take control of the center right away on move 1.',
      'Retreat the queen to a5 (safe & active) or d6 after Nc3.',
      'Develop the light-squared bishop cleanly to f5 or g4 before ...e6.',
    ],
    dangerZones: [
      'Don’t leave your queen wandering — retreat cleanly to a5 and avoid losing tempos!',
      'Watch out for Bd2 discovery threats against your queen on a5.',
    ],
    variations: [
      {
        id: 'scandi-qa5',
        name: 'Modern ...Qa5 Setup',
        subtitle: 'Safe queen retreat with active piece play',
        summary: 'Clean, practical, and easy to remember — zero weaknesses and smooth development!',
        steps: [
          { san: 'e4', note: 'White grabs e4.' },
          {
            san: 'd5',
            note: 'Challenge e4 on move one! Forces immediate clarity.',
            hint: 'Attack e4 immediately with d5.',
            ideaTag: 'Challenge',
          },
          { san: 'exd5', note: 'White accepts the trade.' },
          {
            san: 'Qxd5',
            note: 'Recapture centrally — don’t worry about Nc3, your queen has a safe square waiting.',
            hint: 'Take back with the queen.',
            ideaTag: 'Recapture',
          },
          { san: 'Nc3', note: 'White develops with tempo attacking your queen.' },
          {
            san: 'Qa5',
            note: 'The classic home square! Safe from attacks while pinning/pressuring along the e1–a5 diagonal.',
            hint: 'Tuck the queen cleanly onto a5.',
            ideaTag: 'Safe home',
            arrows: [{ from: 'a5', to: 'e1', color: 'cyan' }],
          },
          { san: 'd4', note: 'White occupies the center.' },
          {
            san: 'Nf6',
            note: 'Develop actively toward e4 and d5.',
            hint: 'Bring out your kingside knight.',
            ideaTag: 'Develop',
          },
          { san: 'Nf3', note: 'White develops smoothly.' },
          {
            san: 'Bf5',
            note: 'Free your light-squared bishop before locking the pawn chain with ...e6!',
            hint: 'Develop your light bishop outside to f5.',
            ideaTag: 'Active bishop',
          },
        ],
      },
    ],
  },
  {
    id: 'kings-indian',
    name: "King's Indian Defense",
    eco: 'E60',
    color: 'b',
    difficulty: 'Sharp',
    style: 'Counterattack',
    tagline: 'Let White build a giant center — then burn it down with a kingside storm!',
    description:
      'Hypermodern fireworks made famous by Bobby Fischer and Garry Kasparov. You fianchetto your dark bishop onto g7, castle fast, and smash White’s center with ...e5 and ...f5!',
    keyIdeas: [
      'Give your dark-squared bishop the mighty h8–a1 sniper diagonal (g7).',
      'Castle quickly, then strike White’s center with ...e5 (or ...c5).',
      'When the center closes (d5), unleash a kingside pawn storm (...f5, ...g5, ...h5)!',
    ],
    dangerZones: [
      'Avoid leaving the g7 bishop blocked or forgetting to strike back before White storms the queenside.',
      'In the Mar del Plata, timing ...f5 accurately is vital.',
    ],
    variations: [
      {
        id: 'kid-classical',
        name: 'Fianchetto & ...e5 Counterstrike',
        subtitle: 'Set up the sniper bishop and break the center',
        summary: 'A dynamic tiger coiled in wait — your g7 bishop rules the entire diagonal!',
        steps: [
          { san: 'd4', note: 'White opens with the queen’s pawn.' },
          {
            san: 'Nf6',
            note: 'Flexible developing move controlling e4 and d5 without committing pawns.',
            hint: 'Develop your kingside knight to stop e4.',
            ideaTag: 'Hypermodern',
          },
          { san: 'c4', note: 'White grabs more space.' },
          {
            san: 'g6',
            note: 'Prepare to fianchetto the monster King’s Indian bishop onto g7!',
            hint: 'Push g6 to open the g7 square for your bishop.',
            ideaTag: 'Fianchetto',
          },
          { san: 'Nc3', note: 'White aims for e4.' },
          {
            san: 'Bg7',
            note: 'The sniper enters! Aiming directly across the long dark-square diagonal.',
            hint: 'Place your dark bishop on the long diagonal at g7.',
            ideaTag: 'Long diagonal',
            arrows: [{ from: 'g7', to: 'a1', color: 'cyan' }],
          },
          { san: 'e4', note: 'White claims a massive-looking center — just as we want!' },
          {
            san: 'd6',
            note: 'Stops e5 immediately and prepares our counterstrike on e5.',
            hint: 'Restrain White’s e5 push with d6.',
            ideaTag: 'Restrain',
          },
          { san: 'Nf3', note: 'White develops.' },
          {
            san: 'O-O',
            note: 'Get your king out of the center early before striking back!',
            hint: 'Castle kingside smoothly.',
            ideaTag: 'Safety',
          },
          { san: 'Be2', note: 'White readies castling.' },
          {
            san: 'e5',
            note: 'Strike! Challenge White’s center right now — if 7. d5, launch ...f5 soon and attack the White king!',
            hint: 'Hit White’s center with the e-pawn.',
            ideaTag: 'Counterstrike',
            arrows: [{ from: 'e5', to: 'd4', color: 'amber' }],
          },
        ],
      },
    ],
  },
  {
    id: 'queens-gambit-declined',
    name: "Queen's Gambit Declined",
    eco: 'D30',
    color: 'b',
    difficulty: 'Intermediate',
    style: 'Classical',
    tagline: 'Stand tall against 1. d4 with timeless discipline and zero fear.',
    description:
      'One of the sturdiest defenses in chess history. You refuse to surrender the d5 square, castle smoothly, neutralize White’s pin with ...Be7, and fight back with timely ...c5 or ...e5 breaks.',
    keyIdeas: [
      'Hold d5 firmly using ...e6 and ...Nf6.',
      'Neutralize Bg5 with ...Be7 and castle swiftly.',
      'Never stay passive forever — eventually strike back with ...c5 or ...e5!',
    ],
    dangerZones: [
      'Your light-squared bishop starts cramped — plan a clean liberation (...b6 + ...Bb7 or ...dxc4 + ...Nd5).',
      'Watch out for Carlsbad minority attacks (b4-b5) in the Exchange variation.',
    ],
    variations: [
      {
        id: 'qgd-orthodox',
        name: 'Orthodox Defense',
        subtitle: 'Refuse the pawn, break the pin, castle safe',
        summary: 'Absolute classical solidity — ready to counterattack with ...c5 on your own terms!',
        steps: [
          { san: 'd4', note: 'White claims the center.' },
          {
            san: 'd5',
            note: 'Immediately contest central space and stop White from playing e4 freely.',
            hint: 'Meet d4 symmetrically with d5.',
            ideaTag: 'Stand firm',
          },
          { san: 'c4', note: 'White offers the Queen’s Gambit.' },
          {
            san: 'e6',
            note: 'Decline the gambit calmly — keep a strong pawn planted on d5!',
            hint: 'Support d5 solidly with e6.',
            ideaTag: 'Decline',
          },
          { san: 'Nc3', note: 'White attacks d5 harder.' },
          {
            san: 'Nf6',
            note: 'Develop cleanly while reinforcing d5 and guarding e4.',
            hint: 'Develop your kingside knight to guard d5.',
            ideaTag: 'Defend d5',
          },
          { san: 'Bg5', note: 'White pins your knight to weaken d5.' },
          {
            san: 'Be7',
            note: 'Calmly break the pin and prepare kingside castling!',
            hint: 'Unpin with your dark-squared bishop to e7.',
            ideaTag: 'Unpin',
          },
          { san: 'e3', note: 'White completes the base.' },
          {
            san: 'O-O',
            note: 'Safe king first — setting up ...Nbd7 and a sharp ...c5 break later!',
            hint: 'Castle early for safety.',
            ideaTag: 'Safety',
          },
        ],
      },
    ],
  },
];

// ==================== COMPACT OPENING BOOK / ECO MATCHER ====================

interface BookEntry {
  eco: string;
  name: string;
  moves: string[];
  lessonId?: string;
}

const BOOK_ENTRIES: BookEntry[] = [
  // From our rich lessons automatically
  ...OPENING_LESSONS.flatMap((lesson) =>
    lesson.variations.map((v) => ({
      eco: lesson.eco,
      name: `${lesson.name}: ${v.name.replace(/\s*\(.*?\)/g, '')}`,
      moves: v.steps.map((s) => s.san),
      lessonId: lesson.id,
    }))
  ),
  // Extra popular lines for Game Review book detection!
  { eco: 'C41', name: 'Philidor Defense', moves: ['e4', 'e5', 'Nf3', 'd6', 'd4'] },
  { eco: 'C50', name: 'Italian Game: Fried Liver', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5'], lessonId: 'italian-game' },
  { eco: 'C52', name: 'Evans Gambit', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3'], lessonId: 'italian-game' },
  { eco: 'C42', name: 'Petrov Defense', moves: ['e4', 'e5', 'Nf3', 'Nf6'] },
  { eco: 'C30', name: "King's Gambit", moves: ['e4', 'e5', 'f4'] },
  { eco: 'C20', name: 'Center Game', moves: ['e4', 'e5', 'd4'] },
  { eco: 'C44', name: 'Four Knights Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'] },
  { eco: 'B07', name: 'Pirc Defense', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'] },
  { eco: 'B06', name: 'Modern Defense', moves: ['e4', 'g6', 'd4', 'Bg7'] },
  { eco: 'B02', name: "Alekhine's Defense", moves: ['e4', 'Nf6', 'e5', 'Nd5'] },
  { eco: 'D10', name: 'Slav Defense', moves: ['d4', 'd5', 'c4', 'c6'], lessonId: 'queens-gambit' },
  { eco: 'A40', name: 'Englund Gambit', moves: ['d4', 'e5', 'dxe5'] },
  { eco: 'A10', name: 'English Opening', moves: ['c4'] },
  { eco: 'A04', name: 'Réti Opening', moves: ['Nf3', 'd5', 'c4'] },
  { eco: 'E20', name: 'Nimzo-Indian Defense', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'] },
  { eco: 'D80', name: 'Grünfeld Defense', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'] },
  { eco: 'A80', name: 'Dutch Defense', moves: ['d4', 'f5'] },
  { eco: 'B23', name: 'Closed Sicilian', moves: ['e4', 'c5', 'Nc3'], lessonId: 'sicilian-defense' },
  { eco: 'B22', name: 'Sicilian Alapin', moves: ['e4', 'c5', 'c3'], lessonId: 'sicilian-defense' },
  { eco: 'C50', name: 'Italian Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], lessonId: 'italian-game' },
  { eco: 'C60', name: 'Ruy Lopez', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], lessonId: 'ruy-lopez' },
  { eco: 'C45', name: 'Scotch Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'], lessonId: 'scotch-game' },
  { eco: 'C25', name: 'Vienna Game', moves: ['e4', 'e5', 'Nc3'], lessonId: 'vienna-game' },
  { eco: 'B20', name: 'Sicilian Defense', moves: ['e4', 'c5'], lessonId: 'sicilian-defense' },
  { eco: 'B10', name: 'Caro-Kann Defense', moves: ['e4', 'c6'], lessonId: 'caro-kann' },
  { eco: 'C00', name: 'French Defense', moves: ['e4', 'e6'], lessonId: 'french-defense' },
  { eco: 'B01', name: 'Scandinavian Defense', moves: ['e4', 'd5'], lessonId: 'scandinavian-defense' },
  { eco: 'C40', name: "King's Pawn Opening", moves: ['e4', 'e5'] },
  { eco: 'D00', name: "Queen's Pawn Opening", moves: ['d4', 'd5'] },
  { eco: 'B00', name: "King's Pawn Game", moves: ['e4'] },
  { eco: 'A40', name: "Queen's Pawn Game", moves: ['d4'] },
];

export interface OpeningMatch {
  eco: string;
  name: string;
  matchedPlies: number;
  lessonId?: string;
}

export function detectOpeningFromMoves(sans: string[]): OpeningMatch | null {
  let best: OpeningMatch | null = null;
  for (const entry of BOOK_ENTRIES) {
    if (entry.moves.length > sans.length) continue;
    let matches = true;
    for (let i = 0; i < entry.moves.length; i++) {
      if (sans[i] !== entry.moves[i]) {
        matches = false;
        break;
      }
    }
    if (matches && (!best || entry.moves.length > best.matchedPlies)) {
      best = {
        eco: entry.eco,
        name: entry.name,
        matchedPlies: entry.moves.length,
        lessonId: entry.lessonId,
      };
    }
  }
  return best;
}

export function isBookPrefixMove(sansUpToMove: string[]): boolean {
  if (sansUpToMove.length > 12) return false;
  return BOOK_ENTRIES.some((entry) => {
    if (entry.moves.length < sansUpToMove.length) return false;
    for (let i = 0; i < sansUpToMove.length; i++) {
      if (entry.moves[i] !== sansUpToMove[i]) return false;
    }
    return true;
  });
}

export function getRelatedOpeningLesson(openingName?: string): string | undefined {
  if (!openingName) return undefined;
  const lower = openingName.toLowerCase();
  const match = OPENING_LESSONS.find((l) => lower.includes(l.name.toLowerCase().split(' ')[0]));
  return match?.id;
}
