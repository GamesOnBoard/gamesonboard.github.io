import type { RuleText } from "../../core/game";
import { sizeOf } from "./engine";
import type { DotsOptions } from "./options";

/** Dots and Boxes rules in our own words, keyed by rule id. */
export function dotsRules(o: DotsOptions): RuleText[] {
  const n = sizeOf(o);
  return [
    {
      id: "setup",
      title: "Setup",
      summary: `The game starts with a ${n + 1}-by-${n + 1} grid of dots, which marks out ${n * n} boxes.${o.border ? " In this ruleset the outer border is already drawn." : " No lines are drawn yet."} Dark draws first.`,
    },
    {
      id: "draw",
      title: "Drawing a line",
      summary: "On your turn you draw one line joining two dots that sit next to each other, across or up and down, where no line is drawn yet. Diagonals are not allowed.",
    },
    {
      id: "claim",
      title: "Claiming a box",
      summary: "If your line closes the fourth side of a box (or two boxes at once), you claim it and must draw another line. Your turn only ends when you draw a line that closes nothing.",
    },
    {
      id: "end",
      title: "End of the game",
      summary: "When every line is drawn, every box has been claimed. Whoever claimed more boxes wins; equal counts are a draw.",
    },
  ];
}
