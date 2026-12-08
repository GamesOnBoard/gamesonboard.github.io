import type { StrategyGuide } from "../../core/guide";

/** Fox and Geese strategy in our own words. */
export const foxGeeseGuide: StrategyGuide = {
  intro:
    "Fox and Geese is a hunt game: one side has a single fast piece, the other has many slow ones. The geese can win only by moving together as a wall; the fox wins by finding the one goose left without a partner behind it.",
  sections: [
    {
      id: "wall",
      title: "Geese: advance as a solid wall",
      lead: "A goose with another goose or the board's edge behind it cannot be jumped.",
      points: [
        "Before each move, check every point the fox could jump to. A goose is only safe if the point behind it, along the fox's line, is taken or off the board.",
        "Move geese from the back first, so the front row always has support.",
        "Do not rush forward. Every point you leave behind is a hole the fox can use later.",
      ],
      tags: ["Keep the line", "Goose exposed"],
    },
    {
      id: "trap",
      title: "Geese: squeeze, then trap",
      lead: "Push the fox toward the bottom arm, where it has the fewest lines.",
      points: [
        "Count the fox's moves after yours. When it has only one or two left, look for the move that takes the last.",
        "Keep geese level with or above the fox. A goose that has passed the fox can no longer help trap it, since geese never move back.",
        "If the fox gets behind all your geese, the game is lost, so block its routes upward before anything else.",
      ],
      tags: ["Close in", "Fox trapped", "Slipped through"],
    },
    {
      id: "fox",
      title: "Fox: wait for a gap",
      lead: "The fox cannot force anything against a perfect wall, but walls rarely stay perfect.",
      points: [
        "Stay in the middle of the board, where the fox has the most lines. A fox on an edge or in an arm is easier to trap.",
        "Threaten two jumps at once. The geese can only cover one hole per move.",
        "Look for chains: one jump can land the fox next to a second unprotected goose.",
      ],
      tags: ["Find space", "Capture", "Double jump"],
    },
    {
      id: "escape",
      title: "Fox: get behind the line",
      lead: "Geese never move backward.",
      points: [
        "If you can slip past the front geese into the space behind them, they can never trap you.",
        "When the fox is hemmed in, a step backward toward open space is often better than waiting.",
      ],
      tags: ["Hemmed in", "Only move"],
    },
  ],
  sources: [
    {
      title: "Fox and Geese (traditional hunt game)",
      by: "Traditional; described in many public-domain games books",
      use: "ideas-only",
      note: "Board, piece counts and the main rule variants. Rules and advice here are in our own words.",
    },
    {
      title: "Bot observations",
      by: "OnBoard",
      use: "ours",
      note: "How the bots attack and defend in our replays, including how often the fox slips behind the geese.",
    },
  ],
};
