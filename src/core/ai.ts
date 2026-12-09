import type { BasePacket, MoveText, StrategyTag } from "./packet";

/**
 * Live AI commentary (version 2 of the explanations). A small language model
 * running in the visitor's browser rewrites a move's facts as a coach would
 * say them. It only ever sees the fact packet's facts, and its text is shown
 * only if it passes the game's guardrail; otherwise the template text stays.
 */
export interface AiCommentary<P extends BasePacket> {
  /** The facts the model may use, one plain sentence per line. */
  facts(packet: P, text: MoveText, tags: StrategyTag[], names: readonly string[]): string[];
  /** Problems with model text, e.g. a square or number the facts never mention. Empty means safe to show. */
  check(text: string, packet: P, facts: string[]): string[];
}

export const AI_SYSTEM_PROMPT = [
  "You are a friendly board game coach commenting live on a game between two bots, for a beginner.",
  "Using only the FACTS, write 2 short sentences, at most 40 words: what the move did, then why it helps or what it risks, in plain words.",
  "Do not add squares, numbers, moves, pieces, threats, plans or results that the FACTS do not state. The game is not over.",
  "Avoid percentages unless it is a key moment. Copy square names (like c3) exactly. Say who moved by colour. No quotes, labels, lists or emoji.",
].join(" ");

export function aiUserPrompt(facts: string[]): string {
  return `FACTS:\n${facts.map((f) => `- ${f}`).join("\n")}\n\nCommentary:`;
}

/** Cleans raw model output: drops any thinking block, quotes and labels, and keeps at most three sentences. */
export function cleanAiText(raw: string): string {
  let t = raw.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();
  t = t.replace(/^(commentary|coach)\s*:\s*/i, "").replace(/^["“]|["”]$/g, "").trim();
  t = t.replace(/\s+/g, " ");
  const sentences = t.match(/[^.!?]+[.!?]+/g) ?? (t ? [t] : []);
  return sentences.slice(0, 3).map((x) => x.trim()).join(" ");
}

/**
 * Shared checks for model text: every number must appear in the facts, and the
 * text must be a sensible length. Games add their own checks on top.
 */
export function checkAiBasics(text: string, facts: string[]): string[] {
  const problems: string[] = [];
  if (text.length < 20) problems.push("too short");
  if (text.length > 400) problems.push("too long");
  if (/<\/?think>|FACTS|^-/m.test(text)) problems.push("echoes the prompt");
  const factText = facts.join(" ");
  const allowed = new Set(factText.match(/\d+/g) ?? []);
  // Numbers glued to a letter (square names like c3) are checked by the game.
  for (const n of text.match(/(?<![A-Za-z\d])\d+(?![A-Za-z\d])/g) ?? []) {
    if (!allowed.has(n)) problems.push(`number ${n} is not in the facts`);
  }
  // A percentage must be a percentage in the facts, not a piece count that happens to match.
  for (const pct of text.match(/\d+(?=\s*(%|percent))/g) ?? []) {
    if (!factText.includes(`${pct}%`)) problems.push(`${pct}% is not a percentage in the facts`);
  }
  return problems;
}
