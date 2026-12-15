import type { GameResult } from "./game";
import type { BotLevel } from "../bots/mcts";
import { possessive, standingLine } from "./insight";

/**
 * Fields every game's fact packet shares, so the viewer and key-moment logic
 * work the same for all games. Each game adds its own facts on top.
 */
export interface BasePacket {
  ply: number;
  /** Seat of the player who moved (0-based). */
  player: number;
  notation: string;
  ruleIds: string[];
  legalMoveCount: number;
  /** Top candidates the bot considered, best first. */
  candidates: Array<{
    notation: string;
    winRate: number;
    visits: number;
    /** For a move not played: an engine fact on why it was worse than the move played (see src/core/why-not.ts). */
    why?: string;
  }>;
  /** Mover's estimated chance to win after this move, 0..100. */
  winPct: number;
  /** Player 0's estimated chance to win after this move, 0..100 (two-player games). */
  p0WinPct: number;
  /** Every seat's estimated chance to win after this move, 0..100 (games with more than two players). */
  winPcts?: number[];
  /** Change in the mover's own estimate since their previous move. */
  swing: number;
  /** How the opponent's bot re-rated its own chances after this move. */
  reaction: { player: number; winPct: number; swing: number } | null;
  keyMoment: boolean;
}

export interface MoveText {
  /** Layer 1, always shown: one sentence on what happened. */
  what: string;
  /** Layer 1b, shown under the headline: what the move changes, from engine facts (threats, material, standing). */
  insight?: string | null;
  /** Layer 2, on tap: why the move is allowed. */
  why: string;
  /** Layer 3: why it is a good (or bad) choice. */
  smart: string | null;
}

export interface StrategyTag {
  /** Colour key for the viewer. */
  id: string;
  label: string;
  detail: string;
}

/** A recorded bot-vs-bot game, the shape every game's replay files share. */
export interface ReplayOf<O, RM extends { packet: BasePacket; text: MoveText }> {
  id: string;
  game: string;
  presetId: string;
  options: O;
  seed: number;
  players: Array<{ side: string; bot: BotLevel }>;
  moves: RM[];
  result: GameResult;
  keyMoments: number[];
}

/** Swing in a bot's own win estimate that marks a key moment (guess, to tune). */
export const KEY_MOMENT_POINTS = 15;

/**
 * A move is a key moment when the opponent, searching the position it
 * created, rates its own chances very differently than before. Each bot is
 * compared only with itself.
 */
export function attachReactions(
  packets: BasePacket[],
  points = KEY_MOMENT_POINTS,
  /** Replies with no estimate of their own. Yacht's opening roll is a single move but is still rated. */
  unrated: (p: BasePacket) => boolean = (p) => p.legalMoveCount <= 1,
): void {
  for (let i = 0; i + 1 < packets.length; i++) {
    const next = packets[i + 1];
    if (next.player === packets[i].player) continue;
    if (unrated(next)) continue; // forced replies are not searched
    packets[i].reaction = { player: next.player, winPct: next.winPct, swing: next.swing };
    packets[i].keyMoment = Math.abs(next.swing) >= points;
  }
}

/** "a, b and c" */
export function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}

/** Guardrail: every percentage or point count in the text must be one the packet allows. */
export function checkNumbers(text: string, allowed: Iterable<number | string>): string[] {
  const ok = new Set<string>([...allowed].map(String));
  const problems: string[] = [];
  for (const n of text.match(/\b\d+(?=%| points| of 36)/g) ?? []) {
    if (!ok.has(n)) problems.push(`number ${n} is not in the facts`);
  }
  return problems;
}

export function basePacketNumbers(p: BasePacket): number[] {
  return [
    p.winPct,
    Math.abs(p.swing),
    ...(p.reaction ? [p.reaction.winPct, Math.abs(p.reaction.swing)] : []),
    ...p.candidates.map((c) => c.winRate),
  ];
}

/** Shared "key moment" and "next best" sentences. */
/**
 * `byWin` is false for bots that do not pick by win chance (Hearts and Spades
 * pick by points, Liar's Dice by the odds of a bid): a higher win chance for
 * another move is then not a mistake, and the comparison is left out.
 */
export function smartLines(p: BasePacket, names: readonly string[], dice = false, byWin = true): string[] {
  const parts: string[] = [];
  if (p.keyMoment && p.reaction) {
    const dir = p.reaction.swing < 0 ? "down" : "up";
    parts.push(
      `Key moment: after this move${dice ? " and the next roll" : ""}, ${possessive(names[p.reaction.player])} bot rates its chance to win at ${p.reaction.winPct}%, ${dir} ${Math.abs(p.reaction.swing)} points from before.`,
    );
    const standing = standingLine(p, names);
    if (standing) parts.push(standing);
  }
  const alt = p.legalMoveCount > 1 ? p.candidates.find((c) => c.notation !== p.notation) : undefined;
  // Weaker bots add noise on purpose, so they sometimes play a move their own search rated lower. Say so plainly.
  if (alt && !byWin && alt.winRate > p.winPct) return parts;
  if (alt && alt.winRate >= p.winPct + 2) parts.push(`A slip: the bot's own search preferred ${alt.notation} (${alt.winRate}% to win, against ${p.winPct}% for this move). The weaker bots make mistakes on purpose, the way people do.`);
  else if (alt) parts.push(`The bot rated this move at ${p.winPct}% to win, against ${alt.winRate}% for its next choice, ${alt.notation}.`);
  return parts;
}
