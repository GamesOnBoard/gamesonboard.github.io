import type { RuleText } from "../../core/game";
import { sizeOf } from "./engine";
import type { HexOptions } from "./options";

/** Hex rules in our own words, keyed by rule id. */
export function hexRules(o: HexOptions): RuleText[] {
  const n = sizeOf(o);
  return [
    {
      id: "setup",
      title: "Setup",
      summary: `The board is a ${n} by ${n} rhombus of hexagonal cells, empty at the start. Red owns the top and bottom edges, Blue owns the left and right edges. Red goes first.`,
    },
    {
      id: "place",
      title: "Placing a stone",
      summary: "On your turn you place one stone of your colour on any empty cell. Stones never move and are never captured.",
    },
    {
      id: "swap",
      title: "The swap rule",
      summary: o.swap
        ? "On Blue's first turn, instead of placing a stone, Blue may take over Red's first stone. It becomes Blue's, mirrored across the board's long diagonal so it points along Blue's direction, and Red moves next. Knowing this, Red avoids opening too strongly."
        : "In this ruleset Red's first stone always stands. Red has a big advantage from moving first.",
    },
    {
      id: "win",
      title: "Winning",
      summary: "You win by building an unbroken chain of your stones between your two edges. The chain may wind any way it likes; touching cells connect. The corner cells belong to both edges.",
    },
    {
      id: "nodraw",
      title: "No draws",
      summary: "A game of Hex can never end in a draw. Once the board is full, exactly one player has a chain, because a wall that blocks one side must itself join the other side's edges.",
    },
  ];
}
