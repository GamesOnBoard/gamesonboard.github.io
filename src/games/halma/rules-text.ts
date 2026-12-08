import type { RuleText } from "../../core/game";
import { depth } from "./engine";
import type { HalmaOptions } from "./options";

/** Chinese Checkers rules (two players) in our own words, keyed by rule id. */
export function halmaRules(o: HalmaOptions): RuleText[] {
  const pegs = o.small ? 6 : 10;
  return [
    { id: "setup", title: "Setup", summary: `The board is a six-pointed star of holes. With two players, each fills the ${depth(o)} rows of one point with ${pegs} pegs, on opposite sides. Dark starts at the bottom, Light at the top. Dark moves first.` },
    { id: "step", title: "Stepping", summary: "On your turn you move one peg. A step moves it to a neighbouring empty hole, in any of the six directions, backwards included." },
    {
      id: "hop",
      title: "Hopping",
      summary: o.longHops
        ? "Instead of stepping, a peg may hop over a single peg in a straight line, your own or your opponent's. In this ruleset the hopped peg may be far away: the holes between you and it must be empty, and you land the same distance beyond it on an empty hole. You may keep hopping in the same turn as long as hops are possible. Nothing is captured."
        : "Instead of stepping, a peg may hop over one neighbouring peg, your own or your opponent's, into the empty hole straight beyond it. You may keep hopping with the same peg in the same turn, in any directions, and stop whenever you like. Nothing is captured.",
    },
    { id: "side", title: "The side points", summary: "With two players the four side points are empty. A hop chain may pass through them, but a move may not end there." },
    { id: "win", title: "Winning", summary: `The first player to move all ${pegs} pegs into the opposite point wins. If an opponent's peg never leaves that point, you win once every hole there is filled and at least one of them holds your peg. Games that pass ${400} turns go to whoever is closer to home; that limit is ours.` },
  ];
}
