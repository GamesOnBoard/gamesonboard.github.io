import type { StrategyGuide } from "../../core/guide";

/** Four in a Row strategy in our own words. */
export const fourrowGuide: StrategyGuide = {
  intro:
    "Four in a Row looks like a quick game of spotting lines, but between good players it is a game of waiting. Discs fall to the lowest free cell, so a threat high up the board can sit for many turns until someone is forced to play under it. With perfect play the first player wins, but only by starting in the middle column.",
  sections: [
    {
      id: "centre",
      title: "Play the centre",
      lead: "The middle column is part of more lines than any other.",
      points: [
        "A disc in the centre column can join horizontal and diagonal lines in both directions. Edge columns join far fewer.",
        "Start in the middle and keep claiming central cells. Computer analysis shows the first player wins only from the centre column.",
        "Build low and wide first; tall towers in one column are easy to cap.",
      ],
      tags: ["Build up"],
    },
    {
      id: "threats",
      title: "Threats and double threats",
      lead: "One threat can be blocked. Two cannot.",
      points: [
        "A threat is a cell that would complete four for you. If your opponent cannot block it this turn, you win.",
        "Look for moves that create two threats at once, or two threats stacked one above the other in the same column.",
        "Always check, before each move, whether your opponent has a cell that wins for them.",
      ],
      tags: ["Threat", "Double threat", "Stacked threats", "Block", "Four in a row", "Allows a win"],
    },
    {
      id: "zugzwang",
      title: "Waiting threats and zugzwang",
      lead: "The cell under an enemy threat is poison.",
      points: [
        "If your opponent has a threat that needs one more disc below it, never play that disc yourself.",
        "Late in the game the board fills column by column, and someone may be forced to play the poison cell. That situation is called zugzwang.",
        "Rows are counted from the bottom. As a rule of thumb, the first player wants threats on odd rows (1, 3, 5) and the second player on even rows (2, 4, 6), because that is how the turns fall when the columns fill up.",
      ],
      tags: ["Waiting threat", "Opens a space"],
    },
    {
      id: "pop",
      title: "With Pull from the bottom",
      lead: "Removing a disc changes every cell above it.",
      points: [
        "Pulling a disc drops a whole column by one, which can make or break threats on several rows at once.",
        "Before you pull, check every line the column touches, for both players.",
      ],
    },
    {
      id: "follow-up",
      title: "Follow-up: answering in the same column",
      lead: "A simple habit that gives the second player a solid defence.",
      points: [
        "If you are the second player, answering each move directly on top of it, in the same column, means you claim every even-row cell in those columns. Analysts call this follow-up play claimeven.",
        "Follow-up only works where the opponent has no odd-row threats. Use it in columns where it is safe, and break off to block when it is not.",
        "The first player beats it by building a threat on an odd row, so that following up would hand over the winning cell.",
      ],
    },
    {
      id: "seven-trap",
      title: "Shapes that make two threats",
      lead: "Some small patterns turn into a double threat by themselves.",
      points: [
        "The seven: three discs along a row plus two going up a diagonal from one end form a 7 shape that threatens two cells at once. Look for it in the lower rows.",
        "Two threats in the same column, one directly above the other, win: once the opponent blocks the lower one, you play on top of it.",
        "On the larger 9x7 grid there is more room to the sides, so horizontal threats are harder to stop and the centre matters a little less.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Playing directly under an opponent's three, handing them the winning cell.",
        "Chasing your own line and missing the opponent's threat.",
        "Starting on the edges, where lines are scarce.",
      ],
    },
  ],
  sources: [
    {
      title: "A Knowledge-based Approach of Connect-Four (MSc thesis, Vrije Universiteit Amsterdam)",
      by: "Victor Allis, 1988",
      use: "ideas-only",
      note: "The facts that the first player wins from the centre column, and the odd and even row threat idea. James D. Allen found the same result independently that year.",
    },
    {
      title: "Expert Play in Connect-Four",
      by: "John Tromp",
      use: "ideas-only",
      note: "Background on solved results for different board sizes.",
      url: "https://tromp.github.io/c4.html",
    },
  ],
};
