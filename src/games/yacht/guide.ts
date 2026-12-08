import type { StrategyGuide } from "../../core/guide";

/** Yacht strategy in our own words. */
export const yachtGuide: StrategyGuide = {
  intro:
    "Yacht is a game of choosing what to chase and where to write it down. Every turn ends with a box filled, so the real question is not only how many points this roll is worth, but what that box would have been worth on a better day.",
  sections: [
    {
      id: "par",
      title: "Score against par",
      lead: "Each box has a usual value. Compare your roll with it.",
      points: [
        "Over many games, Sixes averages around 18, Choice around 22, and the Yacht box about 13 once you count the games where no Yacht comes.",
        "Writing 20 in Choice is a small loss; writing 20 in Full House is a fine result. Judge a score by how far it beats the box's usual value, not by its size.",
        "The bots do exactly this: they pick the box where the roll beats par by the most.",
      ],
      tags: ["Above par", "Fair score", "Below par"],
    },
    {
      id: "scratch",
      title: "When to write a zero",
      lead: "Sometimes the cheapest box is one you give up.",
      points: [
        "Late in the game, a bad roll may score nothing useful anywhere. Writing 0 in Ones, or in a box you were unlikely to fill, costs least.",
        "Putting a weak roll in Choice wastes your safety net for a later disaster.",
        "Keep the Yacht box open as long as you can: it is worth 50, and a scratch there early throws that chance away.",
      ],
      tags: ["Scratch"],
    },
    {
      id: "chase",
      title: "What to keep",
      lead: "Matching dice give you the most ways to score.",
      points: [
        "Pairs and triples feed many boxes at once: a number box, Four of a Kind, Full House and the Yacht.",
        "Keep high pairs over low ones when the boxes for both are open; they score more in Choice and Four of a Kind.",
        "Go for a straight when you already hold four in a run with an open end, or when the straight boxes are all that is left.",
        "Rolling all five dice again is right when nothing you hold fits an open box well.",
      ],
      tags: ["Chase a set", "Chase a straight", "Keep the best", "Fresh start", "Opening roll"],
    },
    {
      id: "bonus",
      title: "The number bonus",
      lead: "With the bonus on, Ones to Sixes become a project.",
      points: [
        "63 is three of each number. Each number box scored with four of a kind puts you ahead of that pace; each scored with two puts you behind.",
        "Fours, Fives and Sixes carry the bonus. Spending a pair of sixes on Sixes early can cost you the 35.",
      ],
      tags: ["Bonus"],
    },
    {
      id: "yacht",
      title: "The Yacht",
      lead: "Five of a kind is rare but worth chasing with three or four matching.",
      points: [
        "With four matching dice and two rolls left, you make the Yacht a little over 30 percent of the time.",
        "With three matching and two rolls left, it is closer to 1 in 10, still often worth trying when the fallback boxes are open.",
      ],
      tags: ["Yacht"],
    },
  ],
  sources: [
    {
      title: "Yacht (dice game)",
      by: "Wikipedia contributors",
      use: "ideas-only",
      note: "History of the game and its classic twelve-box sheet. Rules in our own words.",
      url: "https://en.wikipedia.org/wiki/Yacht_(dice_game)",
    },
    {
      title: "An Optimal Strategy for Yahtzee (technical report)",
      by: "James Glenn, 2006",
      use: "ideas-only",
      note: "The idea of choosing keeps and boxes by expected value, which our bots apply to the Yacht sheet.",
    },
    {
      title: "Dice odds and par values",
      by: "OnBoard",
      use: "ours",
      note: "The par values are our bots' rough averages; the odds are worked out exactly by the bots.",
    },
  ],
};
