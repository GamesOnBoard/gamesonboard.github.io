import type { RuleText } from "../../core/game";
import { komi, maxPlies, sizeOf } from "./engine";
import type { GoOptions } from "./options";

/** Go rules in our own words, keyed by rule id. */
export function goRules(o: GoOptions): RuleText[] {
  const n = sizeOf(o);
  return [
    { id: "setup", title: "Setup", summary: `The game is played on the ${n * n} points where the lines of a ${n}x${n} grid cross. The board starts empty. Black plays first; White receives ${komi(o)} points (komi) to make up for moving second.` },
    { id: "place", title: "Placing a stone", summary: "On your turn you place one stone of your colour on any empty point, or pass. Stones never move once placed. Stones of one colour that touch along the lines form a group." },
    { id: "capture", title: "Liberties and capture", summary: "The empty points touching a group are its liberties. When your stone takes the last liberty of an opposing group, that whole group is captured and removed. You may not play a stone that leaves your own group with no liberties, unless it captures something." },
    { id: "ko", title: "Ko", summary: "If a move captures exactly one stone and could be answered by immediately recapturing one stone back, repeating the position, that recapture is not allowed on the very next turn. The other player must play elsewhere first." },
    { id: "pass", title: "Passing", summary: "You may pass instead of placing a stone. When both players pass in a row, the game ends." },
    {
      id: "score",
      title: "Scoring",
      summary: o.territory
        ? `Each player counts the empty points surrounded only by their stones, plus the stones they captured. White adds ${komi(o)}. Higher total wins. Our bots play until the dead stones are actually captured, so every stone left on the board counts as alive.`
        : `Each player counts their stones on the board plus the empty points surrounded only by their stones. White adds ${komi(o)}. Higher total wins; the half point means there are no draws. Our bots play until the dead stones are actually captured, so every stone left on the board counts as alive.`,
    },
    {
      id: "limit",
      title: "Length limit (ours)",
      summary: `A game that reaches ${maxPlies(n)} moves in all without both players passing is stopped and scored as it stands. Real games end long before that; the limit is ours, so a simulation always ends.`,
    },
  ];
}
