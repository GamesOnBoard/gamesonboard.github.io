import type { RuleText } from "../../core/game";
import { sizeOf } from "./engine";
import type { ReversiOptions } from "./options";

/** Reversi rules in our own words, keyed by rule id. */
export function reversiRules(o: ReversiOptions): RuleText[] {
  const n = sizeOf(o);
  return [
    {
      id: "setup",
      title: "Setup",
      summary: o.emptyStart
        ? `The game is played on a ${n}x${n} board with discs that are dark on one side and light on the other. The board starts empty. Black goes first.`
        : `The game is played on a ${n}x${n} board with discs that are dark on one side and light on the other. Four discs start in the centre squares, two of each colour set diagonally. Black goes first.`,
    },
    {
      id: "opening",
      title: "The first four discs",
      summary: o.emptyStart
        ? "While any of the four centre squares is empty, a turn means placing a disc on one of them. Nothing flips during these first four moves."
        : "In this ruleset the four centre discs are already set out, so play starts straight away with normal moves.",
    },
    {
      id: "place",
      title: "Placing a disc",
      summary:
        "On your turn you place one disc of your colour on an empty square. It must form a straight line (across, up and down, or diagonal) with another of your discs, with one or more of your opponent's discs in between and no gaps.",
    },
    {
      id: "flip",
      title: "Flipping",
      summary:
        "Every opposing disc trapped in such a line flips to your colour. One disc can trap lines in several directions at once, and all of them flip. Discs flipped this way can flip back later.",
    },
    {
      id: "pass",
      title: "Passing",
      summary: "If you have no square where a disc would flip anything, you must pass and your opponent moves again. You may not pass while you have a legal move.",
    },
    {
      id: "end",
      title: "End of the game",
      summary: "The game ends when neither player can place a disc, usually because the board is full. Whoever has more discs of their colour on the board wins; equal counts are a draw.",
    },
  ];
}
