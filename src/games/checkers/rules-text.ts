import type { RuleText } from "../../core/game";
import { MAX_PLIES } from "./engine";
import type { CheckersOptions } from "./options";

/**
 * Rule summaries in our own words, keyed by rule id. A publisher's official
 * wording can later replace any entry without touching the engine.
 * Some entries change with the rule switches, so text is built per option set.
 */
export function checkersRules(o: CheckersOptions): RuleText[] {
  const n = o.boardSize;
  const pieces = n === 8 ? 12 : 20;
  const first = o.firstPlayer === 0 ? "Dark" : "Light";
  return [
    {
      id: "setup",
      title: "Setup",
      summary: `The game is played on the dark squares of a ${n}x${n} board. Each player starts with ${pieces} pieces, called men, on the dark squares of the ${n === 8 ? 3 : 4} rows nearest them. ${first} moves first, and players then take turns.`,
    },
    {
      id: "move.man",
      title: "Moving a man",
      summary:
        "A man moves one square diagonally forward, toward the opponent's side, onto an empty dark square.",
    },
    {
      id: "move.king",
      title: "Moving a king",
      summary: o.flyingKings
        ? "A king moves diagonally forward or backward, any number of empty squares, like a bishop in chess. These are called flying kings."
        : "A king moves one square diagonally, forward or backward, onto an empty square.",
    },
    {
      id: "capture.man",
      title: "Capturing with a man",
      summary: o.menCaptureBackward
        ? "A man captures by jumping diagonally over an opponent's piece next to it, forward or backward, onto the empty square just beyond. The jumped piece is removed."
        : "A man captures by jumping diagonally forward over an opponent's piece next to it, onto the empty square just beyond. The jumped piece is removed. Men cannot capture backward.",
    },
    {
      id: "capture.king",
      title: "Capturing with a king",
      summary: o.flyingKings
        ? "A king captures from a distance: it travels along a diagonal, jumps a single opponent piece, and may land on any empty square beyond it."
        : "A king captures like a man, by jumping over an adjacent opponent piece onto the empty square beyond, but it may jump forward or backward.",
    },
    {
      id: "capture.multi",
      title: "Multiple jumps",
      summary:
        "If, after a jump, the same piece can jump again, it keeps going in the same turn. Captured pieces are removed only when the move ends, and no piece can be jumped twice.",
    },
    {
      id: "capture.mandatory",
      title: "Captures are mandatory",
      summary: o.mandatoryCapture
        ? "If any of your pieces can capture, you must capture this turn, and you must finish every jump of the sequence you choose. You may choose which capture to make."
        : "In this ruleset, captures are optional: you may make an ordinary move even when a jump is available.",
    },
    {
      id: "capture.longest",
      title: "Take the most pieces",
      summary: o.longestCapture
        ? "When several captures are possible, you must choose one that removes the greatest number of pieces. Kings and men count the same."
        : "In this ruleset you may choose any capture, even one that takes fewer pieces than another.",
    },
    {
      id: "promotion",
      title: "Becoming a king",
      summary:
        "A man that ends its move on the far row, the opponent's back row, is crowned and becomes a king. In real play, a second piece is stacked on top to mark it." +
        (o.menCaptureBackward
          ? " If the man only passes through the far row in the middle of a multiple jump, it stays a man."
          : " If a man reaches the far row by a jump, its turn ends there."),
    },
    {
      id: "win.no-moves",
      title: "Winning",
      summary:
        "You win when your opponent cannot move on their turn, either because all their pieces are captured or because every piece they have is blocked.",
    },
    {
      id: "draw.quiet-moves",
      title: "Draws",
      summary: `The game is a draw when neither player can make progress. Here, a game is drawn after ${o.drawAfterQuietPlies / 2} moves each with no capture and no man moved. Players can also agree to a draw.`,
    },
    {
      id: "limit",
      title: "Length limit (ours)",
      summary: `A game that reaches ${MAX_PLIES / 2} moves each without a result is called a draw. Real games never last that long; the limit is ours, so a simulation always ends.`,
    },
  ];
}

export function ruleById(o: CheckersOptions, id: string): RuleText {
  const r = checkersRules(o).find((x) => x.id === id);
  if (!r) throw new Error(`Unknown rule id ${id}`);
  return r;
}
