import type { RuleText } from "../../core/game";
import { MAX_PLIES, QUIET_LIMIT } from "./engine";
import type { XiangqiOptions } from "./options";

/** Xiangqi rules in our own words, keyed by rule id. */
export function xiangqiRules(o: XiangqiOptions): RuleText[] {
  return [
    {
      id: "setup",
      title: "Board and setup",
      summary: `Pieces stand on the points where lines cross: 9 files by 10 ranks. A river splits the board in half, and each side has a 3 by 3 palace marked with a cross. Each side has a general, two advisors, two elephants, two horses, two chariots${o.noCannons ? "" : ", two cannons"} and five soldiers. Red moves first.${o.noCannons ? " In this learning game the cannons are left out." : ""}`,
    },
    { id: "general", title: "General", summary: "Moves one point up, down, left or right, and must stay inside its palace. The two generals may never face each other on the same file with nothing in between." },
    { id: "advisor", title: "Advisor", summary: "Moves one point diagonally, and must stay inside its palace." },
    { id: "elephant", title: "Elephant", summary: "Moves exactly two points diagonally. It cannot jump: if the point in between is taken, that move is blocked. Elephants never cross the river." },
    { id: "horse", title: "Horse", summary: "Moves one point straight, then one point diagonally away from where it started, like a chess knight. Unlike a knight, it is blocked if the first point is taken." },
    { id: "chariot", title: "Chariot", summary: "Moves any number of points along a file or rank, like a chess rook." },
    ...(o.noCannons ? [] : [{ id: "cannon", title: "Cannon", summary: "Moves like a chariot when it does not capture. To capture, it must jump over exactly one piece of either colour (the screen) and land on the enemy piece beyond it." }]),
    { id: "soldier", title: "Soldier", summary: "Moves one point forward. After crossing the river it may also move one point sideways. It never moves backward." },
    { id: "capture", title: "Capturing", summary: "A piece captures by moving onto a point held by an enemy piece, which is removed. Every piece captures the way it moves, except the cannon." },
    { id: "check", title: "Check", summary: "A general that is under attack is in check. You may never make a move that leaves your own general in check, including a move that leaves the two generals facing each other on an open file." },
    {
      id: "win",
      title: "Winning",
      summary: o.stalemateDraw
        ? "You win by checkmate: the enemy general is in check and no move saves it. In this version a side with no legal move that is not in check draws."
        : "You win by checkmate: the enemy general is in check and no move saves it. Unlike Western chess, a side with no legal move at all also loses.",
    },
    {
      id: "limit",
      title: "Length limit (ours)",
      summary: `We call a game a draw after ${MAX_PLIES / 2} moves each, or after ${QUIET_LIMIT / 2} moves each without a capture. Tournament rules use repetition rules about perpetual check and chasing instead; we leave those out.`,
    },
  ];
}
