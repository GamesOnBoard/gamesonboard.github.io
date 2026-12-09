import type { PlayerId } from "./game";
import { insightText } from "./insight";
import { list } from "./packet";
import type { Fact } from "./why-not";

/**
 * Insight facts for capture games with a royal piece (Chess, Xiangqi, Shogi):
 * which pieces a move saves, leaves open or newly attacks, material, and
 * mate-in-one threats. Everything is read off the engine's legal moves.
 */
export interface CaptureRules<S, M> {
  turn(s: S): PlayerId;
  /** The same position with `side` to move (a "null move"). */
  passTo(s: S, side: PlayerId): S;
  /** Legal moves; empty when the game is over. */
  moves(s: S): M[];
  apply(s: S, m: M): S;
  /** Source cell, or -1 for a drop. */
  from(m: M): number;
  to(m: M): number;
  /** The raw piece code on a cell (0 = empty), to tell whether a piece stayed put. */
  at(s: S, cell: number): number;
  /** Value of the piece on `cell`; 0 for the royal piece, which is never counted as a target. */
  value(s: S, cell: number): number;
  pieceName(s: S, cell: number): string;
  /** Is `cell` covered by a piece of `by`? */
  defended(s: S, cell: number, by: PlayerId): boolean;
  inCheck(s: S, side: PlayerId): boolean;
  cellName(c: number): string;
  notation(s: S, m: M): string;
  /** Material per side, rounded, by the game's own value table. */
  material(s: S): number[];
}

export interface Target {
  sq: string;
  piece: string;
  /** Squares of the pieces that can take it. */
  by: string[];
}

export interface CaptureInsight {
  /** Material before and after the move: [seat 0, seat 1]. */
  materialBefore: number[];
  materialAfter: number[];
  /** Mover's pieces the opponent could have won before this move and no longer can. */
  saved: Target[];
  /** Mover's pieces the opponent can now win (undefended, or attacked by something cheaper). */
  hanging: Array<Target & { wasOpen: boolean }>;
  /** Opponent pieces the mover could now win that it could not before. */
  newTargets: Target[];
  /** The mover would mate with this move if it were their turn again. */
  mateThreat: string | null;
  /** The opponent had a mate in one before this move and has none now. */
  stopsMate: string | null;
}

/** Pieces `attacker` could win if it were their move: undefended, or taken by a cheaper piece. */
function winnable<S, M>(g: CaptureRules<S, M>, s: S, attacker: PlayerId): Map<number, Target> {
  const t = g.turn(s) === attacker ? s : g.passTo(s, attacker);
  const victim = (1 - attacker) as PlayerId;
  const out = new Map<number, Target>();
  for (const m of g.moves(t)) {
    const from = g.from(m);
    const to = g.to(m);
    if (from < 0 || g.at(t, to) === 0) continue;
    const worth = g.value(t, to);
    if (worth === 0) continue;
    if (g.defended(t, to, victim) && g.value(t, from) >= worth - 0.5) continue;
    const hit = out.get(to) ?? { sq: g.cellName(to), piece: g.pieceName(t, to), by: [] };
    if (!hit.by.includes(g.cellName(from))) hit.by = [...hit.by, g.cellName(from)].sort();
    out.set(to, hit);
  }
  return out;
}

function isMate<S, M>(g: CaptureRules<S, M>, s: S): boolean {
  return g.inCheck(s, g.turn(s)) && g.moves(s).length === 0;
}

/** A move that mates at once if `side` were to move in `s`, in the game's notation, or null. */
function mateInOne<S, M>(g: CaptureRules<S, M>, s: S, side: PlayerId): string | null {
  const foe = (1 - side) as PlayerId;
  if (g.turn(s) !== side && g.inCheck(s, foe)) return null; // not a real position
  const t = g.turn(s) === side ? s : g.passTo(s, side);
  for (const m of g.moves(t)) {
    const a = g.apply(t, m);
    if (g.inCheck(a, foe) && g.moves(a).length === 0) return g.notation(t, m);
  }
  return null;
}

export function captureInsight<S, M>(g: CaptureRules<S, M>, before: S, move: M): CaptureInsight {
  const me = g.turn(before);
  const foe = (1 - me) as PlayerId;
  const after = g.apply(before, move);
  const mate = isMate(g, after);
  const from = g.from(move);
  const to = g.to(move);
  const none = new Map<number, Target>();
  const foeBefore = winnable(g, before, foe);
  const foeAfter = mate ? none : winnable(g, after, foe);
  const mineBefore = winnable(g, before, me);
  const mineAfter = mate ? none : winnable(g, after, me);
  const stayed = (c: number) => g.at(before, c) === g.at(after, c);
  const saved = [...foeBefore.entries()].filter(([c]) => c !== from && !foeAfter.has(c) && stayed(c)).map(([, t]) => t);
  if (from >= 0 && foeBefore.has(from) && !foeAfter.has(to)) saved.unshift(foeBefore.get(from)!);
  const hanging = [...foeAfter.entries()].map(([c, t]) => ({ ...t, wasOpen: c === to ? from >= 0 && foeBefore.has(from) : foeBefore.has(c) && stayed(c) }));
  const newTargets = [...mineAfter.entries()].filter(([c, t]) => !(mineBefore.has(c) && mineBefore.get(c)!.piece === t.piece)).map(([, t]) => t);
  const foeMate = mateInOne(g, before, foe);
  return {
    materialBefore: g.material(before),
    materialAfter: g.material(after),
    saved,
    hanging,
    newTargets,
    mateThreat: mate || g.inCheck(after, foe) ? null : mateInOne(g, after, me),
    stopsMate: foeMate && !mate && !mateInOne(g, after, foe) ? foeMate : null,
  };
}

/** The packet fields the insight line reads. */
export interface CaptureMoveFacts {
  player: number;
  from: string | null;
  to: string;
  captured: string | null;
  /** Promotion (Chess "promo", Shogi "promoted"), which also changes material. */
  promo?: string | null;
  promoted?: string | null;
  check: boolean;
  mate: boolean;
  threatens: Array<{ sq: string; piece: string }>;
  insight?: CaptureInsight;
}

/** "the bishop on c4", "the pawns on d4 and e6", "the knight on c3 and the rook on a1" */
function the(ts: Array<{ sq: string; piece: string }>): string {
  const kinds = [...new Set(ts.map((t) => t.piece))];
  if (kinds.length === 1) return `the ${kinds[0]}${ts.length > 1 ? "s" : ""} on ${list(ts.map((t) => t.sq))}`;
  return list(ts.map((t) => `the ${t.piece} on ${t.sq}`));
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Layer 1b for capture games: what the move changes, at most two sentences. */
export function captureInsightLine(p: CaptureMoveFacts, names: readonly string[], opts: { material?: boolean } = {}): string | null {
  const ins = p.insight;
  if (!ins || p.mate) return null;
  const who = names[p.player];
  const foe = names[1 - p.player];
  const parts: string[] = [];
  if (ins.stopsMate) parts.push(`It stops ${foe}'s threat of mate with ${ins.stopsMate}.`);
  if (ins.mateThreat) parts.push(`${who} now threatens mate with ${ins.mateThreat}.`);
  const mine = (m: number[]) => (p.player === 0 ? [m[0], m[1]] : [m[1], m[0]]);
  const [a, b] = mine(ins.materialAfter);
  const [a0, b0] = mine(ins.materialBefore);
  // Only captures and promotions count: a Shogi drop moves value from hand to board, which is not a gain.
  if (opts.material !== false && (p.captured || p.promo || p.promoted) && (a !== a0 || b !== b0)) {
    if (a === b) parts.push(`Material is level again, ${a} each.`);
    else if (a > b) parts.push(`${who} ${a0 > b0 ? "is further ahead" : "is now ahead"} on material, ${a} to ${b}.`);
    else parts.push(`${foe} is still ahead on material, ${b} to ${a}.`);
  }
  const moved = ins.hanging.find((t) => t.sq === p.to);
  const others = ins.hanging.filter((t) => t.sq !== p.to).slice(0, 2);
  if (moved && p.captured) parts.push(`${foe} can take back from ${list(moved.by)}.`);
  else if (moved) parts.push(`It leaves the ${moved.piece} open to capture from ${list(moved.by)}.`);
  else if (others.length > 0) {
    const by = [...new Set(others.flatMap((t) => t.by))].sort();
    if (others.every((t) => t.wasOpen)) parts.push(`${cap(the(others))} ${others.length > 1 ? "are" : "is"} still open to capture from ${list(by)}.`);
    else parts.push(`It leaves ${the(others)} open to capture from ${list(by)}.`);
  } else {
    const s = p.captured ? ins.saved.filter((t) => t.sq !== p.from) : ins.saved;
    if (s.length === 1 && s[0].sq === p.from) parts.push(`It moves the ${s[0].piece} out of danger.`);
    else if (s.length > 0) parts.push(`It ends ${foe}'s threat to ${the(s.slice(0, 2))}.`);
  }
  if (ins.mateThreat) return insightText(parts);
  // The moved piece's own attacks are already tags (Attack, Fork); name other new targets, such as a discovered attack.
  const fresh = ins.newTargets.filter((t) => !p.threatens.some((x) => x.sq === t.sq));
  if (fresh.length > 0) parts.push(`${who} can now win ${the(fresh.slice(0, 2))}.`);
  else if (p.threatens.length > 0 && !p.check) parts.push(`${who} now threatens ${the(p.threatens.slice(0, 2))}.`);
  return insightText(parts);
}

/** Squares and numbers the insight line may name, for the game's guardrail. */
export function captureInsightAllowed(ins: CaptureInsight | undefined, squareRe: RegExp): { squares: string[]; numbers: number[] } {
  if (!ins) return { squares: [], numbers: [] };
  const squares: string[] = [];
  for (const t of [...ins.saved, ...ins.hanging, ...ins.newTargets]) squares.push(t.sq, ...t.by);
  for (const san of [ins.mateThreat, ins.stopsMate]) squares.push(...(san?.match(squareRe) ?? []));
  return { squares, numbers: [...ins.materialBefore, ...ins.materialAfter] };
}

/** Guardrail for "N each" and "N to M" material numbers. */
export function checkMaterialNumbers(text: string, allowed: number[]): string[] {
  const ok = new Set(allowed.map(String));
  return (text.match(/\b\d+(?= each| to \d)|(?<=\d to )\d+/g) ?? []).filter((n) => !ok.has(n)).map((n) => `number ${n} is not in the facts`);
}

/**
 * Facts for "why not this move" in capture games: material won, pieces left
 * open, mate threats and new attacks, each keyed so the move played and an
 * alternative can be compared (see src/core/why-not.ts).
 */
export function captureFacts<S, M>(g: CaptureRules<S, M>, before: S, move: M): Fact[] {
  const me = g.turn(before);
  const n = g.notation(before, move);
  const ins = captureInsight(g, before, move);
  const gain = (m: number[]) => m[me] - m[1 - me];
  const won = gain(ins.materialAfter) - gain(ins.materialBefore);
  const facts: Fact[] = [];
  const to = g.to(move);
  const capture = g.from(move) >= 0 && g.at(before, to) !== 0;
  // Material: one fact per point won, so a move that wins more tells itself apart from one that wins less.
  // Only captures count; a promotion is its own fact, and a Shogi drop only moves value from hand to board.
  if (capture) {
    const taken = `the ${g.pieceName(before, to)} on ${g.cellName(to)}`;
    for (let k = 1; k <= Math.min(won, 20); k++) facts.push({ key: `won${k}`, rank: 80, miss: k === 1 ? `It does not take ${taken} as ${n} does.` : `It takes less material than ${n}.` });
  } else if (g.from(move) >= 0 && won > 0) facts.push({ key: "promotes", rank: 75, miss: `It does not promote as ${n} does.` });
  for (const t of ins.hanging) facts.push({ key: `open:${t.sq}:${t.piece}`, rank: 70, bad: `It would leave the ${t.piece} on ${t.sq} open to capture from ${list(t.by)}.` });
  if (ins.mateThreat) facts.push({ key: "mate-threat", rank: 60, miss: `It makes no mate threat; ${n} threatens ${ins.mateThreat}.` });
  for (const t of ins.newTargets) facts.push({ key: `target:${t.sq}:${t.piece}`, rank: 40, miss: `It does not attack the ${t.piece} on ${t.sq} as ${n} does.` });
  return facts;
}
