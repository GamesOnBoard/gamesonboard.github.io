import { describe, expect, it } from "vitest";
import { applyMove, customState, gameResult, initialState, legalMoves, playableWins } from "../src/games/fourrow/engine";
import { LARGE, POP, STANDARD } from "../src/games/fourrow/options";
import { BOT_LEVELS, simulateGame } from "../src/games/fourrow/simulate";
import { fourRowRules } from "../src/games/fourrow/rules-text";

describe("four in a row rules", () => {
  it("has one drop per column at the start", () => {
    expect(legalMoves(initialState(STANDARD))).toHaveLength(7);
    expect(legalMoves(initialState(LARGE))).toHaveLength(9);
  });

  it("discs fall to the lowest free space", () => {
    let s = initialState(STANDARD);
    s = applyMove(s, { col: 3, pop: false });
    s = applyMove(s, { col: 3, pop: false });
    expect(s.grid[3 * 6]).toBe(1);
    expect(s.grid[3 * 6 + 1]).toBe(2);
  });

  it("four across wins", () => {
    const s = customState(STANDARD, ["d", "d", "d", "", "l", "l", "l"], 0);
    expect(playableWins(s, 1).length).toBe(1);
    const won = applyMove(s, { col: 3, pop: false });
    expect(gameResult(won)!.winner).toBe(0);
  });

  it("a full column takes no more discs", () => {
    const s = customState(STANDARD, ["dldldl"], 0);
    expect(legalMoves(s).some((m) => m.col === 0)).toBe(false);
  });

  it("with pulling, a player may pull their own bottom disc and the column drops", () => {
    const s = customState(POP, ["dl", "l"], 0);
    const pulls = legalMoves(s).filter((m) => m.pop);
    expect(pulls.map((m) => m.col)).toEqual([0]);
    const after = applyMove(s, { col: 0, pop: true });
    expect(after.grid[0]).toBe(2);
    expect(after.grid[1]).toBe(0);
  });
});

describe("four in a row replays", () => {
  it("a simulated game ends and every cited rule has rule text", () => {
    const r = simulateGame({ presetId: "standard", options: STANDARD, dark: BOT_LEVELS.beginner, light: BOT_LEVELS.beginner, seed: 5 });
    expect(r.moves.length).toBeGreaterThanOrEqual(7);
    const ids = new Set(fourRowRules(STANDARD).map((x) => x.id));
    for (const m of r.moves) for (const id of m.packet.ruleIds) expect(ids.has(id)).toBe(true);
    expect(ids.has(r.result.ruleId)).toBe(true);
  });
});
