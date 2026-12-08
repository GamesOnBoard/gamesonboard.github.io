import type { RuleText } from "../../core/game";
import { startDice } from "./engine";
import type { LiarsOptions } from "./options";

/** Liar's Dice rules in our own words, keyed by rule id. */
export function liarsRules(o: LiarsOptions): RuleText[] {
  const k = startDice(o);
  return [
    {
      id: "setup",
      title: "Setup",
      summary: `Each player has ${k} dice and a cup. Both shake their dice under the cup and peek at their own, keeping them hidden from the other player. Dark starts the first round.`,
    },
    {
      id: "open",
      title: "Opening a round",
      summary: "The starting player makes a bid: a claim about all the dice under both cups, such as \"three 5s\", meaning at least three dice show a 5.",
    },
    {
      id: "raise",
      title: "Raising",
      summary: "Players take turns. Each must either make a higher bid or challenge the last one. A higher bid names more dice (four of anything beats three of anything), or the same number of dice showing a higher number (three 6s beats three 5s).",
    },
    {
      id: "count",
      title: "Counting",
      summary: o.wildOnes
        ? "When a bid is challenged, both cups are lifted and the dice showing the bid number are counted. Ones are wild: every 1 counts as the bid number. Because of this, ones cannot be bid on their own."
        : "When a bid is challenged, both cups are lifted and the dice showing the bid number are counted. Every number, ones included, counts only as itself.",
    },
    {
      id: "challenge",
      title: "Calling a lie",
      summary: "Instead of raising, you may call the last bid a lie. If there are at least as many matching dice as the bid claimed, the bid was true and you lose a die. If there are fewer, the bidder loses a die.",
    },
    {
      id: "spot",
      title: "Spot on",
      summary: o.spotOn
        ? "Instead of raising or calling a lie, you may say the last bid is exactly right. If the count matches the bid exactly, the bidder loses a die; otherwise you do."
        : "In this ruleset there is no spot-on call: you either raise or call a lie.",
    },
    {
      id: "win",
      title: "New rounds and winning",
      summary: "After each challenge everyone rolls their remaining dice again, and the player who lost a die starts the next round. A player who loses their last die loses the game.",
    },
  ];
}
