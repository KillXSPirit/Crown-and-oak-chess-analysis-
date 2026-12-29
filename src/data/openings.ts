import { Chess } from 'chess.js';
import type { OpeningVariation } from '../types/chess';

const RAW_OPENINGS: Omit<OpeningVariation, 'finalFen'>[] = [
  // 1. Alien Gambit
  {
    id: 'alien-gambit-main',
    openingGroup: 'Alien Gambit',
    name: 'Alien Gambit: Main Line Sacrifice',
    eco: 'B15',
    category: 'Gambits',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nf6', 'Ng5', 'h6', 'Nxf7'],
    description: 'White sacrifices a knight on f7 to rip open Black’s kingside and launch a ferocious initiative against the exposed king.',
    keyIdeas: ['After 6...Kxf7 7. Nf3, target e5 and f7', 'Follow up with Bd3, Qe2, and Ne5+', 'Black must defend accurately with ...e6 or ...g6'],
  },
  {
    id: 'alien-gambit-bf5',
    openingGroup: 'Alien Gambit',
    name: 'Alien Gambit: 5...Bf5 Line',
    eco: 'B15',
    category: 'Gambits',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nf6', 'Ng5', 'Bf5', 'Bc4', 'e6', 'Nxf7'],
    description: 'When Black develops the bishop to f5 before kicking the knight, White still strikes on f7 with Bc4 already eyeing e6.',
    keyIdeas: ['Pressure both f7 and e6 immediately', 'Use the dark-squared bishop and queen on f3/e2', 'Keep Black’s king stranded in the center'],
  },
  {
    id: 'alien-gambit-setup',
    openingGroup: 'Alien Gambit',
    name: 'Alien Gambit: 5. Ng5 Setup',
    eco: 'B15',
    category: 'Gambits',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nf6', 'Ng5'],
    description: 'White shifts the knight to g5 aiming for an aggressive tactical sacrifice on f7 against Black’s kingside.',
    keyIdeas: ['Prepare Nxf7 sacrifice after ...h6', 'Bc4 targeting f7 and e6', 'Unleash relentless kingside pressure'],
  },

  // 2. Caro-Kann Defence
  {
    id: 'caro-kann-base',
    openingGroup: 'Caro-Kann Defence',
    name: 'Caro-Kann Defence',
    eco: 'B10',
    category: 'Defences',
    moves: ['e4', 'c6'],
    description: 'Resilient and solid defence where Black prepares ...d5 on move 2 with pawn support.',
    keyIdeas: ['Prepare ...d5 break', 'Maintain solid pawn structure', 'Develop bishop freely outside chain'],
  },
  {
    id: 'caro-kann-exchange',
    openingGroup: 'Caro-Kann Defence',
    name: 'Caro-Kann: Exchange Variation',
    eco: 'B13',
    category: 'Defences',
    moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5'],
    description: 'White relieves central tension with 3. exd5, leading to harmonious piece play with Bd3 and c3.',
    keyIdeas: ['Carlsbad pawn structure', 'Minority attack on queenside', 'Active piece maneuvering'],
  },
  {
    id: 'caro-kann-advance-5',
    openingGroup: 'Caro-Kann Defence',
    name: 'Caro-Kann: Advance Variation',
    eco: 'B12',
    category: 'Defences',
    moves: ['e4', 'c6', 'd4', 'd5', 'e5'],
    description: 'White gains central space with 3. e5, cramping Black while Black develops ...Bf5 or ...c5.',
    keyIdeas: ['Play ...Bf5 before ...e6', 'Counterattack with ...c5 and ...Qb6', 'Pressure White’s d4-e5 center'],
  },
  {
    id: 'caro-kann-classical',
    openingGroup: 'Caro-Kann Defence',
    name: 'Caro-Kann: Classical Variation',
    eco: 'B18',
    category: 'Defences',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6', 'Nf3', 'Nd7'],
    description: 'Solid positional defence where Black solves the light-squared bishop problem before playing ...e6.',
    keyIdeas: ['Preserve the light-squared bishop on h7', 'Control e4 and prepare ...c5 break', 'Castle queenside or kingside safely'],
  },
  {
    id: 'caro-kann-advance',
    openingGroup: 'Caro-Kann Defence',
    name: 'Caro-Kann: Advance Variation (Short)',
    eco: 'B12',
    category: 'Defences',
    moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'Be2', 'c5', 'Be3', 'Qb6'],
    description: 'White claims space with 3. e5 while Black develops the bishop outside the pawn chain and attacks d4.',
    keyIdeas: ['Challenge White’s d4-e5 chain with ...c5', 'White aims for space advantage and kingside play', 'Dynamic queen pressure on b2 and d4'],
  },
  {
    id: 'caro-kann-panov',
    openingGroup: 'Caro-Kann Defence',
    name: 'Caro-Kann: Panov-Botvinnik Attack',
    eco: 'B13',
    category: '1. e4',
    moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'c4', 'Nf6', 'Nc3', 'e6', 'Nf3', 'Bb4'],
    description: 'White accepts an isolated queen’s pawn in exchange for rapid piece activity and open central files.',
    keyIdeas: ['Active piece play against the IQP structure', 'Control the e5 outpost', 'Pressure along the c-file and central diagonals'],
  },

  // 3. Sicilian Defence
  {
    id: 'sicilian-najdorf',
    openingGroup: 'Sicilian Defence',
    name: 'Sicilian Defence: Najdorf Variation',
    eco: 'B90',
    category: 'Defences',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
    description: 'The most combative Sicilian system, controlling b5 while keeping flexible central pawn plans with ...e5 or ...e6.',
    keyIdeas: ['Prevent Bb5+ and Nb5 leaps with ...a6', 'Prepare queenside expansion with ...b5', 'Counterattack down the semi-open c-file'],
  },
  {
    id: 'sicilian-dragon',
    openingGroup: 'Sicilian Defence',
    name: 'Sicilian Defence: Dragon Variation',
    eco: 'B70',
    category: 'Defences',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7'],
    description: 'Black fianchettoes the dark-squared bishop onto the a1–h8 diagonal, setting up sharp opposite-side castling battles.',
    keyIdeas: ['Monster bishop on g7 targeting b2 and c3', 'Yugoslav Attack race: White pushes h4-h5 vs Black’s ...Rc8 and ...Nc4', 'Exchange sacrifices on c3 are thematic'],
  },
  {
    id: 'sicilian-sveshnikov',
    openingGroup: 'Sicilian Defence',
    name: 'Sicilian Defence: Sveshnikov Variation',
    eco: 'B33',
    category: 'Defences',
    moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6'],
    description: 'Black accepts a backward d6 pawn and weak d5 square to gain active bishop pair play and kingside ...f5 breaks.',
    keyIdeas: ['Drive White’s knight from b5 with ...a6', 'Fight for d5 and prepare ...f5', 'Dynamic imbalance across both wings'],
  },
  {
    id: 'sicilian-alapin',
    openingGroup: 'Sicilian Defence',
    name: 'Sicilian Defence: Alapin Variation',
    eco: 'B22',
    category: '1. e4',
    moves: ['e4', 'c5', 'c3', 'd5', 'exd5', 'Qxd5', 'd4', 'Nf6', 'Nf3', 'e6'],
    description: 'A practical anti-Sicilian aiming to build a classical pawn center with d4 without entering Open Sicilian theory.',
    keyIdeas: ['Establish a d4 pawn center supported by c3', 'Smooth development with Be2, O-O, and Na3/Nbd2', 'Black plays against the isolated d4 pawn'],
  },

  // 4. King's Indian Defence
  {
    id: 'kid-classical',
    openingGroup: "King’s Indian Defence",
    name: "King’s Indian: Classical Mar del Plata",
    eco: 'E97',
    category: 'Defences',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6'],
    description: 'Black concedes space early to launch a fierce kingside pawn storm with ...f5–f4 while White storms the queenside with c5.',
    keyIdeas: ['Opposite-wing attacks: White on c-file, Black on f/g/h files', 'Black plays ...Ne7, ...f5, ...g5–g4', 'White breaks with c5 and b4–b5'],
  },
  {
    id: 'kid-samisch',
    openingGroup: "King’s Indian Defence",
    name: "King’s Indian: Sämisch Variation",
    eco: 'E81',
    category: '1. d4',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f3', 'O-O', 'Be3', 'e5'],
    description: 'White fortifies e4 with f3, preparing queenside castling and a direct kingside attack with Qd2, g4, and h4.',
    keyIdeas: ['Rock-solid e4 support prevents ...Ng4', 'Plan Be3, Qd2, O-O-O, and g4–h4', 'Black counters with ...c5 or ...c6 and ...b5'],
  },
  {
    id: 'kid-fianchetto',
    openingGroup: "King’s Indian Defence",
    name: "King’s Indian: Fianchetto System",
    eco: 'E62',
    category: '1. d4',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nf3', 'Bg7', 'g3', 'O-O', 'Bg2', 'd6', 'O-O', 'Nc6'],
    description: 'A positional approach where White matches Black’s kingside fianchetto, neutralizing dark-square tactics.',
    keyIdeas: ['Solid kingside safety for White', 'Fight for central dark squares with Nc3 and d5', 'Long strategic maneuvering'],
  },

  // 5. Queen's Gambit
  {
    id: 'qgd-main',
    openingGroup: "Queen’s Gambit",
    name: "Queen’s Gambit Declined: Orthodox",
    eco: 'D63',
    category: '1. d4',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'Nbd7'],
    description: 'Time-tested classical defence maintaining a rock-solid d5 stronghold before liberating the c8 bishop.',
    keyIdeas: ['Maintain central tension on d5', 'Free Black’s game with ...c5 or ...e5', 'White aims for minority attack with b4–b5'],
  },
  {
    id: 'qga-main',
    openingGroup: "Queen’s Gambit",
    name: "Queen’s Gambit Accepted",
    eco: 'D26',
    category: '1. d4',
    moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4', 'c5', 'O-O', 'a6'],
    description: 'Black surrenders the center temporarily to gain rapid, unobstructed piece development and challenge d4 with ...c5.',
    keyIdeas: ['Do not cling to the c4 pawn', 'Strike back with ...c5 and ...b5', 'Active play for both light- and dark-squared bishops'],
  },
  {
    id: 'qg-slav',
    openingGroup: "Queen’s Gambit",
    name: "Queen’s Gambit: Slav Defence",
    eco: 'D15',
    category: 'Defences',
    moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'],
    description: 'Supports d5 with the c-pawn so the light-squared bishop remains free to develop outside the pawn chain.',
    keyIdeas: ['Keep c8–h3 diagonal open', 'Use ...Bf5 or ...Bg4 before playing ...e6', 'Solid pawn structure with dynamic counterplay'],
  },
  {
    id: 'qg-albin',
    openingGroup: "Queen’s Gambit",
    name: "Queen’s Gambit: Albin Countergambit",
    eco: 'D08',
    category: 'Gambits',
    moves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'Nf3', 'Nc6', 'g3', 'Be6'],
    description: 'A sharp countergambit where Black establishes an annoying wedge pawn on d4 to cramp White’s queenside.',
    keyIdeas: ['Wedge on d4 restricts Nc3 and e3', 'Watch for the Lasker Trap (...Bb4+ ideas)', 'Fast queenside castling and kingside pressure'],
  },

  // 6. Italian Game
  {
    id: 'italian-giuoco-piano-base',
    openingGroup: 'Italian Game',
    name: 'Italian Game: Giuoco Piano',
    eco: 'C50',
    category: '1. e4',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'],
    description: 'Quiet and classical game where both bishops gaze at each other’s vulnerable f-pawns.',
    keyIdeas: ['Control central dark squares', 'Prepare c3 and d4', 'Safe kingside castling'],
  },
  {
    id: 'italian-two-knights',
    openingGroup: 'Italian Game',
    name: 'Italian Game: Two Knights Defence',
    eco: 'C55',
    category: '1. e4',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'],
    description: 'Black immediately counterattacks White’s e4 pawn instead of playing passively, inviting sharp lines like Ng5.',
    keyIdeas: ['Attack e4 immediately', 'Prepare counter-attacks against Ng5 with ...d5', 'Dynamic imbalance'],
  },
  {
    id: 'italian-giuoco-piano',
    openingGroup: 'Italian Game',
    name: 'Italian Game: Giuoco Piano (Main Line)',
    eco: 'C53',
    category: '1. e4',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'a6'],
    description: 'Rich strategic middlegame focusing on central control, slow queenside expansion, and maneuvering knights via Nbd2-f1-g3.',
    keyIdeas: ['Build center slowly with c3 and d3/d4', 'Preserve the light-squared bishop via Bb3–Bc2', 'Prepare kingside play or central d4 break'],
  },
  {
    id: 'italian-evans-gambit',
    openingGroup: 'Italian Game',
    name: 'Italian Game: Evans Gambit',
    eco: 'C51',
    category: 'Gambits',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Ba5', 'd4'],
    description: 'White sacrifices the b4 pawn to gain huge tempi with c3 and d4, seizing the center and open diagonals.',
    keyIdeas: ['Rapid central takeover with d4 and Qb3', 'Exploit the a3–f8 and a2–g8 diagonals', 'Punish delayed Black castling'],
  },
  {
    id: 'italian-fried-liver',
    openingGroup: 'Italian Game',
    name: 'Italian Game: Fried Liver Attack',
    eco: 'C57',
    category: 'Gambits',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7', 'Kxf7', 'Qf3+'],
    description: 'Classical tactical storm against f7 that drags the Black king into the center under pin pressure along d5.',
    keyIdeas: ['Pin the d5 knight with Qf3+ and Nc3', 'Target d5 repeatedly to win material back with attack', 'Black’s king struggles for shelter'],
  },

  // 7. Ruy Lopez
  {
    id: 'ruy-lopez-closed',
    openingGroup: 'Ruy Lopez',
    name: 'Ruy Lopez: Closed Morphy Defence',
    eco: 'C88',
    category: '1. e4',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O'],
    description: 'The flagship classical opening of world championships, weaving subtle central and flank tension.',
    keyIdeas: ['White aims for d4 and Nbd2–f1–g3', 'Black fights for counterplay with ...Na5 and ...c5', 'Deep positional maneuvering'],
  },
  {
    id: 'ruy-lopez-berlin',
    openingGroup: 'Ruy Lopez',
    name: 'Ruy Lopez: Berlin Defence',
    eco: 'C67',
    category: 'Defences',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6', 'Bxc6', 'dxc6', 'dxe5', 'Nf5', 'Qxd8+', 'Kxd8'],
    description: 'The famous "Berlin Wall" endgame giving Black the bishop pair and resilient kingside structure.',
    keyIdeas: ['Queens come off early into a rich endgame', 'White has a 4-vs-3 kingside pawn majority', 'Black relies on the bishop pair and solid light squares'],
  },
  {
    id: 'ruy-lopez-marshall',
    openingGroup: 'Ruy Lopez',
    name: 'Ruy Lopez: Marshall Attack',
    eco: 'C89',
    category: 'Gambits',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'c3', 'd5'],
    description: 'Black sacrifices the e5 pawn for fierce piece activity and an immediate kingside attack against White’s castled king.',
    keyIdeas: ['After 9. exd5 Nxd5 10. Nxe5 Nxe5 11. Rxe5 c6', 'Black launches ...Bd6, ...Qh4, and ...Bg4', 'Long-term compensation through open files'],
  },

  // 8. London System
  {
    id: 'london-classical',
    openingGroup: 'London System',
    name: 'London System: Classical Setup',
    eco: 'D02',
    category: '1. d4',
    moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6', 'Nd2', 'e6', 'Ngf3', 'Bd6', 'Bg3'],
    description: 'Reliable, low-theory system establishing a rock-solid d4–e3–c3 pyramid and eyeing the e5 outpost.',
    keyIdeas: ['Drop bishop to g3 if challenged by ...Bd6', 'Plant knight on e5 supported by f4', 'Solid structure against almost any Black setup'],
  },
  {
    id: 'london-jobava',
    openingGroup: 'London System',
    name: 'London System: Jobava Attack',
    eco: 'D00',
    category: '1. d4',
    moves: ['d4', 'd5', 'Nc3', 'Nf6', 'Bf4', 'e6', 'Nb5', 'Na6', 'e3', 'Be7'],
    description: 'Aggressive hybrid with Nc3 and Bf4 threatening Nb5–c7 forks and rapid kingside pawn storms with g4.',
    keyIdeas: ['Immediate threat of Nb5 targeting c7', 'Flexible O-O-O and kingside attack with h4/g4', 'Dynamic piece play over static structure'],
  },
  {
    id: 'london-vs-kid',
    openingGroup: 'London System',
    name: 'London System: vs King’s Indian Setup',
    eco: 'A48',
    category: '1. d4',
    moves: ['d4', 'Nf6', 'Bf4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Qd2', 'O-O', 'O-O-O'],
    description: 'Against a fianchettoed kingside, White transitions into a 150-Attack with Qd2, Bh6, and h4–h5.',
    keyIdeas: ['Trade off Black’s g7 bishop with Bh6', 'Launch h4–h5 storm on the kingside', 'Opposite-side castling sharpness'],
  },

  // 9. French Defence
  {
    id: 'french-winawer',
    openingGroup: 'French Defence',
    name: 'French Defence: Winawer Variation',
    eco: 'C18',
    category: 'Defences',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3', 'Ne7'],
    description: 'Black pins the c3 knight and doubles White’s c-pawns, creating sharp imbalances between White’s dark-square attack and Black’s queenside targets.',
    keyIdeas: ['Attack the base of White’s pawn chain with ...c5', 'Target the doubled c-pawns on c4/c3', 'White storms the kingside dark squares with Qg4'],
  },
  {
    id: 'french-tarrasch',
    openingGroup: 'French Defence',
    name: 'French Defence: Tarrasch Variation',
    eco: 'C07',
    category: '1. e4',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'c5', 'exd5', 'Qxd5', 'Ngf3', 'cxd4', 'Bc4', 'Qd6'],
    description: 'White avoids the Winawer pin with 3. Nd2; Black immediately challenges the center with ...c5.',
    keyIdeas: ['Open central files with ...c5', 'White builds quick development against Black’s queen', 'Balanced IQP-style middlegame'],
  },
  {
    id: 'french-advance',
    openingGroup: 'French Defence',
    name: 'French Defence: Advance Variation',
    eco: 'C02',
    category: '1. e4',
    moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'],
    description: 'Classic pawn-chain battle where Black piles pressure onto d4 with ...c5, ...Nc6, and ...Qb6.',
    keyIdeas: ['Maintain d4 with c3 and Be2/Bd3', 'Black undermines d4 via ...cxd4 and ...f6', 'Watch the b2 square and tactical ...Nxd4 motifs'],
  },

  // 10. Scandinavian Defence
  {
    id: 'scandi-main',
    openingGroup: 'Scandinavian Defence',
    name: 'Scandinavian: 3...Qa5 Main Line',
    eco: 'B01',
    category: 'Defences',
    moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'Bf5'],
    description: 'Black immediately challenges e4 on move 1, retreating the queen to a5 to keep a solid Caro-Kann-like pawn structure.',
    keyIdeas: ['Develop the light-squared bishop before ...e6', 'Pin/pressure along the a5–e1 diagonal', 'Solid ...c6 and ...e6 pawn fortress'],
  },
  {
    id: 'scandi-modern',
    openingGroup: 'Scandinavian Defence',
    name: 'Scandinavian: Modern 2...Nf6',
    eco: 'B01',
    category: 'Defences',
    moves: ['e4', 'd5', 'exd5', 'Nf6', 'd4', 'Nxd5', 'Nf3', 'g6', 'Be2', 'Bg7'],
    description: 'Recaptures on d5 with the knight instead of exposing the queen early, aiming for active piece play.',
    keyIdeas: ['Avoid losing queen tempi', 'Counterattack White’s center with ...c5 or ...Bg4', 'Flexible kingside fianchetto options'],
  },
  {
    id: 'scandi-portuguese',
    openingGroup: 'Scandinavian Defence',
    name: 'Scandinavian: Portuguese Gambit',
    eco: 'B01',
    category: 'Gambits',
    moves: ['e4', 'd5', 'exd5', 'Nf6', 'd4', 'Bg4', 'f3', 'Bf5', 'c4', 'e6'],
    description: 'An energetic gambit sacrificing the d5 pawn to open lines for Black’s pieces and punish White’s f3 weakness.',
    keyIdeas: ['Rapid queenside castling and ...Bb4+ pressure', 'Target White’s weakened light squares after f3', 'Dynamic central counterplay with ...e6'],
  },

  // 11. Stafford Gambit
  {
    id: 'stafford-main',
    openingGroup: 'Stafford Gambit',
    name: 'Stafford Gambit: Main Line (...Bc5 & ...h5)',
    eco: 'C42',
    category: 'Gambits',
    moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nc6', 'Nxc6', 'dxc6', 'd3', 'Bc5', 'Be2', 'h5'],
    description: 'A venomous practical gambit where Black gives up a pawn for rapid diagonal access, open d/e files, and lethal kingside traps.',
    keyIdeas: ['Target f2 with ...Bc5 and ...Ng4', 'Launch ...h5–...Ng4–...Qh4 traps', 'Use ...Qd6/Qe7 and ...O-O-O to attack White’s king'],
  },
  {
    id: 'stafford-rosen',
    openingGroup: 'Stafford Gambit',
    name: 'Stafford Gambit: 5. Nc3 Trap Line',
    eco: 'C42',
    category: 'Gambits',
    moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nc6', 'Nxc6', 'dxc6', 'Nc3', 'Bc5', 'Bc4', 'Ng4'],
    description: 'When White develops naturally with Nc3 and Bc4, Black pounces on f2 with ...Ng4 and ...Qh4 threats.',
    keyIdeas: ['If 7. O-O Qh4 threatens mate on h2 and f2', 'Look for ...Bxf2+ and ...Nxh2 tactics', 'High-voltage tactical initiative'],
  },

  // 12. Englund Gambit
  {
    id: 'englund-main',
    openingGroup: 'Englund Gambit',
    name: 'Englund Gambit: 3...Qe7 Trap Line',
    eco: 'A40',
    category: 'Gambits',
    moves: ['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7', 'Bf4', 'Qb4+', 'Bd2', 'Qxb2'],
    description: 'Black immediately sacrifices the e-pawn to steer 1. d4 players into razor-sharp tactical traps around b2 and c1.',
    keyIdeas: ['Double-attack on e5 and b2 with ...Qb4+', 'Famous ...Bb4 pinning trap if White plays Bc3', 'White refutes cleanly with 7. Nc3 or 4. Qd5'],
  },
  {
    id: 'englund-hartlaub',
    openingGroup: 'Englund Gambit',
    name: 'Englund Gambit: Hartlaub-Charlick',
    eco: 'A40',
    category: 'Gambits',
    moves: ['d4', 'e5', 'dxe5', 'd6', 'exd6', 'Bxd6', 'Nf3', 'Nc6'],
    description: 'Black gambits a pawn on move 2 for two open central files and a quick lead in bishop development.',
    keyIdeas: ['Rapid piece activity with ...Bg4, ...Qe7, and ...O-O-O', 'Target f2 and White’s dark squares', 'Avoid dry queen’s pawn structures'],
  },

  // 13. King’s Gambit
  {
    id: 'kings-gambit-base',
    openingGroup: 'King’s Gambit',
    name: 'King’s Gambit',
    eco: 'C30',
    category: 'Gambits',
    moves: ['e4', 'e5', 'f4'],
    description: 'Romantic and aggressive opening where White sacrifices the f-pawn on move 2 to undermine e5 and open the f-file.',
    keyIdeas: ['Undermine Black’s central e5 stronghold', 'Open the f-file for the rook after castling', 'Launch a quick kingside offensive with Bc4 and d4'],
  },
  {
    id: 'kings-gambit-accepted',
    openingGroup: 'King’s Gambit',
    name: 'King’s Gambit Accepted',
    eco: 'C33',
    category: 'Gambits',
    moves: ['e4', 'e5', 'f4', 'exf4'],
    description: 'Black accepts the gambit pawn. White follows with 3. Nf3 or 3. Bc4 aiming for rapid development and central domination.',
    keyIdeas: ['Prevent ...Qh4+ with 3. Nf3', 'Regain f4 or use it to develop', 'Exploit the open center and king safety'],
  },
  {
    id: 'kings-gambit-declined',
    openingGroup: 'King’s Gambit',
    name: 'King’s Gambit Declined: Classical',
    eco: 'C30',
    category: 'Gambits',
    moves: ['e4', 'e5', 'f4', 'Bc5'],
    description: 'Black refuses the pawn and places the bishop on the dangerous a7-g1 diagonal to prevent White from castling kingside.',
    keyIdeas: ['Control the g1-a7 diagonal', 'White plays Nf3 and c3 to build a center', 'Complex tactical middlegames'],
  },
  {
    id: 'kings-gambit-falkbeer',
    openingGroup: 'King’s Gambit',
    name: 'King’s Gambit: Falkbeer Countergambit',
    eco: 'C31',
    category: 'Gambits',
    moves: ['e4', 'e5', 'f4', 'd5'],
    description: 'Black strikes in the center immediately with 2...d5 to wrest the initiative from White.',
    keyIdeas: ['Counterattack the e4 pawn', 'Open lines for rapid piece development', 'Sharp dynamic counter-tactics'],
  },

  // 14. Vienna Game
  {
    id: 'vienna-game-base',
    openingGroup: 'Vienna Game',
    name: 'Vienna Game',
    eco: 'C23',
    category: '1. e4',
    moves: ['e4', 'e5', 'Nc3'],
    description: 'White develops the queenside knight before committing the f-pawn, keeping options for f4 or slow Bc4 play.',
    keyIdeas: ['Control d5 and support e4', 'Prepare f4 Vienna Gambit or Bc4', 'Flexible King’s pawn setup'],
  },
  {
    id: 'vienna-gambit',
    openingGroup: 'Vienna Game',
    name: 'Vienna Gambit',
    eco: 'C29',
    category: 'Gambits',
    moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4'],
    description: 'A King’s Gambit with knights already in play, offering razor-sharp tactical struggles.',
    keyIdeas: ['Black usually counters with 3...d5', 'White strikes central tension', 'Attacking chances along the f-file'],
  },

  // 15. Scotch Game
  {
    id: 'scotch-game-base',
    openingGroup: 'Scotch Game',
    name: 'Scotch Game',
    eco: 'C45',
    category: '1. e4',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'],
    description: 'White immediately blows open the center on move 3, avoiding deep Ruy Lopez or Italian theory.',
    keyIdeas: ['Gain central space with early d4', 'Active piece play after 3...exd4 4. Nxd4', 'Dynamic open positions for both sides'],
  },

  // 16. English Opening
  {
    id: 'english-opening-base',
    openingGroup: 'English Opening',
    name: 'English Opening',
    eco: 'A10',
    category: '1. d4',
    moves: ['c4'],
    description: 'Hypermodern flank opening fighting for the central d5 square with the c-pawn.',
    keyIdeas: ['Control d5 without committing center pawns', 'Fianchetto light-squared bishop with g3-Bg2', 'Flexible transpositions into 1. d4 lines'],
  },

  // 17. Pirc Defence
  {
    id: 'pirc-defence-base',
    openingGroup: 'Pirc Defence',
    name: 'Pirc Defence',
    eco: 'B07',
    category: 'Defences',
    moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'],
    description: 'Hypermodern defence allowing White to build a pawn center before undermining it with pieces and ...c5 or ...e5.',
    keyIdeas: ['Fianchetto dark-squared bishop on g7', 'Target d4 with ...c5 or ...e5', 'Counterattack on the dark squares'],
  },

  // 18. Alekhine’s Defence
  {
    id: 'alekhine-defence-base',
    openingGroup: 'Alekhine’s Defence',
    name: 'Alekhine’s Defence',
    eco: 'B02',
    category: 'Defences',
    moves: ['e4', 'Nf6'],
    description: 'Black provokes White’s pawns forward to overextend and then targets them as weaknesses.',
    keyIdeas: ['Bait e5 and advance White’s pawns', 'Counterattack with ...d6 and ...c5', 'Dynamic hypermodern imbalance'],
  },

  // 19. Dutch Defence
  {
    id: 'dutch-defence-base',
    openingGroup: 'Dutch Defence',
    name: 'Dutch Defence',
    eco: 'A80',
    category: 'Defences',
    moves: ['d4', 'f5'],
    description: 'Aggressive and uncompromising reply to 1. d4, seizing control of the e4 square from move 1.',
    keyIdeas: ['Control e4 square with the f-pawn', 'Build kingside attacking setups', 'Stonewall or Leningrad structures'],
  },

  // 20. Slav Defence
  {
    id: 'slav-defence-base',
    openingGroup: 'Slav Defence',
    name: 'Slav Defence',
    eco: 'D10',
    category: 'Defences',
    moves: ['d4', 'd5', 'c4', 'c6'],
    description: 'Solid defence against the Queen’s Gambit that maintains the light-squared bishop’s freedom.',
    keyIdeas: ['Support d5 without locking in Bc8', 'Free development with ...Bf5 or ...Bg4', 'Solid central resilience'],
  },

  // 21. Grünfeld Defence
  {
    id: 'grunfeld-defence-base',
    openingGroup: 'Grünfeld Defence',
    name: 'Grünfeld Defence',
    eco: 'D80',
    category: 'Defences',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'],
    description: 'Combative response allowing White an imposing center only to blast it apart with ...Bg7 and ...c5.',
    keyIdeas: ['Sacrifice central space to attack it', 'Monster bishop on g7 blasting c3 and d4', 'Sharp counter-play down the c-file'],
  },

  // Base Opening Shortcuts for Instant Recognition
  {
    id: 'sicilian-base',
    openingGroup: 'Sicilian Defence',
    name: 'Sicilian Defence',
    eco: 'B20',
    category: 'Defences',
    moves: ['e4', 'c5'],
    description: 'The most popular and aggressive response to 1. e4, asymmetrical battle for the center.',
    keyIdeas: ['Fight for d4 without symmetry', 'Semi-open c-file counterplay', 'Unbalanced sharp positions'],
  },
  {
    id: 'french-base',
    openingGroup: 'French Defence',
    name: 'French Defence',
    eco: 'C00',
    category: 'Defences',
    moves: ['e4', 'e6'],
    description: 'Solid defence preparing 2...d5 to challenge White’s center immediately.',
    keyIdeas: ['Prepare ...d5 break', 'Counterattack with ...c5 against d4', 'Pawn chain maneuvering'],
  },
  {
    id: 'french-advance-base',
    openingGroup: 'French Defence',
    name: 'French Defence: Advance Variation',
    eco: 'C02',
    category: 'Defences',
    moves: ['e4', 'e6', 'd4', 'd5', 'e5'],
    description: 'White closes the center with 3. e5, establishing a space advantage.',
    keyIdeas: ['Pressure d4 with ...c5, ...Nc6, and ...Qb6', 'White defends d4 with c3 and Nf3', 'Closed positional battle'],
  },
  {
    id: 'scandinavian-base',
    openingGroup: 'Scandinavian Defence',
    name: 'Scandinavian Defence',
    eco: 'B01',
    category: 'Defences',
    moves: ['e4', 'd5'],
    description: 'Immediate central challenge forcing White to resolve the e4 tension on move 2.',
    keyIdeas: ['Challenge e4 directly on move 1', 'Quick queen activation or 2...Nf6', 'Open center lines'],
  },
  {
    id: 'kid-base',
    openingGroup: 'King’s Indian Defence',
    name: 'King’s Indian Defence',
    eco: 'E60',
    category: 'Defences',
    moves: ['d4', 'Nf6', 'c4', 'g6'],
    description: 'Dynamic hypermodern defence aiming for fierce kingside pawn storms.',
    keyIdeas: ['Fianchetto on g7', 'Prepare ...e5 or ...c5 strike', 'Opposite-wing attacking races'],
  },
  {
    id: 'qg-base',
    openingGroup: 'Queen’s Gambit',
    name: 'Queen’s Gambit',
    eco: 'D06',
    category: '1. d4',
    moves: ['d4', 'd5', 'c4'],
    description: 'Classical Queen’s pawn opening offering the c-pawn to establish a dominant pawn center.',
    keyIdeas: ['Offer c4 to dominate the center with e4', 'Rapid piece development', 'Classical positional chess'],
  },
  {
    id: 'italian-base',
    openingGroup: 'Italian Game',
    name: 'Italian Game',
    eco: 'C50',
    category: '1. e4',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
    description: 'One of the oldest and most respected openings, targeting the vulnerable f7 square.',
    keyIdeas: ['Target f7 with Bc4', 'Control the center with c3 and d4', 'Flexible development'],
  },
  {
    id: 'ruy-lopez-base',
    openingGroup: 'Ruy Lopez',
    name: 'Ruy Lopez',
    eco: 'C60',
    category: '1. e4',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
    description: 'The Spanish Opening, pressuring Black’s e5 pawn by pinning or attacking its Nc6 defender.',
    keyIdeas: ['Pressure Nc6 defender of e5', 'Long-term central and kingside pressure', 'Rich strategic and tactical depth'],
  },
  {
    id: 'london-base',
    openingGroup: 'London System',
    name: 'London System',
    eco: 'D00',
    category: '1. d4',
    moves: ['d4', 'd5', 'Bf4'],
    description: 'Solid, reliable system developing the dark-squared bishop outside the pawn chain before playing e3.',
    keyIdeas: ['Establish Bf4 before e3', 'Build a sturdy pyramid center with c3 and d4', 'Rock-solid harmonious development'],
  },
  {
    id: 'englund-base',
    openingGroup: 'Englund Gambit',
    name: 'Englund Gambit',
    eco: 'A40',
    category: 'Gambits',
    moves: ['d4', 'e5'],
    description: 'Shock gambit against 1. d4 trying to create immediate chaos and tactical pins.',
    keyIdeas: ['Sacrifice e5 for fast attack', 'Threaten ...Qb4+ and ...Qxb2', 'Tactical traps'],
  },
];

// Precompute final FEN for every opening variation once at module load
export const OPENINGS_CATALOG: OpeningVariation[] = RAW_OPENINGS.map((op) => {
  const chess = new Chess();
  for (const san of op.moves) {
    chess.move(san);
  }
  return {
    ...op,
    finalFen: chess.fen(),
  };
});

export const OPENING_GROUPS: string[] = Array.from(
  new Set(OPENINGS_CATALOG.map((o) => o.openingGroup))
);

/**
 * Matches the longest known opening variation matching the current board move sequence or FEN.
 */
export function detectCurrentOpening(moveSans: string[], currentFen: string): OpeningVariation | null {
  if (!moveSans || moveSans.length === 0) return null;

  let best: OpeningVariation | null = null;
  let bestScore = -1;
  let bestDiff = 999;

  for (const op of OPENINGS_CATALOG) {
    let matchCount = 0;
    const maxCheck = Math.min(op.moves.length, moveSans.length);
    for (let i = 0; i < maxCheck; i++) {
      if (op.moves[i] === moveSans[i]) {
        matchCount++;
      } else {
        break;
      }
    }

    // Must match either all moves of op.moves OR all moves of moveSans
    if (matchCount === op.moves.length || matchCount === moveSans.length) {
      const diff = Math.abs(op.moves.length - moveSans.length);
      // Higher matchCount is always preferred; if tied, closer length to moveSans wins
      if (matchCount > bestScore || (matchCount === bestScore && diff < bestDiff)) {
        best = op;
        bestScore = matchCount;
        bestDiff = diff;
      }
    }
  }

  if (best) return best;

  // Transposition match via board placement + turn + castling
  const fenKey = currentFen.split(' ').slice(0, 3).join(' ');
  for (const op of OPENINGS_CATALOG) {
    if (op.finalFen && op.finalFen.split(' ').slice(0, 3).join(' ') === fenKey) {
      return op;
    }
  }
  return null;
}
