import { describe, expect, it } from "vitest";
import { applyMove, customState, gameResult, initialState, legalMoves, parsePoint, searchMoves, winningPoints } from "../src/games/gomoku/engine";
import { BIG, FREESTYLE, STANDARD } from "../src/games/gomoku/options";
import { BOT_LEVELS, simulateGame } from "../src/games/gomoku/simulate";
import { gomokuRules } from "../src/games/gomoku/rules-text";

const P = (name: string) => parsePoint(15, name);

describe("gomoku rules", () => {
  it("every point is open at the start", () => {
    expect(legalMoves(initialState(FREESTYLE))).toHaveLength(225);
    expect(legalMoves(initialState(BIG))).toHaveLength(361);
  });

  it("five in a row wins", () => {
    const s = customState(FREESTYLE, { d4: "d", e4: "d", f4: "d", g4: "d", a1: "l", a2: "l", a3: "l", a5: "l" }, 0);
    const after = applyMove(s, { pt: P("h4") });
    expect(gameResult(after)!.winner).toBe(0);
  });

  it("with exactly five, an overline does not win", () => {
    const stones = { c4: "d", d4: "d", e4: "d", f4: "d", h4: "d", a1: "l", a2: "l", a3: "l", a5: "l" } as const;
    expect(gameResult(applyMove(customState(FREESTYLE, stones, 0), { pt: P("g4") }))!.winner).toBe(0);
    expect(gameResult(applyMove(customState(STANDARD, stones, 0), { pt: P("g4") }))).toBeNull();
  });

  it("the search must block a four", () => {
    const s = customState(FREESTYLE, { d4: "d", e4: "d", f4: "d", g4: "d", h5: "l", h6: "l" }, 1);
    expect(winningPoints(s, 1).length).toBeGreaterThan(0);
    expect(searchMoves(s).map((m) => m.pt).sort()).toEqual([P("c4"), P("h4")].sort());
  });
});

describe("gomoku replays", () => {
  it("a simulated game ends and every cited rule has rule text", () => {
    const r = simulateGame({ presetId: "freestyle", options: FREESTYLE, dark: BOT_LEVELS.beginner, light: BOT_LEVELS.beginner, seed: 5 });
    expect(r.result.ruleId).toBe("win");
    const ids = new Set(gomokuRules(FREESTYLE).map((x) => x.id));
    for (const m of r.moves) for (const id of m.packet.ruleIds) expect(ids.has(id)).toBe(true);
  });
});
