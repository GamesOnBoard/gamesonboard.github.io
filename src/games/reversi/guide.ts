import { FOSTER_HOYLE, type StrategyGuide } from "../../core/guide";

/** Reversi strategy in our own words. */
export const reversiGuide: StrategyGuide = {
  intro:
    "In Reversi the disc count swings wildly until the last few moves, so having more discs early means little. What matters is which squares you hold and how many moves you have left. Beginners flip as much as they can; strong players do almost the opposite.",
  sections: [
    {
      id: "corners",
      title: "Corners are everything",
      lead: "A disc in a corner can never be flipped.",
      points: [
        "Corners anchor two edges. From a corner you can build rows of discs that are safe for the rest of the game.",
        "Take a corner when it is offered, unless it hands your opponent something even bigger.",
        "Most games between good players are decided by who is forced to give up a corner first.",
      ],
      tags: ["Take a corner"],
    },
    {
      id: "x-c",
      title: "Avoid the squares next to empty corners",
      lead: "They are the usual way corners get given away.",
      points: [
        "The square diagonally next to a corner (an X-square) is the most dangerous on the board while that corner is empty.",
        "The two squares beside a corner on the edges (C-squares) are risky too, though less so.",
        "Once the corner is taken, the squares beside it lose most of their danger.",
      ],
      tags: ["Next to an empty corner", "Gives up a corner"],
    },
    {
      id: "mobility",
      title: "Mobility: keep your options, starve theirs",
      lead: "The player who runs out of good moves has to play bad ones.",
      points: [
        "Count your legal moves and your opponent's. The aim is to have many while they have few.",
        "Quiet moves that flip one or two discs inside your own area give the opponent nothing new to play against.",
        "Discs on the outside of the mass (frontier discs) give the opponent places to move. Fewer frontier discs is better.",
        "Squeeze the opponent down to one or two legal squares, ideally bad ones, and they must hand you a corner.",
      ],
      tags: ["Quiet move", "Squeeze", "Forces a pass", "Forced pass", "Build up"],
    },
    {
      id: "edges",
      title: "Edges and disc count",
      lead: "Edges are solid, but not always safe.",
      points: [
        "Edge discs can only be flipped along the edge, which makes them harder to lose.",
        "An edge that is almost full can still leave a gap your opponent fills to take the corner. Check the whole edge before you play there.",
        "Count discs only near the end. In the last ten or so moves, maximise discs and try to make the very last move in each empty region.",
      ],
      tags: ["Edge disc", "Big flip"],
    },
    {
      id: "facts",
      title: "Worth knowing",
      lead: "What computers have found.",
      points: [
        "On the 6x6 board, perfect play wins for the second player, Light, by 20 discs to 16.",
        "A 2023 computer study reports that the standard 8x8 game is a draw with perfect play.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Flipping as many discs as possible every turn.",
        "Playing next to an empty corner because it flips a lot.",
        "Filling an edge without checking whether it opens the corner.",
      ],
    },
  ],
  sources: [
    { ...FOSTER_HOYLE, note: "Covers Reversi and its rules. Public domain in the US." },
    {
      title: "Common knowledge of the game",
      by: "No single author",
      use: "ideas-only",
      note: "Corners, X- and C-squares, mobility and frontier discs are standard ideas taught by every club, stated here in our own words.",
    },
    {
      title: "Solving 6x6 Othello (results published 1993)",
      by: "Joel Feinstein, 1993",
      use: "ideas-only",
      note: "The fact that the 6x6 game is a 20 to 16 win for the second player.",
    },
    {
      title: "Othello is Solved (arXiv 2310.19387)",
      by: "Hiroki Takizawa, 2023",
      use: "ideas-only",
      note: "The reported result that the 8x8 game is a draw with perfect play.",
      url: "https://arxiv.org/abs/2310.19387",
    },
  ],
};
