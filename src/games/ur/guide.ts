import type { StrategyGuide } from "../../core/guide";

/** Royal Game of Ur strategy in our own words. */
export const urGuide: StrategyGuide = {
  intro:
    "The Royal Game of Ur is a race game about 4,500 years old. The dice decide how far you go, but you decide which piece goes, and that choice matters more than it looks. Good players use the rosettes for extra turns, hold the safe middle square, and only step into the shared row when the odds of being hit are low.",
  sections: [
    {
      id: "odds",
      title: "Know the odds of the dice",
      lead: "Two is the number to expect; four almost never comes.",
      points: [
        "With four two-sided dice, a 2 comes up 6 times in 16, a 1 or a 3 four times in 16 each, and a 0 or a 4 only once in 16 each.",
        "So an enemy piece two squares behind yours is the biggest danger. One or three behind is still a real risk; four behind is a long shot.",
        "Count the enemy pieces behind yours within four squares, add up their chances, and you know how exposed a piece is.",
      ],
      tags: ["Exposed", "No move"],
    },
    {
      id: "rosettes",
      title: "Use the rosettes",
      lead: "A rosette is a free turn.",
      points: [
        "Landing on any rosette gives another roll, so a move onto a rosette is often worth more than a longer move elsewhere.",
        "The fourth square of your own row is a rosette. Bringing a new piece there with a 4, or stepping onto it from square 2 or 3, is a cheap extra turn.",
        "Square 14, the last square before leaving, is a rosette too, so it is often better to stop there than to jump straight off.",
      ],
      tags: ["Rosette"],
    },
    {
      id: "middle",
      title: "Hold the middle rosette",
      lead: "The middle square of the shared row is the strongest square on the board.",
      points: [
        "Under the usual rules a piece on the middle rosette cannot be captured, and it blocks the opponent from landing there.",
        "A piece parked there watches four squares ahead of it in the shared row, so any enemy piece that passes risks being hit.",
        "Leave it only when you must, or when the rest of your pieces have nothing useful to do.",
      ],
      tags: ["Middle rosette"],
    },
    {
      id: "danger",
      title: "Cross the shared row carefully",
      lead: "Your own row is safe; the middle row is where pieces get sent home.",
      points: [
        "Pieces waiting on your own row cannot be touched. Keep a few there, ready to strike at enemy pieces that pass.",
        "When you enter the shared row, prefer squares that enemy pieces cannot reach next turn, or that only a rare roll reaches.",
        "A piece far along the shared row has the most to lose. Move it to safety on your home stretch before starting new pieces.",
      ],
      tags: ["Out of danger", "Escape", "Advance", "Only move"],
    },
    {
      id: "attack",
      title: "Capture when it is cheap",
      lead: "Sending a piece home costs the opponent every square it had travelled.",
      points: [
        "A capture deep in the shared row can swing a game, because the piece has to make the whole journey again.",
        "Sitting a few squares behind an enemy piece is a threat in itself: they must run or risk the hit.",
        "Before capturing, check whether your piece will itself be exposed afterwards.",
      ],
      tags: ["Capture", "Attack"],
    },
    {
      id: "finish",
      title: "Bringing pieces home",
      lead: "With the exact-roll rule, the last squares can be slow.",
      points: [
        "A piece on square 14 needs exactly a 1 to leave, which comes only 4 times in 16. Spread your waiting pieces so that several rolls are useful.",
        "Keep new pieces entering while others finish, so that no roll is wasted.",
      ],
      tags: ["Bear off", "New piece"],
    },
    {
      id: "race-over",
      title: "When the race is over",
      lead: "Once no capture is possible, the game becomes pure counting.",
      points: [
        "When every piece of yours has passed every enemy piece, nothing can be hit any more. From then on, choose moves that waste the fewest rolls.",
        "Rosettes still matter in the race: an extra roll is worth about two squares on average.",
        "Avoid stacking several pieces where they need the same exact roll to finish. Spread them so a 1, a 2 and a 3 each have a use.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "What our bots punish most often.",
      points: [
        "Leaving a piece two squares in front of an enemy piece in the shared row, the most likely capture of all.",
        "Moving a piece off the middle rosette for a small gain, which frees the square for the opponent.",
        "Bringing every piece into the shared row at once, so there is no reserve on the safe row to strike back.",
        "Skipping the rosette on square 14 to jump straight off, and losing the extra roll.",
      ],
    },
  ],
  sources: [
    {
      title: "On the Rules for the Royal Game of Ur",
      by: "Irving L. Finkel, in Ancient Board Games in Perspective, 2007",
      use: "ideas-only",
      note: "The reconstruction of the rules from a Babylonian tablet that modern play follows. Rules are summarized in our own words.",
    },
    {
      title: "RoyalUr.net strategy articles and solved-game analysis",
      by: "RoyalUr.net",
      use: "ideas-only",
      note: "The ideas of valuing rosettes, holding the middle rosette, and judging danger by the dice odds.",
      url: "https://royalur.net/",
    },
    {
      title: "Dice odds and bot observations",
      by: "OnBoard",
      use: "ours",
      note: "The roll probabilities and the exposure counting, worked out by us.",
    },
  ],
};
