import type { RuleText } from "../../core/game";
import { MAX_HANDS } from "./engine";
import type { GinOptions } from "./options";

/** Gin Rummy rules in our own words, keyed by rule id. */
export function ginRules(o: GinOptions): RuleText[] {
  const target = o.short ? 50 : 100;
  return [
    { id: "deal", title: "Players and deal", summary: "Two players each get ten cards from a standard 52-card deck. The next card is turned face up to start the discard pile; the rest form the face-down stock. Aces are low: A-2-3 is a run, Q-K-A is not." },
    { id: "melds", title: "Melds", summary: "A set is three or four cards of the same rank. A run is three or more cards in a row in one suit. Each card can be used in only one meld. Cards that fit no meld are deadwood: face cards count 10, aces 1, other cards their number." },
    { id: "draw", title: "Drawing", summary: "On your turn, first take either the top card of the stock or the top card of the discard pile. A card taken from the discard pile may not be thrown back on the same turn." },
    { id: "discard", title: "Discarding", summary: "End every turn by laying one card face up on the discard pile, so you always hold ten cards between turns." },
    {
      id: "knock",
      title: "Knocking and gin",
      summary: o.ginOnly
        ? "In this ruleset nobody may knock. A hand ends only when a player discards and the other ten cards all form melds: that is gin."
        : "After drawing, you may end the hand by discarding face down and showing your cards, if your deadwood adds up to 10 or less. That is a knock. With no deadwood at all it is gin.",
    },
    {
      id: "score",
      title: "Scoring a hand",
      summary: `The defender shows their hand and, after a knock (not after gin), may lay off loose cards on the knocker's melds. The knocker scores the difference in deadwood. If the defender has as little deadwood as the knocker or less, that is an undercut: the defender scores the difference${o.noUndercutBonus ? "" : " plus 25"}. Gin scores the defender's deadwood plus 25.`,
    },
    { id: "dead", title: "Dead hand", summary: "If only two cards are left in the stock and nobody has knocked, the hand is dead: nobody scores and the cards are dealt again." },
    { id: "end", title: "End of the match", summary: `Hands are dealt, alternating who goes first, until a player reaches ${target} points. That player wins the match. (We leave out the box and game bonuses some score sheets add.)` },
    { id: "limit", title: "Length limit (ours)", summary: `We stop a match after ${MAX_HANDS} hands; the player ahead wins. The limit is ours.` },
  ];
}
