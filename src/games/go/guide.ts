import type { StrategyGuide } from "../../core/guide";

/** Go strategy in our own words. */
export const goGuide: StrategyGuide = {
  intro:
    "Go is about surrounding space, not capturing stones. Captures happen, but they are a means to an end. A small board like 9x9 is a good place to learn the basics: groups need two eyes to live, liberties decide fights, and every move should do more than one job.",
  sections: [
    {
      id: "corners",
      title: "Opening on 9x9: the centre and the third line",
      lead: "The board is small, so the centre matters from the first move.",
      points: [
        "On the full 19x19 board the rule of thumb is corners first, then sides, then centre. On 9x9 every corner is only a few lines from the middle, so strong players usually open on the centre point (e5) or on the third and fourth lines (points like c3, c4, d4 and their mirror images).",
        "Stones on the first and second lines claim almost nothing early on and are easy to cap from above. Save them for the endgame, when they close a border.",
        "Fights start almost at once on 9x9. A move that makes room for your own stones and leaves an opponent's stone weaker does two jobs.",
      ],
      tags: ["Opening"],
    },
    {
      id: "liberties",
      title: "Liberties and atari",
      lead: "A group is captured when its last liberty is filled.",
      points: [
        "Count liberties in every fight. The group with more liberties usually wins a capturing race.",
        "A group in atari (one liberty left) must escape, gain liberties, or be given up.",
        "Two atari at once usually wins a stone, since only one can be saved.",
        "Check whether a move leaves your own group with one liberty. Self-atari is sometimes a clever sacrifice, but usually a mistake.",
      ],
      tags: ["Atari", "Double atari", "Escape", "Capture", "Self-atari"],
    },
    {
      id: "eyes",
      title: "Two eyes to live",
      lead: "A group with two separate eyes can never be captured.",
      points: [
        "An eye is an empty point surrounded by your stones. The opponent can fill one eye only if it captures, so two separate eyes make a group safe forever.",
        "Space for eyes shrinks fast near the edge. A group that cannot make two eyes is dead, however big it is.",
        "Give up a group that cannot live. Adding stones to a dead group only loses more.",
      ],
    },
    {
      id: "ko",
      title: "Ko",
      lead: "A single stone cannot be retaken at once.",
      points: [
        "After a ko capture, the other player must play elsewhere first, usually a threat the capturer has to answer.",
        "Count your ko threats before you start a ko fight.",
      ],
      tags: ["Ko"],
    },
    {
      id: "efficiency",
      title: "Make every move work",
      lead: "Traditional sayings, in our words.",
      points: [
        "Avoid empty triangles: three stones bent in an L with the fourth point empty give few liberties for the stones spent.",
        "Keep the initiative (sente). A move your opponent must answer lets you choose where to play next.",
        "Neutral points between territories (dame) are worth at most one point. Fill them only once every border move is played.",
      ],
      tags: ["Build up", "Pass", "Game over"],
    },
    {
      id: "ladders",
      title: "Ladders and nets",
      lead: "Two ways to capture a stone that is trying to run.",
      points: [
        "A ladder chases a stone in a zigzag with atari after atari until it hits the edge and dies. Before starting one, trace the zigzag across the board: a friendly stone of the runner's in its path breaks the ladder and leaves your chasing stones full of holes.",
        "A net (also called a loose capture) does not give atari at all. It places a stone a little away so the runner has nowhere to go, whichever way it turns.",
        "Use a net when the ladder does not work. It is often the quieter and stronger move.",
      ],
    },
    {
      id: "eye-shapes",
      title: "Eye space: who plays the vital point",
      lead: "Small eye shapes live or die by one key point.",
      points: [
        "Three empty points in a row inside a group: whoever plays the middle point first decides. If the owner plays it, two eyes; if the opponent does, one.",
        "Four empty points in a straight line inside a group is alive on its own, since the opponent cannot take both middle points.",
        "A square block of four empty points is dead whatever the owner does. A bent line of four in the middle of the board is usually alive.",
        "Near the edge and in the corner, eye space shrinks. Expand the group's space before the opponent reduces it.",
      ],
    },
    {
      id: "endgame",
      title: "The endgame: borders and sente",
      lead: "Close borders in order of size, and keep the initiative when you can.",
      points: [
        "A sente move is one the opponent must answer. Play your sente endgame moves early: they gain points and keep the turn.",
        "A gote move gains points but hands the turn over. Compare its size with the sente moves before you play it.",
        "Moves on the first line are usually smallest; moves that block a border on the second or third line are often worth several points each.",
        "Under area scoring (used here), filling the last neutral points also counts. Do not pass while a point can still be claimed.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Chasing captures instead of building territory.",
        "Saving a group that is already dead.",
        "Playing too close to the opponent's strong stones.",
        "Filling neutral points early.",
      ],
    },
  ],
  sources: [
    {
      title: "The Game of Go: The National Game of Japan",
      by: "Arthur Smith, 1908",
      use: "public-domain",
      note: "Corners first, two eyes to live, giving up dead groups, sente, ko threats and filling neutral points last. Public domain in the US.",
      url: "https://www.gutenberg.org/ebooks/66632",
    },
    {
      title: "Traditional Go proverbs",
      by: "No single author",
      use: "ideas-only",
      note: "Sayings such as avoiding empty triangles, passed down for generations. Stated here in our own words.",
    },
  ],
};
