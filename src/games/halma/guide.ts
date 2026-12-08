import { FOSTER_HOYLE, type StrategyGuide } from "../../core/guide";

/** Chinese Checkers strategy in our own words. */
export const halmaGuide: StrategyGuide = {
  intro:
    "Chinese Checkers is a race, and races are won by long hops. A single step moves one row; a chain of hops can move eight. The whole game is about building ladders for yourself, using your opponent's pegs as stepping stones, and not leaving a slow peg behind.",
  sections: [
    {
      id: "ladders",
      title: "Build ladders",
      lead: "Pegs spaced one hole apart act as stepping stones.",
      points: [
        "Line pegs up with one empty hole between them along a straight line. A peg at the back can then hop all the way to the front.",
        "Prefer moves that set up a long chain next turn over moves that gain one row now.",
        "Keep the ladder pointed at your target triangle, not off to the side.",
      ],
      tags: ["Hop chain", "Builds a ladder", "Big jump"],
    },
    {
      id: "borrow",
      title: "Borrow the opponent's pegs",
      lead: "Any peg can be hopped, yours or theirs.",
      points: [
        "Enemy pegs in the middle of the board are stepping stones for you too.",
        "Watch what each move leaves behind: a peg that helps your opponent's chain gives them a free ladder.",
        "A short step back sometimes opens a much longer hop next turn.",
      ],
      tags: ["Helps the other side", "Step back"],
    },
    {
      id: "stragglers",
      title: "No stragglers",
      lead: "The last peg home decides the race.",
      points: [
        "Move the rearmost pegs regularly. A peg left behind will need many slow single steps at the end, with nothing to hop over.",
        "Advance as a group so there is always something to hop over.",
      ],
      tags: ["Brings up the rear", "Advance"],
    },
    {
      id: "endgame",
      title: "Filling the home triangle",
      lead: "The last moves are where races are lost.",
      points: [
        "Fill the far tip of the triangle first, so later pegs can hop in rather than step in.",
        "Leave holes in a pattern your last pegs can reach with one hop each.",
        "Count moves left for both sides near the end. Sometimes a block in the middle gains more than a step forward.",
      ],
    },
    {
      id: "opening",
      title: "The first few moves",
      lead: "The opening is about building a road out of your triangle.",
      points: [
        "Start by stepping a peg from the front corners of your triangle toward the middle. It becomes the first rung of a ladder for the pegs behind it.",
        "Then hop pegs from the back over the front ones. Within a few moves your triangle should be a long line pointing at the target.",
        "Do not empty one side of your triangle first. Pegs left on the other side end up stranded with nothing to hop over.",
      ],
    },
    {
      id: "blocking",
      title: "Blocking in the middle",
      lead: "With two players, your pegs can get in each other's way.",
      points: [
        "A peg parked in the middle of your opponent's ladder breaks their long hop. It costs you a move, but can cost them several rows.",
        "Blocking pays off most near the end, when one long hop decides the race. Early on, your own progress usually matters more.",
        "Do not leave a peg parked too long in the middle: it will need to get home too, and the opponent's pegs may soon block its way.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Taking every single-step move instead of building a ladder.",
        "Leaving one peg stranded in the starting triangle.",
        "Opening a ladder for the opponent without noticing.",
      ],
    },
  ],
  sources: [
    { ...FOSTER_HOYLE, note: "Covers Halma, the 1880s game Chinese Checkers grew out of. Public domain in the US." },
    {
      title: "Our analysis of the game",
      by: "OnBoard, 2026",
      use: "ours",
      note: "Ladders, stragglers and the endgame, as our bot plays them.",
    },
  ],
};
