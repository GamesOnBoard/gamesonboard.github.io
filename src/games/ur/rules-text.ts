import type { RuleText } from "../../core/game";
import { piecesOf } from "./engine";
import type { UrOptions } from "./options";

/** Royal Game of Ur rules in our own words, keyed by rule id. */
export function urRules(o: UrOptions): RuleText[] {
  const k = piecesOf(o);
  return [
    {
      id: "setup",
      title: "Setup",
      summary: `The board has twenty squares: a block of twelve, a narrow bridge of two, and a block of six. Each player has ${k} pieces waiting off the board. Dark plays along the bottom row, Light along the top row, and both share the middle row. Dark goes first.`,
    },
    {
      id: "route",
      title: "The route",
      summary: "Your pieces enter on your own row and travel four squares toward the edge, turn into the middle row and run its full length of eight squares, then turn back onto your own row for two final squares before leaving the board. The middle row is the battleground, because both players use it.",
    },
    {
      id: "roll",
      title: "Rolling",
      summary: "Throw four dice shaped like pyramids. Each lands with a marked tip up or not, so the roll is the number of marked tips: 0 to 4. A 2 is most common (6 in 16), then 1 and 3 (4 in 16 each), and 0 and 4 are rare (1 in 16 each). On a 0 you do nothing.",
    },
    {
      id: "move",
      title: "Moving",
      summary: "Move one piece exactly as many squares as you rolled. You cannot land on your own piece. If no piece can move, your turn passes.",
    },
    {
      id: "enter",
      title: "Entering",
      summary: "A new piece enters the board by moving the rolled number of squares onto your own row, counting the first square as 1.",
    },
    {
      id: "capture",
      title: "Capturing",
      summary: o.safeRosette
        ? "Landing on an opponent's piece in the middle row sends it back off the board; it must start again. Pieces on your own row are always safe, and so is a piece on the middle rosette, which cannot be landed on by the opponent."
        : "Landing on an opponent's piece in the middle row sends it back off the board; it must start again. Pieces on your own row are always safe. In this ruleset even the middle rosette offers no protection.",
    },
    {
      id: "rosette",
      title: "Rosettes",
      summary: o.safeRosette
        ? "Five squares are marked with a rosette flower: the fourth square of each player's own row, the end square of each player's own row, and the middle square of the shared row. Landing on a rosette gives you another roll. The middle rosette is also a safe square."
        : "Five squares are marked with a rosette flower: the fourth square of each player's own row, the end square of each player's own row, and the middle square of the shared row. Landing on a rosette gives you another roll.",
    },
    {
      id: "exit",
      title: "Leaving the board",
      summary: o.exactExit
        ? "A piece leaves the board by moving exactly one square past the last square. A roll that would carry it further cannot be used for that piece."
        : "A piece leaves the board with any roll that carries it past the last square.",
    },
    {
      id: "win",
      title: "Winning",
      summary: `The first player to bring all ${k} pieces around the route and off the board wins.`,
    },
    {
      id: "limit",
      title: "Length limit (ours)",
      summary: "To keep replays finite, we call a game a draw after 2,000 turns. Real games never get close.",
    },
  ];
}
