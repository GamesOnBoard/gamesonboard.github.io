import { describe, expect, it } from "vitest";
import { applyMove, customState, gameResult, initialState, legalMoves, parsePit, sow } from "../src/games/mancala/engine";
import { KALAH, OWARE, QUICK } from "../src/games/mancala/options";
import { BOT_LEVELS, simulateGame } from "../src/games/mancala/simulate";
import { mancalaRules } from "../src/games/mancala/rules-text";

describe("kalah", () => {
  it("starts with six playable pits", () => {
    expect(legalMoves(initialState(KALAH))).toHaveLength(6);
  });

  it("ending in your own store gives another turn", () => {
    const s = initialState(KALAH);
    const after = applyMove(s, { pit: parsePit("D3") }); // 4 seeds: D4 D5 D6 store
    expect(after.pits[6]).toBe(1);
    expect(after.toMove).toBe(0);
    expect(applyMove(s, { pit: parsePit("D3") }).toMove).toBe(0);
    expect(applyMove({ ...s, options: { ...KALAH, extraTurn: false } }, { pit: parsePit("D3") }).toMove).toBe(1);
  });

  it("ending in your own empty pit captures the pit opposite", () => {
    const pits = [1, 0, 4, 4, 4, 4, 0, 4, 4, 4, 4, 5, 4, 0];
    const s = customState(KALAH, pits, 0);
    const info = sow(s, 0); // one seed into D2, which was empty; opposite is L5 (index 11) with 5
    expect(info.captured).toBe(6);
    expect(info.pits[6]).toBe(6);
    expect(info.pits[11]).toBe(0);
  });

  it("sowing skips the opponent's store", () => {
    const pits = [0, 0, 0, 0, 0, 10, 0, 4, 4, 4, 4, 4, 4, 0];
    const info = sow(customState(KALAH, pits, 0), 5);
    expect(info.pits[13]).toBe(0);
    expect(info.pits[0]).toBe(1);
  });

  it("the game ends when one side is empty and the rest go to their owner", () => {
    const s = customState(KALAH, [0, 0, 0, 0, 0, 0, 20, 1, 1, 1, 1, 0, 0, 24], 1);
    expect(gameResult(s)!.winner).toBe(1);
  });
});

describe("oware", () => {
  it("captures 2s and 3s on the far side, chaining backwards", () => {
    const pits = [0, 0, 0, 0, 0, 2, 0, 1, 2, 4, 4, 4, 4, 0];
    const info = sow(customState(OWARE, pits, 0), 5); // into L1 (->2) and L2 (->3)
    expect(info.captured).toBe(5);
    expect(info.capturedFrom.sort()).toEqual([7, 8]);
  });

  it("a capture that would take every seed captures nothing", () => {
    const pits = [0, 0, 0, 0, 0, 2, 0, 1, 2, 0, 0, 0, 0, 0];
    const info = sow(customState(OWARE, pits, 0), 5);
    expect(info.grandSlam).toBe(true);
    expect(info.captured).toBe(0);
  });

  it("you must feed an opponent who has no seeds", () => {
    const pits = [3, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(legalMoves(customState(OWARE, pits, 0)).map((m) => m.pit)).toEqual([5]);
  });
});

describe("mancala replays", () => {
  it("a simulated game ends and every cited rule has rule text", () => {
    for (const o of [QUICK, OWARE]) {
      const r = simulateGame({ presetId: "x", options: o, dark: BOT_LEVELS.beginner, light: BOT_LEVELS.beginner, seed: 5 });
      const ids = new Set(mancalaRules(o).map((x) => x.id));
      for (const m of r.moves) for (const id of m.packet.ruleIds) expect(ids.has(id)).toBe(true);
      expect(ids.has(r.result.ruleId)).toBe(true);
    }
  });
});
