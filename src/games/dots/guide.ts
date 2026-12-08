import type { StrategyGuide } from "../../core/guide";

/** Dots and Boxes strategy in our own words. */
export const dotsGuide: StrategyGuide = {
  intro:
    "Dots and Boxes seems to be about grabbing boxes, but strong players happily give boxes away. The real fight is over control: who will be forced to open the first long chain at the end. Whoever has control usually takes most of the board.",
  sections: [
    {
      id: "safe",
      title: "Early game: safe lines",
      lead: "A line is safe when it gives no box its third side.",
      points: [
        "Early on, draw only safe lines and never hand over a box for free.",
        "The board slowly divides into chains (corridors of boxes) and loops. Watch their lengths as they form.",
        "Count the safe lines left. Whoever runs out first must open something.",
      ],
      tags: ["Safe line", "Last safe line", "Draw on"],
    },
    {
      id: "chains",
      title: "Short chains and long chains",
      lead: "A chain of three or more boxes is long; one or two is short.",
      points: [
        "When you must open something, open the shortest chain. Giving away one or two boxes costs little.",
        "Opening a long chain usually hands the opponent the whole chain and control too.",
        "Count long chains as the board takes shape. On our 3x3 and 5x5 boards, the first player wants an even number of long chains and the second player an odd number. This is the long chain rule.",
      ],
      tags: ["Opens a chain", "Gives a box"],
    },
    {
      id: "double-deal",
      title: "The all-but-two trick",
      lead: "How to keep control once you have it.",
      points: [
        "When the opponent opens a long chain, take every box except the last two.",
        "Then draw the line that leaves those two as a pair (a double-deal). The opponent takes them, and now must open the next chain for you.",
        "In a loop, leave four boxes instead of two.",
        "On the last chain, take everything.",
      ],
      tags: ["Claim", "Last line"],
    },
    {
      id: "chain-count",
      title: "Changing the chain count",
      lead: "If the long chain count is wrong for you, change it before the end.",
      points: [
        "A chain of three or more boxes is long. Whoever is forced to open the first long chain usually loses, so both players fight over how many long chains form.",
        "You can change the count by joining two chains into one, by splitting one, or by turning a corridor into short pieces. Each costs little early and gains control later.",
        "Giving away one or two boxes on purpose to get the right count is often a winning trade. A few boxes now buy a whole long chain later.",
        "Loops count differently from chains: when a loop is opened, the player in control must give back four boxes to keep control, not two.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Taking every box in a long chain and then having to open the next one.",
        "Drawing a third side early for no reason.",
        "Opening a long chain while a short one is still available.",
      ],
    },
  ],
  sources: [
    {
      title: "The Dots and Boxes Game: Sophisticated Child's Play",
      by: "Elwyn Berlekamp, 2000",
      use: "ideas-only",
      note: "The long chain rule and the double-dealing idea. The book is under copyright, so we take only the ideas.",
    },
    {
      title: "Some Strategy for Dots and Boxes",
      by: "Thomas S. Ferguson, UCLA",
      use: "ideas-only",
      note: "The long chain rule as it applies to boards of different sizes.",
      url: "https://www.math.ucla.edu/~tom/Games/dots&boxes_hints.html",
    },
  ],
};
