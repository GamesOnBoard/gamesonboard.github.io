import type { StrategyGuide } from "../../core/guide";

/** Go strategy in our own words. */
export const goGuide: StrategyGuide = {
  intro:
    "Go is about surrounding space, not capturing stones. Captures happen, but they are a means to an end. A small board like 9x9 is a good place to learn the basics: groups need two eyes to live, liberties decide fights, and every move should do more than one job.",
  sections: [
    {
      id: "corners",
      title: "Corners, then sides, then centre",
      lead: "Corners are the easiest place to make territory.",
      points: [
        "In a corner the edges do half the work of surrounding space. On the sides they do some of it; in the centre, none.",
        "On a 9x9 board the corners and the centre are only a few lines apart, so an early stone near the middle also matters.",
        "Do not rush into close fights in the opening. Sketch out space first.",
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
        "Neutral points between territories are worth nothing; fill them last.",
      ],
      tags: ["Build up", "Pass", "Game over"],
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
