import type { StrategyGuide } from "../../core/guide";

/** Crazy Eights strategy in our own words. */
export const eightsGuide: StrategyGuide = {
  intro:
    "Crazy Eights is a shedding game: the first player with no cards wins, and the cards still in the other hand become points. Luck decides single hands, but over a match the player who manages suits and saves the eights comes out ahead.",
  sections: [
    {
      id: "eights",
      title: "Save your eights",
      lead: "An eight is a free pass. Spend it when nothing else will do.",
      points: [
        "An eight fits on anything, so holding one means you never have to draw. Playing it while another card would fit wastes that safety.",
        "An eight caught in your hand at the end costs 50 points, so do not hoard several to the very end either.",
        "When you play one, name the suit you hold most of.",
      ],
      tags: ["Wild eight", "Early eight"],
    },
    {
      id: "suits",
      title: "Steer toward your long suit",
      lead: "The more cards you hold in the suit in play, the more turns you can play without drawing.",
      points: [
        "Matching by rank is how you switch suits without an eight. Use it to move play into the suit you hold most of.",
        "If you hold few of the current suit, a rank match that switches suit is often better than following.",
        "Count what your opponent drew on: if they drew when hearts were led, they probably hold few hearts.",
      ],
      tags: ["Change suit", "Follow suit", "Only move"],
    },
    {
      id: "shut",
      title: "Shut your opponent out",
      lead: "Every card your opponent draws is a card they must later get rid of.",
      points: [
        "Lead the suit your opponent is short in, and they draw instead of play.",
        "Late in a hand, when your opponent has one or two cards left, switching to a suit they lack can save the hand.",
      ],
      tags: ["Shut out", "Draw", "Pass"],
    },
    {
      id: "points",
      title: "Shed heavy cards",
      lead: "If you cannot win the hand, lose it cheaply.",
      points: [
        "Kings, queens and jacks cost 10 each if caught; low cards cost little. With a free choice, play the heavier card.",
        "When the stock runs low, think about what is left in your hand if the game blocks.",
      ],
      tags: ["Out", "Blocked"],
    },
    {
      id: "draw-one",
      title: "With the Draw one card rule",
      lead: "If drawing is capped at one card, being blocked costs less.",
      points: [
        "A failed draw only adds one card, so saving an eight for an emergency is worth a little less. Use it sooner to steer to your long suit.",
        "Shutting the opponent out is weaker too: they draw one and pass, rather than filling their hand. Prefer plays that shed your heavy cards.",
        "Passes become common. Count them: a player who passes twice on the same suit holds none of it.",
      ],
    },
    {
      id: "last-cards",
      title: "The last few cards",
      lead: "The end of a hand is where the points are decided.",
      points: [
        "When you are down to two cards, keep one that fits many situations, such as an eight or a card of the most common suit left.",
        "When your opponent is down to one card, do not leave the suit they are most likely to hold. If they drew on hearts earlier, steer toward hearts.",
        "If you cannot win the hand, play your highest cards first, so whatever is caught in your hand costs less.",
      ],
    },
  ],
  sources: [
    {
      title: "Crazy Eights, rules and variants",
      by: "Wikipedia contributors and Pagat.com (John McLeod)",
      use: "ideas-only",
      note: "The standard two-player rules and scoring. Rules in our own words.",
      url: "https://www.pagat.com/eights/crazy8s.html",
    },
    {
      title: "Bot observations",
      by: "OnBoard",
      use: "ours",
      note: "Which plays the bots favour.",
    },
  ],
};
