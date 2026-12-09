import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { branchId, branchSeed, decisionFor } from "../src/core/branch";
import { simulateGame, type Replay } from "../src/games/checkers/simulate";
import { playLine } from "../src/core/runner";
import { BOT_LEVELS } from "../src/bots/mcts";
import { PRESETS } from "../src/games/checkers/options";
import { formatTries, parseDeepLink, parseTries } from "../site/src/viewer/links";

const fast = { ...BOT_LEVELS.beginner, iterations: 30 };
const english = PRESETS.find((p) => p.id === "english")!.options;
const simulateBranch = (a: { replay: Replay; at: number; notation: string; seed: number; onMove?: (m: Replay["moves"][number], i: number) => void }) =>
  playLine(simulateGame, a.replay, a.at, a.notation, a.seed, a.onMove);
const game = (): Replay => simulateGame({ presetId: "english", options: english, dark: fast, light: fast, seed: 7 });

describe("what-if lines", () => {
  it("keeps the recorded moves before the pick, plays the pick, then plays on to the end", () => {
    const r = game();
    const at = r.moves.findIndex((m) => m.packet.candidates.length > 1 && m.packet.legalMoveCount > 1);
    const pick = r.moves[at].packet.candidates.find((c) => c.notation !== r.moves[at].packet.notation)!;
    const streamed: number[] = [];
    const b = simulateBranch({ replay: r, at, notation: pick.notation, seed: 1, onMove: (_m, i) => streamed.push(i) });
    expect(b.moves.slice(0, at)).toEqual(r.moves.slice(0, at));
    expect(b.moves[at].packet.notation).toBe(pick.notation);
    // The pick keeps the estimates the visitor saw.
    expect(b.moves[at].packet.candidates).toEqual(r.moves[at].packet.candidates);
    expect(b.moves[at].packet.winPct).toBe(pick.winRate);
    expect(streamed).toEqual(b.moves.slice(at).map((_, i) => at + i));
    expect(b.result.reason).toBeTruthy();
    expect(b.id).toBe(branchId(r.id, at, pick.notation));
    expect(b.keyMoments).toEqual(b.moves.filter((m) => m.packet.keyMoment).map((m) => m.packet.ply));
  });

  it("plays the same line for the same pick", () => {
    const r = game();
    const at = r.moves.findIndex((m) => m.packet.candidates.length > 1 && m.packet.legalMoveCount > 1);
    const notation = r.moves[at].packet.candidates[1].notation;
    const seed = branchSeed(r.id, at, notation);
    const a = simulateBranch({ replay: r, at, notation, seed });
    const b = simulateBranch({ replay: r, at, notation, seed });
    expect(a.moves.map((m) => m.packet.notation)).toEqual(b.moves.map((m) => m.packet.notation));
  });

  it("refuses a move that is not legal there", () => {
    const r = game();
    expect(() => simulateBranch({ replay: r, at: 0, notation: "a1-a2", seed: 1 })).toThrow();
  });

  it("points a forced key move back to the decision before it", () => {
    const mv = (legal: number, cands: number) => ({ packet: { legalMoveCount: legal, candidates: new Array(cands).fill(0) } });
    expect(decisionFor([mv(7, 3), mv(1, 1), mv(1, 1)], 2)).toBe(0);
    expect(decisionFor([mv(7, 3), mv(4, 3)], 1)).toBe(1);
    expect(decisionFor([mv(1, 1)], 0)).toBeNull();
  });

  it("every recorded Checkers key moment has a choice to explore", () => {
    for (const preset of ["english", "international", "casual"]) {
      const { replays } = JSON.parse(readFileSync(`site/public/replays/checkers/${preset}.json`, "utf8")) as { replays: Replay[] };
      for (const r of replays) for (const k of r.keyMoments) expect(decisionFor(r.moves, k)).not.toBeNull();
    }
  });

  it("links carry the picks", () => {
    const tries = [{ at: 23, notation: "b6-a5" }, { at: 40, notation: "c3xe5xg7" }];
    expect(parseTries(formatTries(tries))).toEqual(tries);
    const link = parseDeepLink(`#preset=english&game=2&move=30&try=${formatTries(tries)}`, ["english"], "english");
    expect(link.tries).toEqual(tries);
    expect(parseTries("x:1")).toEqual([]);
  });
});
