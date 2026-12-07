import { describe, expect, it } from "vitest";
import {
  customState,
  gameResult,
  initialState,
  legalMovesInfo,
  moveNotation,
  neighbours,
  parsePoint,
} from "../src/games/morris/engine";
import { NINE, STRICT, TWELVE } from "../src/games/morris/options";
import { BOT_LEVELS, simulateGame } from "../src/games/morris/simulate";
import { morrisRules } from "../src/games/morris/rules-text";

const plays = (s: ReturnType<typeof initialState>) => legalMovesInfo(s).moves.map(moveNotation).sort();

describe("board", () => {
  it("has 24 points, 16 lines and the right neighbours", () => {
    const adj = neighbours(NINE);
    expect(adj).toHaveLength(24);
    expect(adj[parsePoint("d6")].map((i) => i).length).toBe(4); // middle of a side joins three squares
    expect(adj[parsePoint("a7")].length).toBe(2);
  });

  it("twelve men's morris adds diagonals", () => {
    expect(neighbours(TWELVE)[parsePoint("b6")].length).toBe(4);
  });
});

describe("rules", () => {
  it("starts with placing anywhere: 24 choices", () => {
    expect(plays(initialState(NINE))).toHaveLength(24);
  });

  it("closing a mill removes an opposing piece, sparing pieces in mills", () => {
    // Light has a mill on a1-d1-g1 and a loose piece on g7.
    const s = customState(NINE, { a7: "d", d7: "d", a1: "l", d1: "l", g1: "l", g4: "l" }, 0, [1, 0]);
    const closing = legalMovesInfo(s).moves.filter((m) => m.to === parsePoint("g7"));
    expect(closing.map(moveNotation).sort()).toEqual(["g7xg4"]);
  });

  it("with the switch off, pieces in mills can be removed", () => {
    const s = customState({ ...NINE, millsProtected: false }, { a7: "d", d7: "d", a1: "l", d1: "l", g1: "l", g4: "l" }, 0, [1, 0]);
    expect(legalMovesInfo(s).moves.filter((m) => m.to === parsePoint("g7"))).toHaveLength(4);
  });

  it("after placing, pieces slide to neighbouring points only", () => {
    const s = customState(NINE, { a7: "d", d6: "d", c3: "d", e5: "d", g1: "l", g4: "l", f2: "l" }, 0);
    expect(plays(s)).toContain("a7-d7");
    expect(plays(s)).not.toContain("a7-g7");
  });

  it("a player with 3 pieces flies, unless flying is switched off", () => {
    const s = customState(NINE, { a7: "d", d6: "d", c3: "d", g1: "l", g4: "l", f2: "l", d1: "l" }, 0);
    expect(plays(s)).toContain("a7-g7");
    const strict = customState(STRICT, { a7: "d", d6: "d", c3: "d", g1: "l", g4: "l", f2: "l", d1: "l" }, 0);
    expect(plays(strict)).not.toContain("a7-g7");
  });

  it("a player down to 2 pieces loses", () => {
    const s = customState(NINE, { a7: "d", d7: "d", g1: "l", g4: "l", f2: "l" }, 1);
    expect(gameResult(s)!.winner).toBe(1);
  });

  it("a blocked player loses", () => {
    // Dark's four pieces have no empty neighbouring point to slide to.
    const s = customState(NINE, { a7: "d", d7: "d", g7: "d", b2: "d", a4: "l", d6: "l", g4: "l", b4: "l", d2: "l" }, 0);
    expect(legalMovesInfo(s).moves).toHaveLength(0);
    expect(gameResult(s)!.winner).toBe(1);
  });
});

describe("replays", () => {
  it("a simulated game ends and every cited rule has rule text", () => {
    const r = simulateGame({ presetId: "nine", options: NINE, dark: BOT_LEVELS.beginner, light: BOT_LEVELS.beginner, seed: 5 });
    expect(r.moves.length).toBeGreaterThan(18);
    const ids = new Set(morrisRules(NINE).map((x) => x.id));
    for (const m of r.moves) for (const id of m.packet.ruleIds) expect(ids.has(id)).toBe(true);
    expect(ids.has(r.result.ruleId)).toBe(true);
  });
});
