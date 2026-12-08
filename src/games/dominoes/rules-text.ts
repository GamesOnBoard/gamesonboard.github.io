import type { RuleText } from "../../core/game";
import { target } from "./engine";
import type { DominoOptions } from "./options";

/** Dominoes rules in our own words, keyed by rule id. */
export function dominoRules(o: DominoOptions): RuleText[] {
  return [
    {
      id: "deal",
      title: "Tiles and the deal",
      summary: `A double-six set has 28 tiles, each with two ends showing 0 to 6 pips. Shuffle them face down and each take seven. ${o.draw ? "The other fourteen form the boneyard, to draw from later." : "The other fourteen stay out of play, face down, for the whole hand."} In the first hand, whoever holds the highest double leads it.`,
    },
    {
      id: "lead",
      title: "Leading",
      summary: "The first tile of a hand starts the line of play. In later hands, the winner of the previous hand leads any tile they like.",
    },
    {
      id: "play",
      title: "Playing a tile",
      summary: "Players take turns adding one tile to either open end of the line. The touching ends must match: a 4 goes next to a 4. A double is laid crosswise but still shows one number to match.",
    },
    {
      id: "stuck",
      title: "When you cannot play",
      summary: o.draw
        ? "If none of your tiles matches either end, draw one tile at a time from the boneyard until you can play. If the boneyard is empty, you pass."
        : "If none of your tiles matches either end, you pass and your opponent plays again.",
    },
    {
      id: "domino",
      title: "Going out",
      summary: "The first player to play their last tile ends the hand and wins it.",
    },
    {
      id: "blocked",
      title: "A blocked hand",
      summary: o.allPips
        ? "If neither player can play, the hand is blocked. Each player counts the pips left in their hand; the lower total wins the hand and scores the pips in both hands. A tie scores nothing."
        : "If neither player can play, the hand is blocked. Each player counts the pips left in their hand; the lower total wins the hand. A tie scores nothing.",
    },
    {
      id: "scoring",
      title: "Scoring",
      summary: o.allPips
        ? "The winner of a hand that ends by going out scores the pips left in the opponent's hand. A blocked hand scores the pips in both hands."
        : "The winner of a hand scores the number of pips left in the opponent's hand.",
    },
    {
      id: "match",
      title: "Winning the match",
      summary: `Hands continue until someone reaches ${target(o)} points. That player wins the match.`,
    },
    {
      id: "limit",
      title: "Length limit (ours)",
      summary: "To keep replays finite, we end a match after 40 hands; the higher score wins.",
    },
  ];
}
