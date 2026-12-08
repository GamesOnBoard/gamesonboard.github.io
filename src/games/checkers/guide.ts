import { HOFFMANN_HOYLE, FOSTER_HOYLE, type StrategyGuide } from "../../core/guide";

/** Checkers strategy in our own words. */
export const checkersGuide: StrategyGuide = {
  intro:
    "Checkers is a game of tempo and timing more than of grabbing pieces. Because captures are compulsory, the strongest players win by forcing the other side into jumps it would rather not make. With perfect play the English game is a draw, so most wins come from a mistake the loser could not see coming.",
  sections: [
    {
      id: "centre",
      title: "Hold the centre",
      lead: "Men in the middle of the board have the most futures.",
      points: [
        "A man in the centre can head for either side, while a man on the edge has only one way forward.",
        "Edge men are safe from capture but slow. Use the edges to rest a piece, not to build a game.",
        "Move pieces in pairs and small groups. A man that runs ahead alone is easy to pick off or to trap.",
      ],
      tags: ["Build up"],
    },
    {
      id: "back-row",
      title: "Guard your back row",
      lead: "Every square on your back row is a square the opponent cannot crown on.",
      points: [
        "Keep two or three back-row men at home for as long as you can. Old books single out the pair that covers the most crowning squares, sometimes called the bridge.",
        "Give up back-row men only late, when you need them to win a race or to make a breakthrough.",
        "Once your back row is gone, every enemy man that breaks through becomes a king.",
      ],
    },
    {
      id: "forced-jumps",
      title: "Use forced jumps (the shot)",
      lead: "Captures are compulsory, so you can choose your opponent's move for them.",
      points: [
        "A shot gives up one man on purpose so that the forced reply sets up a double or triple jump for you.",
        "Before every move, look at what your opponent will be forced to do, and what that opens up.",
        "The same weapon cuts both ways: a move that leaves one man hanging can let the other side force a whole chain.",
      ],
      tags: ["Multi-jump", "Make a threat", "Win material"],
    },
    {
      id: "trades",
      title: "Trade when you are ahead",
      lead: "Even swaps help the side with more pieces.",
      points: [
        "Ahead by one man, trade down. Ten against nine is close; three against two is usually a win.",
        "Behind, avoid swaps and keep the position crowded, where a shot is more likely.",
        "A trade can also free a cramped position or open a path to the king row.",
      ],
      tags: ["Trade", "Offer a trade"],
    },
    {
      id: "kings",
      title: "Kings and the endgame",
      lead: "A king can move both ways, so it is worth far more than a man.",
      points: [
        "Crown early when it is safe, and bring kings back toward the centre where they control the most squares.",
        "In the endgame, \"having the move\" (the opposition) decides many positions: the side that is not forced to step forward first wins.",
        "Classic texts teach two named endings, First Position and Second Position, that every serious player learns. They show how to win with one extra king, or with the move.",
      ],
      tags: ["Crown a king"],
    },
    {
      id: "international",
      title: "In international draughts",
      lead: "The 10x10 game rewards different habits.",
      points: [
        "Kings fly across any number of empty squares, so even one king is a huge threat. Keep files and diagonals closed to stop an early king.",
        "You must take the largest capture available, which makes long combinations both possible and easy to walk into.",
        "Men capture backwards too, so a man that looks safe from behind is not.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "What our bots punish most often.",
      points: [
        "Grabbing a man without checking the forced reply.",
        "Emptying the back row early to chase a king.",
        "Leaving a man with an empty square behind it, which invites a jump.",
        "Trading when behind, which only makes the deficit bigger.",
      ],
    },
  ],
  sources: [
    { ...HOFFMANN_HOYLE, note: "Its Draughts chapter includes general advice on play. Public domain in the US." },
    { ...FOSTER_HOYLE, note: "Its Draughts chapter covers openings, the classic positions and the theory of the move. Public domain in the US." },
    {
      title: "The Game of Draughts Simplified",
      by: "Andrew Anderson, 1852 and later editions",
      use: "public-domain",
      note: "Classic text on openings and endgame positions. Public domain.",
    },
    {
      title: "Checkers Is Solved (Science, vol. 317)",
      by: "J. Schaeffer and others, 2007",
      use: "ideas-only",
      note: "The fact that English checkers is a draw with perfect play.",
    },
  ],
};
