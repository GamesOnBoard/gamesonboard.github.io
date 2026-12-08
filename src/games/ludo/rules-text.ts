import type { RuleText } from "../../core/game";
import { MAX_PLIES } from "./engine";
import type { LudoOptions } from "./options";

/** Ludo rules in our own words, keyed by rule id. */
export function ludoRules(o: LudoOptions): RuleText[] {
  return [
    {
      id: "setup",
      title: "Setup",
      summary: o.fourPlayers
        ? "Four players each own a corner yard holding four tokens. A shared track of 52 squares runs around the cross in the middle, and each colour has its own home column leading to the centre. Red starts, then play goes clockwise: Green, Yellow, Blue."
        : "Two players, Red and Yellow, sit at opposite corners, each with four tokens in their yard. A shared track of 52 squares runs around the cross in the middle, and each colour has its own home column leading to the centre. Red starts.",
    },
    {
      id: "goal",
      title: "Goal",
      summary: "Move all four of your tokens once around the track, up your home column and into the centre. The first player with every token home wins.",
    },
    {
      id: "roll",
      title: "Rolling and moving",
      summary: "On your turn, roll one die and move one of your tokens forward that many squares, clockwise. If no token can use the roll, it is lost.",
    },
    {
      id: "enter",
      title: "Leaving the yard",
      summary: "A token can only leave the yard on a roll of 6. It goes onto your start square, the coloured square just outside your yard.",
    },
    {
      id: "six",
      title: "Another roll after a 6",
      summary: "Rolling a 6 earns another roll. After three 6s in a row, though, the third one is played and the turn passes.",
    },
    {
      id: "capture",
      title: "Capturing",
      summary: "Land exactly on a square holding a rival's token and that token is sent back to its yard. It must roll a 6 to come out again.",
    },
    {
      id: "safe",
      title: "Safe squares",
      summary: o.safeStars
        ? "Nobody can be captured on a start square or a star square. Tokens of different colours may share them."
        : "In this ruleset only the start squares are safe. Stars are ordinary squares.",
    },
    {
      id: "block",
      title: "Blocks",
      summary: o.blocks
        ? "Two tokens of the same colour on one square form a block. No other colour may land on it or move past it until it breaks up."
        : "Not used here: tokens may pass and land on any square, whoever is there.",
    },
    {
      id: "bonus",
      title: "Bonus rolls",
      summary: o.bonusRolls
        ? "Capturing a rival or bringing a token home earns another roll."
        : "In this ruleset only a 6 earns another roll.",
    },
    {
      id: "home",
      title: "Getting home",
      summary: "After almost a full lap, a token turns off the track into its own home column, where nobody can capture it. It needs an exact roll to reach the centre.",
    },
    {
      id: "win",
      title: "Winning",
      summary: "The first player to bring all four tokens home wins. These replays stop there; at a real table the others often play on for second place.",
    },
    {
      id: "limit",
      title: "Length limit (ours)",
      summary: `Ludo cannot end in a draw at the table. A game that reaches ${MAX_PLIES.toLocaleString("en")} moves in all without a winner is stopped and counted as a draw. Real games never last that long; the limit is ours, so a simulation always ends.`,
    },
  ];
}
