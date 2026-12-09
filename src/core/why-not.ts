import type { GameResult } from "./game";

/**
 * Why the bot passed over a move: an engine fact that holds after the move
 * played but not after the alternative, or the other way round. Every
 * sentence comes from comparing the two positions the engine produces; when
 * the two differ in nothing we can name, the reason is left out and the
 * viewer shows only the bot's estimates.
 */

/** One fact about the position after a move. Facts with the same key compare across moves. */
export interface Fact {
  key: string;
  /** Higher ranks are said first. */
  rank: number;
  /** Said when the alternative has this fact and the move played does not (something it would give away). */
  bad?: string;
  /** Said when the move played has this fact and the alternative does not (something it would miss). */
  miss?: string;
  /** A count to compare when both moves have the fact: said (with `say`) when the alternative's is worse. */
  value?: number;
  better?: "high" | "low";
  /** How much worse the alternative must be before it counts (default 1). */
  margin?: number;
  say?: (alt: number, played: number, playedNotation: string) => string;
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** Small counts in words ("two"), larger ones in digits; "no" only where `zero` is given. */
export function numWord(n: number, zero = "none"): string {
  return n === 0 ? zero : (WORDS[n] ?? String(n));
}

/** A count to compare between the two moves, e.g. seeds captured or rolls that hit. */
export function measure(key: string, rank: number, value: number, better: "high" | "low", say: Fact["say"], margin = 1): Fact {
  return { key, rank, value, better, say, margin };
}

/** The highest-ranked fact that tells the two moves apart, or null. */
export function contrast(played: Fact[], alt: Fact[], playedNotation = ""): string | null {
  const inPlayed = new Map(played.map((f) => [f.key, f]));
  const inAlt = new Set(alt.map((f) => f.key));
  const said: Array<{ rank: number; text: string }> = [];
  for (const f of alt) {
    const p = inPlayed.get(f.key);
    if (f.value !== undefined && p?.value !== undefined && f.say) {
      const worse = f.better === "high" ? p.value - f.value : f.value - p.value;
      if (worse >= (f.margin ?? 1)) said.push({ rank: f.rank, text: f.say(f.value, p.value, playedNotation) });
    } else if (f.bad && !p) said.push({ rank: f.rank, text: f.bad });
  }
  for (const f of played) if (f.miss && !inAlt.has(f.key)) said.push({ rank: f.rank, text: f.miss });
  said.sort((a, b) => b.rank - a.rank);
  return said[0]?.text ?? null;
}

/** What the shared end-of-game facts need from a game. */
export interface WhyRules<S, M> {
  turn(s: S): number;
  moves(s: S): M[];
  apply(s: S, m: M): S;
  result(s: S): GameResult | null;
  notation(s: S, m: M): string;
  names: readonly string[];
  /** The opponent's reply is known (no dice or hidden cards between), so a winning reply can be named. */
  repliesKnown?: boolean;
  /** Game-specific wording for "this move wins at once" and "this hands the opponent a winning reply". */
  winsText?(notation: string): string;
  givesWinText?(foe: string, reply: string): string;
}

/** Facts every game shares: the move wins, draws or loses at once, or hands the opponent a winning reply. */
export function endFacts<S, M>(g: WhyRules<S, M>, before: S, move: M): Fact[] {
  const me = g.turn(before);
  const n = g.notation(before, move);
  const after = g.apply(before, move);
  const r = g.result(after);
  if (r) {
    if (r.winner === me) return [{ key: "wins", rank: 100, miss: g.winsText ? g.winsText(n) : `It does not win at once; ${n} does.` }];
    if (r.winner === null) return [{ key: "draws", rank: 92, bad: "It would end the game in a draw." }];
    return [{ key: "loses", rank: 99, bad: "It would lose the game at once." }];
  }
  if (g.repliesKnown === false) return [];
  const foe = g.turn(after);
  if (foe === me) return [];
  for (const m of g.moves(after)) {
    const rr = g.result(g.apply(after, m));
    if (rr && rr.winner === foe) return [{ key: "gives-win", rank: 95, bad: g.givesWinText ? g.givesWinText(g.names[foe], g.notation(after, m)) : `It would let ${g.names[foe]} win at once with ${g.notation(after, m)}.` }];
  }
  return [];
}

/**
 * The reason for one passed-over candidate: shared end-of-game facts plus
 * the game's own `facts`, compared between the move played and `alt`.
 */
export function whyNotWith<S, M>(g: WhyRules<S, M>, before: S, played: M, alt: string, facts: (before: S, m: M) => Fact[] = () => []): string | null {
  const other = g.moves(before).find((m) => g.notation(before, m) === alt);
  if (other === undefined) return null;
  return contrast([...endFacts(g, before, played), ...facts(before, played)], [...endFacts(g, before, other), ...facts(before, other)], g.notation(before, played));
}
