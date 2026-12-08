import type { RuleText } from "../../core/game";
import type { MancalaOptions } from "./options";

/** Mancala rules in our own words, keyed by rule id. */
export function mancalaRules(o: MancalaOptions): RuleText[] {
  const total = o.seeds * 12;
  if (o.oware) {
    return [
      { id: "setup", title: "Setup", summary: `Two rows of six pits face each other; each player owns the row nearest them. Every pit starts with ${o.seeds} seeds, ${total} in all. A store at each end holds the seeds you capture. Dark goes first.` },
      { id: "sow", title: "Sowing", summary: "On your turn, pick up every seed from one of your pits and drop them one at a time into the following pits, counter-clockwise, around both rows. Seeds never go into the stores. If a pit holds 12 or more seeds, the sowing goes all the way round and skips the pit it started from." },
      { id: "capture", title: "Capturing", summary: "If your last seed lands in one of your opponent's pits and makes it hold exactly 2 or 3, you capture those seeds. Then look at the pit before it: if that is also on your opponent's side and holds 2 or 3, capture it too, and so on until the chain breaks." },
      { id: "grandslam", title: "No clean sweep", summary: "A move that would capture every seed on your opponent's side is allowed, but it captures nothing." },
      { id: "feed", title: "Feeding", summary: "If your opponent has no seeds at all, you must choose a move that gives them some, if you have one." },
      { id: "end", title: "End of the game", summary: `The first player to capture more than ${total / 2} seeds wins, and ${total / 2} each is a draw. If a player cannot move, or the other cannot feed them, the game ends and each player keeps the seeds on their own side. We also end games after 300 turns this way; that limit is ours.` },
    ];
  }
  return [
    { id: "setup", title: "Setup", summary: `Two rows of six pits face each other; each player owns the row nearest them and the store at their right-hand end. Every pit starts with ${o.seeds} seeds, ${total} in all, and the stores start empty. Dark goes first.` },
    { id: "sow", title: "Sowing", summary: "On your turn, pick up every seed from one of your pits and drop them one at a time into the following pits, counter-clockwise." },
    { id: "store", title: "The stores", summary: "Sowing passes through your own store, dropping a seed in it like any pit, but skips your opponent's store. Seeds in a store stay there and count as your points." },
    { id: "extra", title: "Extra turn", summary: o.extraTurn ? "If your last seed lands in your own store, you take another turn straight away." : "In this ruleset, ending in your own store earns nothing extra; play passes as usual." },
    { id: "capture", title: "Capturing", summary: o.emptyCapture ? "If your last seed lands in an empty pit on your own side, you capture it together with every seed in the pit directly opposite, and put them all in your store. This works even when the opposite pit is empty." : "If your last seed lands in an empty pit on your own side and the pit directly opposite holds seeds, you capture both: your seed and all of the opposite seeds go into your store." },
    { id: "end", title: "End of the game", summary: "When either player's six pits are all empty, the game ends. The other player adds every seed left on their side to their store. Most seeds in store wins; equal is a draw." },
  ];
}
