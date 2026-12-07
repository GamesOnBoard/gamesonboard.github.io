import type { RuleText } from "../../core/game";
import type { HeartsOptions } from "./options";

/** Hearts rules in our own words, keyed by rule id. */
export function heartsRules(o: HeartsOptions): RuleText[] {
  return [
    { id: "deal", title: "The deal", summary: "Four players each get 13 cards from a standard 52-card deck. Aces are high. There are no trumps. The aim is to take as few points as possible." },
    {
      id: "pass",
      title: "Passing",
      summary: o.passing
        ? "Before play, each player passes three cards face down: to the left on the first hand, to the right on the second, across on the third, and no pass on the fourth, then the cycle repeats."
        : "In this ruleset nobody passes cards; play starts straight after the deal.",
    },
    { id: "first", title: "The first trick", summary: "Whoever holds the 2♣ leads it. On this first trick nobody may play a heart or the Q♠, unless they have nothing else they are allowed to play." },
    { id: "follow", title: "Following suit", summary: "Each player in turn, clockwise, plays one card. You must play a card of the suit that was led if you have one." },
    { id: "discard", title: "When you cannot follow", summary: "If you have no card of the suit led, you may play any card. This is the moment to get rid of hearts or the Q♠." },
    { id: "trick", title: "Winning a trick", summary: "The highest card of the suit led wins the trick; cards of other suits never win. The winner takes the four cards and leads the next trick." },
    { id: "lead", title: "Leading", summary: "The winner of a trick may lead any card they hold, except as limited by the hearts rule." },
    { id: "hearts", title: "Breaking hearts", summary: "Hearts may not be led until a heart has been played on an earlier trick, unless the leader holds nothing but hearts." },
    {
      id: "score",
      title: "Scoring a hand",
      summary: `Each heart you took counts 1 point and the Q♠ counts 13, so a hand holds 26 penalty points.${o.jackDiamonds ? " The J♦ is a bonus card: whoever takes it subtracts 10 points." : ""}`,
    },
    {
      id: "moon",
      title: "Shooting the moon",
      summary: o.moon
        ? "If one player takes all the hearts and the Q♠ in a hand, they score nothing and every other player scores 26 instead."
        : "In this ruleset there is no shooting the moon: taking every penalty card simply scores 26.",
    },
    { id: "end", title: "End of the match", summary: `Hands are dealt until someone reaches ${o.target} points or more. Then the player with the lowest score wins. We also stop after 40 hands; that limit is ours.` },
  ];
}
