// Every text that a sign in the city can show. The page and its workers draw them in this order, so both get one layout.
import { LOTS, tileRandom } from './city';
import type { Lot } from './city';
import { STOPS, signText } from './stops';

/** Names over the shop doors, in map order. */
export const SHOP_NAMES = [
  'PAWN SHOP', 'ROOK & CO', 'BISHOP BOOKS', 'E4 ESPRESSO', 'QUEENS BAKERY', 'CHECKMATE CAFE', 'KINGS ARMS', 'CASTLE KEYS', 'THE FORK',
  'ZUGZWANG YOGA', 'GAMBIT GROCER', 'FILE & RANK', 'STALEMATE BAR', 'ENDGAME ANTIQUES', 'PIN & SKEWER', 'KNIGHT CAP INN', 'TEMPO CLOCKS',
  'OPEN FILE PRESS', 'BLUNDER BROS', 'EN PASSANT TAXIS', 'SICILIAN PIZZA', 'LUCENA LUMBER', 'FIANCHETTO SHOES', 'SWISS SYSTEM',
];

/** Names on the street signs. */
export const STREET_NAMES = ['KINGS ROAD', 'QUEENS ROAD', 'ROOK LANE', 'BISHOPSGATE', 'KNIGHT ST', 'PAWN ROW'];

/** Names on the factory gates. */
export const WORKS_NAMES = ['ROOK WORKS', 'PAWN FOUNDRY', 'BOARD MILL'];

/** Posters on the billboards; some of them point to the person who made the city. */
export const POSTERS = ['BUILT BY ANU', 'GITHUB: ASIGDEL29', 'CASTLE EARLY', 'KNIGHTS WANTED', 'RIDE THE DIRT MILE', 'PLAY WHITE TODAY'];

/** Giant chess piece on the plinth of a statue. */
export const statueKind = ({ x, y }: Lot) => (['pawn', 'rook', 'knight', 'bishop', 'queen', 'king'] as const)[Math.floor(tileRandom(x, y, 6) * 6)];

/** Text on the plinth of a statue. */
export const statueText = (lot: Lot): string => `${statueKind(lot).toUpperCase()} OF ${'ABCDEFGH'[lot.x % 8]}${(lot.y % 8) + 1}`;

/** All texts, in the order of their places in the sign texture. */
export const ALL_TEXTS: string[] = [...new Set([
  'TAXI', 'MATE IN 2', 'YOUR MOVE', 'BLACK TOWER', 'WHITE TOWER', 'FIRE STATION', 'POLICE', 'OPENING SCHOOL', 'HOSPITAL',
  'RANK & FILE UNIVERSITY', 'CASTLE POWER', 'THE GRAND EXCHANGE', 'CITY HALL', 'MUSEUM OF CAPTURED PIECES', 'ENDGAME THEATRE', 'CHESS CLUB',
  "ANU'S GARAGE", 'CASTLING AIR', 'FUN FAIR', 'THE ARENA', 'GRAND BOARD STEEL', 'ROYAL LODGE', 'MOUNT CAISSA', 'ROOK TOWER', 'PAWN & PARTNERS',
  'DIRT MILE', 'THE SQUARE', 'RIDES',
  ...SHOP_NAMES, ...STREET_NAMES, ...WORKS_NAMES, ...POSTERS, ...STOPS.map(({ id }) => signText(id)),
  ...LOTS.filter((lot) => lot.code === '*').map(statueText),
])];
