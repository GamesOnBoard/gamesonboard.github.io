import { FOSTER_HOYLE, type StrategyGuide } from "../../core/guide";

/** Gomoku strategy in our own words. */
export const gomokuGuide: StrategyGuide = {
  intro:
    "Gomoku is a race of threats. Each move either attacks, by building toward five, or defends, by stopping the other side. The player who keeps making threats that must be answered keeps control, and a single double threat ends the game. With perfect play on 15x15, the first player wins.",
  sections: [
    {
      id: "shapes",
      title: "Know the shapes",
      lead: "A few patterns decide almost every game.",
      points: [
        "An open three is three in a row with both ends free. Ignore it and it becomes an open four, which cannot be stopped.",
        "A four (four in a row with one gap or end free) must be blocked at once.",
        "Broken shapes count too: X X _ X with free ends is as dangerous as three in a row.",
      ],
      tags: ["Open three", "Four", "Five in a row"],
    },
    {
      id: "double",
      title: "Double threats win",
      lead: "One threat can be answered. Two at once cannot.",
      points: [
        "A four-three (a four and an open three made by one stone) wins: the opponent blocks the four, and the three becomes an open four.",
        "A double four wins outright. A double three usually wins too, unless the opponent can block with a four of their own.",
        "Build a cluster of stones that share many lines, so one move can create two threats.",
      ],
      tags: ["Four and three", "Double four", "Double three"],
    },
    {
      id: "defence",
      title: "Defend early",
      lead: "It is much easier to stop a three than a four.",
      points: [
        "Cap open threes as soon as they appear, on the side that also helps your own stones.",
        "When you must defend, look for a block that also makes a threat of your own. That takes the initiative back.",
        "Check the whole board for the opponent's fours before every move.",
      ],
      tags: ["Cap a three", "Block a four", "Allows a win"],
    },
    {
      id: "position",
      title: "Stay central and connected",
      lead: "Stones near each other and near the centre join the most lines.",
      points: [
        "Play close to your other stones. Scattered stones rarely combine into a double threat.",
        "The edges cut lines short, so the fight is almost always in the middle, even on the big board.",
        "Under Exactly five, six in a row does not count, so leave room on the correct side when you extend.",
      ],
      tags: ["Build up"],
    },
    {
      id: "forcing",
      title: "Winning with a chain of fours",
      lead: "Strong players look for a sequence of forcing moves that ends in a double threat.",
      points: [
        "Every four you make must be blocked at once, so a run of fours lets you place stones where you want while the opponent only answers.",
        "Before you start, check that each four leaves the opponent no four of their own to answer with, and that the chain ends in a four-three or double four.",
        "A sequence of threes works the same way but is weaker, because the opponent can answer a three with a four and take the initiative.",
      ],
    },
    {
      id: "first-move",
      title: "The first player's edge",
      lead: "In freestyle gomoku the first player has a proven win.",
      points: [
        "Computer analysis in the 1990s showed that the first player can always win on the 15x15 board with perfect play.",
        "That is why tournament play uses opening rules: an agreed set of first stones, a swap so the second player can choose sides, or restrictions on the first player (as in renju).",
        "In practice the second player should defend actively from the start: block on the side that also builds your own shape, and look for chances to make a four first.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Ignoring an open three until it becomes an open four.",
        "Only defending, never making threats of your own.",
        "Building one long line instead of a cluster that threatens several ways.",
      ],
    },
  ],
  sources: [
    { ...FOSTER_HOYLE, note: "Covers Go-Bang and its rules. Public domain in the US." },
    {
      title: "Searching for Solutions in Games and Artificial Intelligence (PhD thesis, Maastricht)",
      by: "Victor Allis, 1994",
      use: "ideas-only",
      note: "The fact that 15x15 freestyle gomoku is a first-player win, and the idea of winning through a chain of threats.",
    },
  ],
};
