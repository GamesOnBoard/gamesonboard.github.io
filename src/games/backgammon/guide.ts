import { HOFFMANN_HOYLE, FOSTER_HOYLE, type StrategyGuide } from "../../core/guide";

/** Backgammon strategy in our own words. */
export const backgammonGuide: StrategyGuide = {
  intro:
    "Backgammon mixes a race with a fight. The dice decide what you can do, but you decide how much risk to take and where. Good players count the race, make points that block, and only leave single checkers where a hit costs little.",
  sections: [
    {
      id: "count",
      title: "Count the race",
      lead: "The pip count tells you whether to race or to fight.",
      points: [
        "Your pip count is the total distance all your checkers still have to travel. Lower is better.",
        "If you are clearly ahead, break contact and run home. If you are behind, keep checkers back where they can still hit.",
        "Each roll averages a little over eight pips, so a lead of ten percent or so in a pure race is a big edge.",
      ],
      tags: ["Race on", "Contact is over"],
    },
    {
      id: "openings",
      title: "Strong opening moves",
      lead: "A few first rolls have well-known best plays.",
      points: [
        "3-1: make your 5-point with checkers from your 8-point and 6-point. It is the best opening roll.",
        "4-2: make your 4-point the same way. 6-1: make your bar point (the 7-point). 5-3: make your 3-point.",
        "6-5: run one back checker all the way to safety in the outer board.",
        "Other rolls split the work: bring a builder down from the midpoint and step a back checker up.",
      ],
    },
    {
      id: "points",
      title: "Make points, especially at home",
      lead: "Two or more checkers on a point are safe and block your opponent.",
      points: [
        "Your 5-point is the most valuable point on the board: it blocks the opponent and is the hardest for them to get past.",
        "Points in your home board matter when you hit: a hit checker must come in from the bar against them.",
        "Spare checkers near the points you want to make are called builders. More builders means more rolls that make the point.",
      ],
      tags: ["Make a point", "Close a home point", "Shut out"],
    },
    {
      id: "prime",
      title: "Build a prime",
      lead: "Six blocked points in a row cannot be passed at all.",
      points: [
        "Even four or five points in a row trap checkers behind them for many turns.",
        "Roll the prime forward one point at a time until the trapped checker has nowhere to land.",
        "If you are the one trapped, try to hold a point deep in the opponent's board (an anchor) so you are never shut out.",
      ],
      tags: ["Build a prime"],
    },
    {
      id: "blots",
      title: "Hitting and blots",
      lead: "A single checker, a blot, can be hit and sent back to start.",
      points: [
        "Hitting costs your opponent the distance that checker already travelled, so a hit deep in your home board is worth more.",
        "Leave blots where they are hard to reach: a blot six or fewer points away from an enemy checker is hit far more often than one seven or more away.",
        "Early in the game a blot is cheap; late, when the opponent has a strong home board, the same blot can lose the game.",
      ],
      tags: ["Hit", "Takes a risk", "Safe play"],
    },
    {
      id: "bearoff",
      title: "Bearing off",
      lead: "In the last stage, avoid gaps and leftover blots.",
      points: [
        "Bring every checker home before you start, and spread them across points so most rolls bear something off.",
        "If the opponent still has a checker back, bear off safely first: leave no blot, even if it costs a pip.",
        "In a pure race, take checkers off whenever you can; move inside only when you cannot.",
      ],
      tags: ["Bear off"],
    },
    {
      id: "anchors",
      title: "Anchors and holding games",
      lead: "When you fall behind in the race, a point in your opponent's home board keeps you in the game.",
      points: [
        "An anchor is a point you hold with two or more checkers in your opponent's home board. It can never be hit, and it gives hit checkers a place to land.",
        "The best anchors are on your opponent's 5-point or 4-point (your 20 and 21 points, counted from your side): they are hard to prime and they watch the outfield where the opponent brings checkers home.",
        "From an anchor you can wait for a shot while the opponent brings checkers home. This is a holding game: play it when you trail in the race but are not far behind.",
        "Far behind, a back game holds two anchors deep in the opponent's board and waits for a late shot. It is hard to play well and loses gammons when it fails.",
      ],
      tags: ["Anchor"],
    },
    {
      id: "slot-split",
      title: "Slotting and splitting",
      lead: "Two ways to take a small risk early for a big gain later.",
      points: [
        "Slotting puts a single checker on a point you want to make, often your 5-point, hoping to cover it next turn. If it is missed, you own a key point; if it is hit, you lose little early on.",
        "Splitting moves one back checker up a point or two, so more rolls let you make an advanced anchor or hit an enemy blot.",
        "Slot and split early, when a hit costs few pips. Stop doing it once the opponent has a strong home board, because then every hit can be fatal.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Stacking many checkers on one point instead of spreading builders.",
        "Running every checker home too early and leaving none back when behind in the race.",
        "Leaving blots in direct range of the opponent late in the game.",
        "Forgetting to count: racing when behind, or fighting when far ahead.",
      ],
    },
  ],
  sources: [
    { ...HOFFMANN_HOYLE, note: "Its Backgammon chapter includes hints for play. Public domain in the US." },
    { ...FOSTER_HOYLE, note: "Its Backgammon chapter covers the opening throws. Public domain in the US." },
    {
      title: "Common knowledge of the game",
      by: "No single author",
      use: "ideas-only",
      note: "Pip counting, the standard opening plays and the value of primes are well-known facts of play, stated here in our own words.",
    },
  ],
};
