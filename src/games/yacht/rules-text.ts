import type { RuleText } from "../../core/game";
import type { YachtOptions } from "./options";

/** Yacht rules in our own words, keyed by rule id. */
export function yachtRules(o: YachtOptions): RuleText[] {
  const n = o.extraBoxes ? 14 : 12;
  return [
    {
      id: "turn",
      title: "A turn",
      summary: `Players take turns. On your turn you roll five dice. The game lasts ${n} turns each, one for every box on your score sheet. Dark goes first.`,
    },
    {
      id: "reroll",
      title: "Rolling again",
      summary: "After a roll you may set aside any dice you like and roll the others again. You may do this twice, so a turn has at most three rolls. Dice set aside can still be rolled again on the third roll.",
    },
    {
      id: "score",
      title: "Scoring a box",
      summary: "At the end of your turn you must write a score in one empty box, even if your dice score nothing there. Each box is used once per game.",
    },
    {
      id: "boxes",
      title: "The boxes",
      summary:
        "Ones to Sixes: the total of the dice showing that number. " +
        (o.extraBoxes ? "Three of a Kind: the total of all five dice, if at least three match. " : "") +
        "Four of a Kind: four times the number that appears at least four times. Full House: three of one number and two of another, scoring the total of all dice. " +
        (o.extraBoxes ? "Small Straight: any four numbers in a run, 15 points. " : "") +
        "Little Straight (1 to 5) and Big Straight (2 to 6): 30 points each. Choice: the total of all dice, any pattern. Yacht: all five the same, 50 points.",
    },
    {
      id: "bonus",
      title: "Number bonus",
      summary: o.upperBonus
        ? "If your Ones to Sixes add up to 63 or more, you get 35 bonus points. 63 is what three of each number would make."
        : "This sheet has no bonus for the number boxes; each box counts only its own points.",
    },
    {
      id: "end",
      title: "Winning",
      summary: "When every box is filled, add up your sheet. The higher total wins; equal totals are a draw.",
    },
  ];
}
