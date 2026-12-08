import type { RuleText } from "../../core/game";
import { GEESE_NEEDED, MAX_PLIES } from "./engine";
import type { FoxGeeseOptions } from "./options";

/** Fox and Geese rules in our own words, keyed by rule id. */
export function foxGeeseRules(o: FoxGeeseOptions): RuleText[] {
  const geese = o.seventeen ? 17 : 13;
  return [
    {
      id: "setup",
      title: "Setup",
      summary: `The board is a cross of 33 points joined by lines. ${geese} geese fill the top of the cross${o.seventeen ? " and the outer ends of the middle row" : ""}, and the fox starts on the centre point. One player is the geese, the other the fox. The geese move first.`,
    },
    {
      id: "board",
      title: "The lines",
      summary: o.diagonals
        ? "Pieces move along the drawn lines: across, up and down, and along the diagonal lines that run through every other point."
        : "Pieces move only along rows and columns. There are no diagonal lines in this version.",
    },
    { id: "geese", title: "Moving a goose", summary: "On their turn the geese move one goose one point along a line to an empty point: forward or sideways, never backward. Geese never jump or capture." },
    { id: "fox", title: "Moving the fox", summary: "The fox moves one point along a line in any direction, forward or backward." },
    {
      id: "jump",
      title: "Capturing",
      summary: `The fox captures by jumping over a goose next to it, along a line, onto the empty point right behind it. The goose is removed. The fox may keep jumping in the same turn while it can, and may stop whenever it likes. ${o.forcedJump ? "In this version the fox must jump when it can." : "The fox is never forced to jump."}`,
    },
    {
      id: "win",
      title: "Winning",
      summary: `The geese win by trapping the fox so it cannot move. The fox wins by capturing geese until fewer than ${GEESE_NEEDED} are left, too few to trap it. The fox also wins if the geese have no move, or if it gets behind every goose: geese cannot move backward, so they could never trap it.`,
    },
    {
      id: "repeat",
      title: "Repetition (ours)",
      summary: "If the same position comes up a third time with the same side to move, the game is a draw. Old rule books say nothing about it; without it the two sides could shuffle back and forth forever.",
    },
    {
      id: "limit",
      title: "Length limit (ours)",
      summary: `We call a game a draw after ${MAX_PLIES / 2} moves each. The limit is ours.`,
    },
  ];
}
