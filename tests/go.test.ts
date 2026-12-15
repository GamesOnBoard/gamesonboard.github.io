import { describe, expect, it } from "vitest";
import { applyMove, customState, gameResult, initialState, legalMoves, parsePoint, play, scores } from "../src/games/go/engine";
import { NINE, SEVEN, TERRITORY } from "../src/games/go/options";
import { BOT_LEVELS, simulateGame } from "../src/games/go/simulate";
import { goRules } from "../src/games/go/rules-text";

const P = (name: string) => parsePoint(9, name);

describe("go rules", () => {
  it("every point plus a pass is legal at the start", () => {
    expect(legalMoves(initialState(NINE))).toHaveLength(82);
    expect(legalMoves(initialState(SEVEN))).toHaveLength(50);
  });

  it("taking the last liberty captures the group", () => {
    const s = customState(NINE, { a2: "d", b1: "d", a1: "l" }, 0);
    const info = play(s, P("b2"));
    expect(info).not.toBeNull();
    const s2 = customState(NINE, { a2: "d", a1: "l" }, 0);
    const after = applyMove(s2, { pt: P("b1") });
    expect(after.board[P("a1")]).toBe(0);
    expect(after.prisoners[0]).toBe(1);
  });

  it("suicide is not allowed", () => {
    const s = customState(NINE, { a2: "d", b1: "d" }, 1);
    expect(play(s, P("a1"))).toBeNull();
  });

  it("an immediate ko recapture is not allowed", () => {
    // Dark plays d5 and captures c5; Light may not retake at c5 at once.
    const s = customState(NINE, { b5: "d", c6: "d", c4: "d", c5: "l", d6: "l", e5: "l", d4: "l" }, 0);
    const after = applyMove(s, { pt: P("d5") });
    expect(after.board[P("c5")]).toBe(0);
    expect(after.ko).toBe(P("c5"));
    expect(play(after, P("c5"))).toBeNull();
  });

  it("two passes end the game and area scoring adds komi", () => {
    let s = customState(NINE, { e5: "d" }, 0);
    s = applyMove(s, { pt: -1 });
    s = applyMove(s, { pt: -1 });
    expect(gameResult(s)!.winner).toBe(0);
    expect(scores(s)).toEqual([81, 7.5]);
    expect(scores({ ...s, options: TERRITORY })).toEqual([80, 6.5]);
  });
});

describe("go replays", () => {
  it("a simulated game ends and every cited rule has rule text", () => {
    const r = simulateGame({ presetId: "seven", options: SEVEN, dark: BOT_LEVELS.beginner, light: BOT_LEVELS.beginner, seed: 5 });
    const ids = new Set(goRules(SEVEN).map((x) => x.id));
    for (const m of r.moves) for (const id of m.packet.ruleIds) expect(ids.has(id)).toBe(true);
    expect(ids.has(r.result.ruleId)).toBe(true);
  });
});
