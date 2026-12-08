import type { RuleText } from "../../core/game";
import { MAX_PLIES } from "./engine";
import type { ChessOptions } from "./options";

/** Chess rules in our own words, keyed by rule id. */
export function chessRules(o: ChessOptions): RuleText[] {
  return [
    {
      id: "setup",
      title: "Board and setup",
      summary: o.pawnsOnly
        ? "An 8 by 8 board. In this learning game each side has only a king and eight pawns, set up as in normal chess. White moves first."
        : "An 8 by 8 board with a light square in each player's right-hand corner. Each side has a king, a queen, two rooks, two bishops, two knights and eight pawns. White moves first.",
    },
    { id: "pawn", title: "Pawn", summary: "Moves one square straight forward, or two squares from its starting square if both are empty. Captures one square diagonally forward. Never moves backward." },
    { id: "knight", title: "Knight", summary: "Jumps in an L shape: two squares in one direction, then one square to the side. It is the only piece that can jump over others." },
    { id: "bishop", title: "Bishop", summary: "Moves any number of empty squares diagonally, so it always stays on squares of one colour." },
    { id: "rook", title: "Rook", summary: "Moves any number of empty squares along a rank or file." },
    { id: "queen", title: "Queen", summary: "Moves any number of empty squares in a straight line: along a rank, a file or a diagonal." },
    { id: "king", title: "King", summary: "Moves one square in any direction. It may never move to a square where it could be captured." },
    { id: "capture", title: "Capturing", summary: "A piece captures by moving onto a square held by an enemy piece, which is removed. Pieces cannot move through other pieces, except the knight." },
    {
      id: "castle",
      title: "Castling",
      summary: o.noCastling
        ? "Castling is switched off in this version."
        : "Once per game a king may castle: it moves two squares toward one of its rooks, and that rook jumps to the square the king crossed. Neither piece may have moved before, the squares between must be empty, and the king may not be in check, cross an attacked square or end in check.",
    },
    { id: "enpassant", title: "En passant", summary: "If a pawn moves two squares and lands beside an enemy pawn, that enemy pawn may capture it on the very next move as if it had moved only one square." },
    { id: "promote", title: "Promotion", summary: "A pawn that reaches the far rank is replaced by a queen, rook, bishop or knight of the same colour. Most players choose a queen." },
    { id: "check", title: "Check", summary: "A king under attack is in check. You must get out of check at once, and you may never make a move that leaves your own king in check." },
    { id: "win", title: "Checkmate", summary: "You win by checkmate: the enemy king is in check and no legal move gets it out." },
    {
      id: "draw",
      title: "Draws",
      summary: `${o.stalemateWins ? "In this version a player who has no legal move while not in check loses: the stalemating side wins. " : "A player who has no legal move while not in check is stalemated, and the game is a draw. "}The game is also drawn when the same position comes up three times, after 50 moves by each side without a capture or pawn move, or when neither side has enough pieces left to checkmate.`,
    },
    { id: "limit", title: "Length limit (ours)", summary: `We call a game a draw after ${MAX_PLIES / 2} moves each. The limit is ours.` },
  ];
}
