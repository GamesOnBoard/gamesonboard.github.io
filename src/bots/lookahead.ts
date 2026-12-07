import type { ChanceEngine, PlayerId } from "../core/game";
import { mulberry32, type Rng } from "../core/rng";
import type { BotLevel, SearchResult } from "./mcts";

/**
 * Bot for dice games. It cannot know the next roll, so it averages over all
 * of them, the way strong human players reason about odds:
 *
 * 1. Score every legal play with the game's position estimate.
 * 2. For the best `shortlist` plays, try each of the opponent's possible
 *    rolls, assume the opponent answers with their best reply, and average
 *    the results weighted by how likely each roll is.
 *
 * Lower levels skip step 2 and add noise, so they make human-like mistakes.
 */
export interface LookaheadLevel extends BotLevel {
  /** How many plays get the full look at the opponent's replies (0 = none). */
  shortlist: number;
  /** Random noise added to each play's score, so weaker bots err. */
  noise: number;
}

export interface DiceEngine<S, M> extends ChanceEngine<S, M> {
  /** Every distinct roll with its probability. */
  rolls(): Array<{ dice: number[]; p: number }>;
  withDice(state: S, dice: number[]): S;
}

export function lookaheadSearch<S, M>(
  engine: DiceEngine<S, M>,
  root: S,
  level: LookaheadLevel,
  rng: Rng = mulberry32(1),
): SearchResult<M> {
  const moves = engine.legalMoves(root);
  if (moves.length === 0) throw new Error("No legal moves to search");
  const mover = engine.currentPlayer(root);
  if (moves.length === 1) return { move: moves[0], candidates: [{ move: moves[0], visits: 0, winRate: 0.5 }], iterations: 0 };

  const scored = moves
    .map((m) => {
      const after = engine.apply(root, m);
      return { move: m, after, value: engine.heuristic!(after, mover), visits: 1 };
    })
    .sort((a, b) => b.value - a.value);

  let iterations = scored.length;
  const deep = scored.slice(0, level.shortlist);
  for (const c of deep) {
    if (engine.result(c.after)) continue;
    let total = 0;
    for (const { dice, p } of engine.rolls()) {
      const s = engine.withDice(c.after, dice);
      const replies = engine.legalMoves(s);
      const foe = engine.currentPlayer(s) as PlayerId;
      let bestForFoe = -1;
      let valueForMover = 0;
      for (const r of replies) {
        const after = engine.apply(s, r);
        const v = engine.heuristic!(after, foe);
        iterations++;
        if (v > bestForFoe) {
          bestForFoe = v;
          valueForMover = 1 - v;
        }
      }
      total += p * valueForMover;
    }
    c.value = total;
    c.visits = 1 + engine.rolls().length;
  }
  // Plays without the deeper look rank below every play that had it.
  const ranked = [...deep, ...scored.slice(level.shortlist)];
  const noisy = ranked.map((c, i) => ({ c, key: (i < deep.length ? 1 : 0) * 10 + c.value + (rng() - 0.5) * 2 * level.noise }));
  noisy.sort((a, b) => b.key - a.key);
  const all = noisy.map(({ c }) => ({ move: c.move, visits: c.visits, winRate: Math.min(1, Math.max(0, c.value)) }));
  // The chosen play first, then the rest from best to worst.
  const candidates = [all[0], ...all.slice(1).sort((a, b) => b.winRate - a.winRate)];
  return { move: candidates[0].move, candidates, iterations };
}
