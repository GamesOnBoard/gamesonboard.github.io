import { describe, expect, it } from "vitest";
import { applyMove, count, customState, gameResult, initialState, legalMoves, moveNotation, parseSquare } from "../src/games/reversi/engine";
import { ORIGINAL, SMALL, STANDARD } from "../src/games/reversi/options";
import { BOT_LEVELS, simulateGame } from "../src/games/reversi/simulate";
import { reversiRules } from "../src/games/reversi/rules-text";

const plays = (s: ReturnType<typeof initialState>) => legalMoves(s).map((m) => moveNotation(s, m)).sort();

describe("reversi rules", () => {
  it("starts with four crossed discs and four legal moves", () => {
    const s = initialState(STANDARD);
    expect(count(s, 0)).toBe(2);
    expect(count(s, 1)).toBe(2);
    expect(plays(s)).toEqual(["c5", "d6", "e3", "f4"]);
  });

  it("placing flips every trapped disc", () => {
    const s = initialState(STANDARD);
    const after = applyMove(s, { sq: parseSquare(8, "f4") });
    expect(count(after, 0)).toBe(4);
    expect(count(after, 1)).toBe(1);
  });

  it("flips along several lines at once", () => {
    // Black on a1 traps b1 (against c1) and b2 (against c3) in one move.
    const s = customState(STANDARD, { b1: "l", c1: "d", b2: "l", c3: "d", h8: "l" }, 0);
    const after = applyMove(s, { sq: parseSquare(8, "a1") });
    expect(count(after, 1)).toBe(1);
  });

  it("a player with no flip must pass", () => {
    const s = customState(STANDARD, { a1: "d", b1: "l" }, 1);
    expect(plays(s)).toEqual(["pass"]);
    expect(gameResult(s)).toBeNull();
  });

  it("the game ends when nobody can move, most discs wins", () => {
    const s = customState(STANDARD, { a1: "d", b1: "d", h8: "l" }, 1);
    expect(gameResult(s)!.winner).toBe(0);
  });

  it("small board and empty-centre switches change the setup", () => {
    expect(initialState(SMALL).board).toHaveLength(36);
    const e = initialState(ORIGINAL);
    expect(count(e, 0) + count(e, 1)).toBe(0);
    expect(plays(e)).toEqual(["d4", "d5", "e4", "e5"]);
  });
});

describe("reversi replays", () => {
  it("a simulated game ends and every cited rule has rule text", () => {
    const r = simulateGame({ presetId: "small", options: SMALL, dark: BOT_LEVELS.beginner, light: BOT_LEVELS.beginner, seed: 5 });
    expect(r.moves.length).toBeGreaterThan(20);
    const ids = new Set(reversiRules(SMALL).map((x) => x.id));
    for (const m of r.moves) for (const id of m.packet.ruleIds) expect(ids.has(id)).toBe(true);
    expect(ids.has(r.result.ruleId)).toBe(true);
  });
});
