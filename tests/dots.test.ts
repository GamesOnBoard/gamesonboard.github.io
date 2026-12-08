import { describe, expect, it } from "vitest";
import { applyMove, customState, gameResult, initialState, legalMoves, parseLine, safeLines } from "../src/games/dots/engine";
import { BORDER, LARGE, SMALL } from "../src/games/dots/options";
import { BOT_LEVELS, simulateGame } from "../src/games/dots/simulate";
import { dotsRules } from "../src/games/dots/rules-text";

describe("dots and boxes rules", () => {
  it("has 24 lines on 3x3 boxes and 60 on 5x5", () => {
    expect(legalMoves(initialState(SMALL))).toHaveLength(24);
    expect(legalMoves(initialState(LARGE))).toHaveLength(60);
  });

  it("the border switch starts with the edge drawn", () => {
    expect(legalMoves(initialState(BORDER))).toHaveLength(40);
  });

  it("closing a box claims it and the same player draws again", () => {
    const s = customState(SMALL, ["a1-b1", "a1-a2", "b1-b2"], 0);
    const after = applyMove(s, { line: parseLine(3, "a2-b2") });
    expect(after.score[0]).toBe(1);
    expect(after.toMove).toBe(0);
  });

  it("a line that closes nothing passes the turn", () => {
    const after = applyMove(initialState(SMALL), { line: parseLine(3, "a1-b1") });
    expect(after.toMove).toBe(1);
  });

  it("safe lines give no box a third side", () => {
    const s = customState(SMALL, ["a1-b1", "a1-a2"], 0);
    expect(safeLines(s)).not.toContain(parseLine(3, "b1-b2"));
  });

  it("the game ends when every line is drawn", () => {
    let s = initialState(SMALL);
    for (const m of legalMoves(s)) s = applyMove(s, m);
    expect(gameResult(s)).not.toBeNull();
    expect(s.score[0] + s.score[1]).toBe(9);
  });
});

describe("dots replays", () => {
  it("a simulated game ends and every cited rule has rule text", () => {
    const r = simulateGame({ presetId: "small", options: SMALL, dark: BOT_LEVELS.beginner, light: BOT_LEVELS.beginner, seed: 5 });
    expect(r.moves).toHaveLength(24);
    const ids = new Set(dotsRules(SMALL).map((x) => x.id));
    for (const m of r.moves) for (const id of m.packet.ruleIds) expect(ids.has(id)).toBe(true);
    expect(ids.has(r.result.ruleId)).toBe(true);
  });
});
