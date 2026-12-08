import { FOSTER_HOYLE, type StrategyGuide } from "../../core/guide";

/** Dominoes strategy in our own words. */
export const dominoGuide: StrategyGuide = {
  intro:
    "Dominoes looks like pure luck of the draw, but over a match the better player wins far more often. The skill is in counting: which numbers are out, which numbers your opponent has shown they lack, and how many pips you would be caught holding if the hand ended now.",
  sections: [
    {
      id: "heavy",
      title: "Get rid of heavy tiles",
      lead: "Pips left in your hand are points for your opponent.",
      points: [
        "When you have a free choice, play a high tile such as 6-5 or 6-6 rather than a low one. If the hand goes against you, you are caught with fewer pips.",
        "This matters most when the hand looks likely to block, since then the lower pip count wins.",
        "Do not follow the rule blindly: a heavy tile that leaves you with no follow-up can cost more than it saves.",
      ],
      tags: ["Shed weight", "Domino"],
    },
    {
      id: "doubles",
      title: "Play doubles early",
      lead: "A double matches only one number, so it is the easiest tile to get stuck with.",
      points: [
        "A 4-4 can only go on a 4. A 4-2 can go on a 4 or a 2. So doubles are hard to place late in a hand.",
        "When a double fits and nothing more urgent is on, play it.",
        "A double you cannot place may become a heavy tile caught in your hand at the end.",
      ],
      tags: ["Double"],
    },
    {
      id: "variety",
      title: "Keep your options open",
      lead: "Hold on to a spread of different numbers.",
      points: [
        "After each play, count how many of your tiles still fit the open ends. More fits means less chance of being forced to draw or pass.",
        "If you hold several tiles of one number, try to keep that number showing on an end. You can play to it, and your opponent may not be able to.",
        "Avoid leaving yourself with tiles that only match numbers already mostly played.",
      ],
      tags: ["Keep options", "No follow-up", "Build the line", "Only move"],
    },
    {
      id: "count",
      title: "Count the numbers",
      lead: "Each number appears on seven tiles. Once you know where they are, you know who can play.",
      points: [
        "Each number from 0 to 6 appears on exactly seven tiles. Count how many of a number are on the table and in your hand to see how many your opponent could hold.",
        "When your opponent passes or draws on certain ends, they have shown they hold none of those numbers. The bots remember this, and so should you.",
        "Using that knowledge, leave ends your opponent cannot match. Making them pass or draw is often the strongest play there is.",
      ],
      tags: ["Lock out", "Pass", "Draw"],
    },
    {
      id: "block",
      title: "Blocked hands",
      lead: "When nobody can play, the lighter hand wins.",
      points: [
        "Late in a block game, check whether the hand might lock up. If you hold fewer pips than your opponent, closing the ends to a number they lack can win the hand outright.",
        "If you hold more, keep the line open and race to go out.",
      ],
      tags: ["Blocked"],
    },
    {
      id: "first-tile",
      title: "The first tile",
      lead: "The opening tile sets the two numbers everyone plays to.",
      points: [
        "Lead a tile whose numbers you hold several of. Both ends then show numbers you can follow.",
        "A heavy double is a fine opening when you have other tiles of that number: it gets weight out of your hand and you can play on it.",
        "Avoid opening with a tile whose numbers you hold none of; you hand both ends to your opponent.",
      ],
    },
    {
      id: "boneyard",
      title: "With the boneyard",
      lead: "When stuck players must draw, the hand plays differently.",
      points: [
        "Drawing adds tiles and pips to your hand, so forcing your opponent to draw is worth even more than forcing a pass.",
        "Tiles left in the boneyard are hidden from both players. Count them in with the unseen tiles when you work out what your opponent may hold.",
        "With the draw rule hands rarely block, so racing to go out matters more than holding a low pip count.",
      ],
    },
  ],
  sources: [
    { ...FOSTER_HOYLE, note: "The block and draw games for two players and their scoring; its general advice on playing heavy tiles and doubles early. Rules in our own words." },
    {
      title: "Bot observations",
      by: "OnBoard",
      use: "ours",
      note: "The counting advice and which plays the bots favour.",
    },
  ],
};
