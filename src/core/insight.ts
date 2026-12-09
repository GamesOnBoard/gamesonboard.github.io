import type { BasePacket } from "./packet";

/**
 * Shared wording for the insight line under each move's headline. Every
 * sentence is filled from engine facts in the packet; nothing here guesses.
 */

/** At most `max` sentences, most important first, or null when there is nothing to add. */
export function insightText(parts: Array<string | null | undefined | false>, max = 2): string | null {
  const kept = parts.filter((x): x is string => !!x).slice(0, max);
  return kept.length ? kept.join(" ") : null;
}

/** "a man" / "two men" style counts for small numbers. */
export function count(n: number, one: string, many: string): string {
  const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  return `${words[n] ?? n} ${n === 1 ? one : many}`;
}

/** Plain words for how far a 0..100 estimate leans: used only when both bots agree. */
function leanWords(pct: number): string {
  if (pct >= 90) return "close to winning";
  if (pct >= 75) return "clearly ahead";
  if (pct >= 60) return "ahead";
  return "slightly ahead";
}

/**
 * Who is ahead in plain words, from both bots' own estimates of the position
 * after the move (the mover's search and the opponent's reply search).
 * Two-player games only; says nothing when the bots disagree.
 */
export function standingLine(p: BasePacket, names: readonly string[]): string | null {
  if (!p.reaction || p.winPcts) return null;
  const mine = p.winPct;
  const theirs = 100 - p.reaction.winPct; // the opponent's bot's view of the mover's chances
  const lo = Math.min(mine, theirs);
  const hi = Math.max(mine, theirs);
  if (lo >= 40 && hi <= 60) return "Both bots see the game as roughly even.";
  if (lo > 50) return `Both bots now see ${names[p.player]} as ${leanWords(lo)}.`;
  if (hi < 50) return `Both bots now see ${names[1 - p.player]} as ${leanWords(100 - hi)}.`;
  return null;
}

/** "Dark's", "Defenders'" */
export function possessive(name: string): string {
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}
