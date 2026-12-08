import type { RuleText } from "../../core/game";
import { MAX_PLIES } from "./engine";
import type { BackgammonOptions } from "./options";

/** Backgammon rules in our own words, keyed by rule id. */
export function backgammonRules(o: BackgammonOptions): RuleText[] {
  const n = o.shortGame ? 3 : 15;
  return [
    {
      id: "setup",
      title: "Setup",
      summary: o.shortGame
        ? "The board has 24 narrow triangles called points, 12 on each side, split by a middle bar. Each player has 3 checkers, one each on their 24, 23 and 22 points, deep in the other side's home board. Each player numbers the points from their own side: their home board is points 1 to 6."
        : "The board has 24 narrow triangles called points, 12 on each side, split by a middle bar. Each player has 15 checkers: 2 on their 24 point, 5 on their 13 point, 3 on their 8 point and 5 on their 6 point. Each player numbers the points from their own side: their home board is points 1 to 6.",
    },
    {
      id: "goal",
      title: "Goal",
      summary: `Move all ${n} of your checkers around the board into your home board, then take them off the board (bear them off). The first player to bear off every checker wins. The two sides move in opposite directions, so they must pass each other. Your pip count is the total number of points your checkers still have to travel; lower is better.`,
    },
    {
      id: "opening",
      title: "Who starts",
      summary:
        "Each player rolls one die. The higher roll moves first, and plays the two numbers just rolled as their first move. Ties roll again.",
    },
    {
      id: "move.dice",
      title: "Moving with the dice",
      summary:
        "On your turn, roll two dice. Each die moves one checker forward that many points: you can move one checker for both numbers, or two different checkers. A checker may stop only on a point that is empty, holds your own checkers, or holds a single opposing checker.",
    },
    {
      id: "move.doubles",
      title: "Doubles",
      summary: "If both dice show the same number, you play that number four times instead of twice.",
    },
    {
      id: "move.open",
      title: "Blocked points",
      summary:
        "A point with two or more of your opponent's checkers is closed to you: you cannot land there. Two or more checkers on a point is called making the point. Six closed points in a row (a prime) cannot be passed at all.",
    },
    {
      id: "hit",
      title: "Hitting a blot",
      summary:
        "A single checker alone on a point is a blot. If you land on your opponent's blot, it is hit and placed on the bar in the middle of the board. Hitting costs your opponent all the progress that checker had made.",
    },
    {
      id: "bar",
      title: "Coming in from the bar",
      summary:
        "If you have a checker on the bar, you must bring it back in before moving anything else. It enters in your opponent's home board, on the point matching a die (a 3 enters on your 22 point, a 6 on your 19 point). If both entry points are closed, you cannot move this turn.",
    },
    {
      id: "move.blocked",
      title: "When you cannot move",
      summary:
        "If no legal move exists for any die, you lose your turn. If you can play only part of the roll, you play that part and forfeit the rest.",
    },
    {
      id: "use.both",
      title: "Use as much of the roll as you can",
      summary: o.mustUseBothDice
        ? "You must play both dice if there is any legal way to do it (all four moves for doubles). If only one of the two numbers can be played, you must play it, and if either could be played but not both, you must play the larger."
        : "In this ruleset you may play any part of your roll: one die, both, or some of a double. You must still move if you choose to play a die.",
    },
    {
      id: "bearoff",
      title: "Bearing off",
      summary:
        "Once all your checkers are in your home board, you may bear them off: a die removes a checker from the matching point (a 4 from your 4 point). You can instead move a checker inside the home board. A die higher than your highest checker bears off from the highest point. If one of your checkers is hit while bearing off, it must come all the way back home before you continue.",
    },
    {
      id: "win.gammon",
      title: "Gammons and backgammons",
      summary: o.countGammons
        ? "A normal win scores 1 point. If you bear off all your checkers before your opponent has borne off any, it is a gammon and scores 2. If the loser also still has a checker on the bar or in your home board, it is a backgammon and scores 3."
        : "In this ruleset every win counts as 1 point, however far behind the loser is.",
    },
    {
      id: "cube",
      title: "The doubling cube (not used here)",
      summary:
        "Match and money players add a doubling cube: before rolling, a player may offer to double the stakes, and the opponent must accept or give up the game. These replays leave it out so you can learn the checker play first.",
    },
    {
      id: "limit",
      title: "Length limit (ours)",
      summary: `Backgammon cannot end in a draw at the table. A game that reaches ${MAX_PLIES / 2} turns each without a winner is stopped and counted as a draw. Real games never last that long; the limit is ours, so a simulation always ends.`,
    },
  ];
}
