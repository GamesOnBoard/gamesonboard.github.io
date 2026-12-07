import type { RuleText } from "../../core/game";
import { dims } from "./engine";
import type { FourRowOptions } from "./options";

/** Four in a Row rules in our own words, keyed by rule id. */
export function fourRowRules(o: FourRowOptions): RuleText[] {
  const { cols, rows } = dims(o);
  return [
    {
      id: "setup",
      title: "Setup",
      summary: `An upright grid of ${cols} columns and ${rows} rows stands between the players, empty at the start. Each player has discs of one colour. Dark goes first.`,
    },
    {
      id: "drop",
      title: "Dropping a disc",
      summary: "On your turn you drop one disc into any column that is not full. It falls to the lowest empty space in that column. You cannot skip a turn.",
    },
    {
      id: "pop",
      title: "Pulling from the bottom",
      summary: o.pop
        ? "Instead of dropping a disc, you may pull one of your own discs out of the bottom row. Every disc above it in that column drops down one space."
        : "In this ruleset discs stay where they land; nothing is ever taken out.",
    },
    {
      id: "win",
      title: "Winning",
      summary: o.pop
        ? "The first player to have four of their discs in a straight line, across, up and down, or diagonally, wins. If a pull lines up four for both players at once, the player who pulled wins; if it only lines up the opponent's four, the opponent wins."
        : "The first player to have four of their discs in a straight line, across, up and down, or diagonally, wins.",
    },
    {
      id: "draw",
      title: "Draws",
      summary: o.pop
        ? `With pulling allowed the grid never really fills, so we call the game a draw after ${cols * rows * 2} turns without a winner. This limit is ours.`
        : "If the grid fills up and nobody has four in a line, the game is a draw.",
    },
  ];
}
