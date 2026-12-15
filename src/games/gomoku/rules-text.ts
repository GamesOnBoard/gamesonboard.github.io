import type { RuleText } from "../../core/game";
import { sizeOf } from "./engine";
import type { GomokuOptions } from "./options";

/** Gomoku rules in our own words, keyed by rule id. */
export function gomokuRules(o: GomokuOptions): RuleText[] {
  const n = sizeOf(o);
  return [
    { id: "setup", title: "Setup", summary: `The game is played on the points of a ${n}x${n} grid, which starts empty. One player has dark stones, the other light. Black plays first.` },
    { id: "place", title: "Placing a stone", summary: "On your turn you place one stone of your colour on any empty point. Stones never move and are never taken off." },
    {
      id: "win",
      title: "Winning",
      summary: o.exactFive
        ? "The first player to make an unbroken line of exactly five of their stones, across, up and down, or diagonally, wins. A line of six or more does not count."
        : "The first player to make an unbroken line of five or more of their stones, across, up and down, or diagonally, wins.",
    },
    { id: "draw", title: "Draws", summary: "If every point is filled and nobody has a winning line, the game is a draw. In practice this almost never happens." },
  ];
}
