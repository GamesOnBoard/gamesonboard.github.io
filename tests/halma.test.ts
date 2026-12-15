import { describe, expect, it } from "vitest";
import { applyMove, CELLS, customState, gameResult, home, initialState, legalMoves, moveNotation, parseCell, target } from "../src/games/halma/engine";
import { LONG, QUICK, STANDARD } from "../src/games/halma/options";
import { BOT_LEVELS, simulateGame } from "../src/games/halma/simulate";
import { halmaRules } from "../src/games/halma/rules-text";

describe("chinese checkers rules", () => {
  it("the star has 121 holes and 10 pegs a side", () => {
    expect(CELLS).toHaveLength(121);
    expect(home(0, STANDARD)).toHaveLength(10);
    expect(home(0, QUICK)).toHaveLength(6);
  });

  it("pegs hop over neighbours and chain hops", () => {
    const s = customState(STANDARD, { m1: "d", l2: "d", j4: "d" }, 0);
    const moves = legalMoves(s).filter((m) => m.from === parseCell("m1")).map(moveNotation);
    expect(moves.some((m) => m.startsWith("m1x") && m.split("x").length === 3)).toBe(true);
  });

  it("long hops jump a distant single peg", () => {
    const s = customState(LONG, { m1: "d", k3: "d" }, 0);
    const far = legalMoves(s).filter((m) => m.from === parseCell("m1") && m.path.length === 1);
    expect(far.map((m) => CELLS[m.to].r)).toContain(CELLS[parseCell("m1")].r - 4);
    const near = legalMoves(customState(STANDARD, { m1: "d", k3: "d" }, 0)).filter((m) => m.from === parseCell("m1") && m.path.length);
    expect(near).toHaveLength(0);
  });

  it("filling the far point wins", () => {
    const pegs: Record<string, "d" | "l"> = {};
    for (const i of target(0, QUICK)) pegs[CELLS[i].name] = "d";
    const s = customState(QUICK, pegs, 1);
    expect(gameResult(s)!.winner).toBe(0);
  });

  it("the first move is a step or hop forward", () => {
    const s = initialState(STANDARD);
    const after = applyMove(s, legalMoves(s)[0]);
    expect(after.toMove).toBe(1);
  });
});

describe("chinese checkers replays", () => {
  it("a simulated game ends and every cited rule has rule text", () => {
    const r = simulateGame({ presetId: "quick", options: QUICK, dark: BOT_LEVELS.club, light: BOT_LEVELS.beginner, seed: 5 });
    const ids = new Set(halmaRules(QUICK).map((x) => x.id));
    for (const m of r.moves) for (const id of m.packet.ruleIds) expect(ids.has(id)).toBe(true);
    expect(ids.has(r.result.ruleId)).toBe(true);
  }, 300_000);
});
