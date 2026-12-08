import type { RuleText } from "../../core/game";
import { sizeOf } from "./engine";
import type { TaflOptions } from "./options";

/** Tafl rules in our own words, keyed by rule id. */
export function taflRules(o: TaflOptions): RuleText[] {
  const n = sizeOf(o);
  return [
    {
      id: "setup",
      title: "Setup",
      summary: o.tablut
        ? `A ${n} by ${n} board. The king stands on the centre square, the throne, with eight defenders around him in a cross. Sixteen attackers stand in groups of four in the middle of each edge. The attackers move first.`
        : `A ${n} by ${n} board. The king stands on the centre square, the throne, with four defenders next to him. Eight attackers stand two on each arm of the cross, out to the edges. The attackers move first.`,
    },
    {
      id: "move",
      title: "Moving",
      summary: "Every piece, the king included, moves like a rook in chess: any number of empty squares in a straight line, along a row or a column. Pieces never jump. A piece may pass over the empty throne but only the king may stop on it.",
    },
    {
      id: "squares",
      title: "Special squares",
      summary: o.edgeEscape
        ? "The centre square is the throne. Only the king may stop there. An empty throne is hostile: it helps capture pieces of either side, and it always helps capture attackers."
        : "The centre square and the four corners are special. Only the king may stop on them. The corners, and the throne when empty, are hostile: they help capture pieces next to them. The throne always helps capture attackers.",
    },
    {
      id: "capture",
      title: "Capturing",
      summary: "You capture an enemy piece by moving so that it is trapped between two of your pieces in a straight line, across or up and down, or between one of your pieces and a hostile square. Only the moving side captures: a piece may safely move into a gap between two enemies. The king may take part in captures for the defenders.",
    },
    {
      id: "king",
      title: "Capturing the king",
      summary: o.strongKing
        ? "The king is captured when attackers surround him on all four sides. A hostile throne or corner next to him counts as one of the sides."
        : "On or right next to the throne, the king is captured only when attackers surround him on all four sides (the throne counts as one side). Anywhere else, two attackers trapping him in a line are enough, just like any other piece.",
    },
    {
      id: "win",
      title: "Winning",
      summary: o.edgeEscape
        ? "The defenders win if the king reaches any square on the edge of the board. The attackers win by capturing the king."
        : "The defenders win if the king reaches one of the four corner squares. The attackers win by capturing the king.",
    },
    {
      id: "stuck",
      title: "No legal move",
      summary: "A side that cannot make any move on its turn loses.",
    },
    {
      id: "limit",
      title: "Repetition and length limit (ours)",
      summary: "Tafl games can circle forever, so we call a game a draw when the same position comes up a third time with the same side to move, or after 200 moves without a winner. Both limits are ours; players often agree on a draw by repetition.",
    },
  ];
}
