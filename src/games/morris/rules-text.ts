import type { RuleText } from "../../core/game";
import { MAX_PLIES } from "./engine";
import type { MorrisOptions } from "./options";

/** Morris rules in our own words, keyed by rule id. */
export function morrisRules(o: MorrisOptions): RuleText[] {
  const n = o.twelve ? 12 : 9;
  return [
    {
      id: "setup",
      title: "Setup",
      summary: `The board is three squares, one inside the other, joined by lines at the middle of each side${o.twelve ? ", with diagonal lines joining their corners" : ""}. Pieces sit on the 24 points where lines meet or end. Each player has ${n} pieces in hand and the board starts empty. Dark goes first.`,
    },
    {
      id: "place",
      title: "Phase 1: placing",
      summary: `Players take turns putting one piece from their hand on any empty point. Pieces cannot move until all ${n * 2} have been placed.`,
    },
    {
      id: "move",
      title: "Phase 2: moving",
      summary: "Once every piece is placed, a turn means sliding one of your pieces along a line to a neighbouring empty point. Jumping over pieces is not allowed.",
    },
    {
      id: "fly",
      title: "Phase 3: flying",
      summary: o.flying
        ? "When a player is down to 3 pieces, their pieces may fly: move from any point to any empty point on the board. This gives the weaker side a fighting chance."
        : "In this ruleset there is no flying: a player with 3 pieces still slides one step at a time.",
    },
    {
      id: "mill",
      title: "Mills",
      summary: `Three of your pieces in a row along one line${o.twelve ? " (including the diagonals)" : ""} make a mill. Every time a move closes a new mill, whether by placing or moving, you remove one of your opponent's pieces. Opening a mill and closing it again on a later turn counts as a new mill.`,
    },
    {
      id: "remove",
      title: "Removing a piece",
      summary: o.millsProtected
        ? "The removed piece must not be part of one of your opponent's mills, unless every one of their pieces is in a mill. Removed pieces leave the game."
        : "In this ruleset you may remove any of your opponent's pieces, even one inside a mill. Removed pieces leave the game.",
    },
    {
      id: "win",
      title: "Winning",
      summary: "You win when your opponent is down to 2 pieces (they can no longer make a mill), or when it is their turn and none of their pieces can move.",
    },
    {
      id: "draw",
      title: "Draws",
      summary: `The game is drawn if ${o.drawAfterQuietPlies} moves in a row pass after placing with no piece removed${o.twelve ? ", or if all 24 points fill up during placing" : ""}. Club rules vary here; this limit is ours.`,
    },
    {
      id: "limit",
      title: "Length limit (ours)",
      summary: `A game that reaches ${MAX_PLIES / 2} moves each without a result is called a draw, even if pieces are still being removed. The limit is ours, so a simulation always ends.`,
    },
  ];
}
