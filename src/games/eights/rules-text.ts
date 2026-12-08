import type { RuleText } from "../../core/game";
import { target } from "./engine";
import type { EightsOptions } from "./options";

/** Crazy Eights rules in our own words, keyed by rule id. */
export function eightsRules(o: EightsOptions): RuleText[] {
  return [
    {
      id: "deal",
      title: "The deal",
      summary: "Use a standard 52-card deck. Each player gets seven cards. The rest form the stock, face down, and its top card is turned up to start the discard pile (an eight turned up goes back into the stock). The players take turns leading off each hand.",
    },
    {
      id: "play",
      title: "Playing a card",
      summary: "On your turn, play one card onto the discard pile that matches the top card's suit or its rank. A 7♠ can go on any spade or on any 7.",
    },
    {
      id: "eights",
      title: "Eights are wild",
      summary: "An eight can be played on any card. When you play one, you name a suit, and the next player must follow that suit (or play another eight).",
    },
    {
      id: "draw",
      title: "When you cannot play",
      summary: o.drawOne
        ? "If you have no card that fits, draw one card from the stock. If it fits you may play it at once; otherwise your turn passes. With the stock empty, you simply pass."
        : "If you have no card that fits, draw from the stock one card at a time until you get one you can play. With the stock empty, you pass.",
    },
    {
      id: "out",
      title: "Going out",
      summary: "The first player to get rid of every card wins the hand.",
    },
    {
      id: "blocked",
      title: "A blocked hand",
      summary: "If the stock is empty and neither player can play, the hand ends. The player whose cards are worth less scores the difference between the two hands.",
    },
    {
      id: "scoring",
      title: "Scoring",
      summary: "The winner of a hand scores the cards left in the other player's hand: 50 for each eight, 10 for each king, queen and jack, 1 for each ace, and face value for the rest.",
    },
    {
      id: "match",
      title: "Winning the match",
      summary: `Hands continue until someone reaches ${target(o)} points.`,
    },
    {
      id: "limit",
      title: "Length limit (ours)",
      summary: "To keep replays finite, we end a match after 30 hands; the higher score wins.",
    },
  ];
}
