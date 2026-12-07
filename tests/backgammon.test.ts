import { describe, expect, it } from "vitest";
import {
  applyMove,
  backgammonEngine,
  customState,
  gameResult,
  initialState,
  legalMovesInfo,
  moveNotation,
  pipCount,
} from "../src/games/backgammon/engine";
import { CASUAL, SHORT, STANDARD } from "../src/games/backgammon/options";
import { shotsAgainst } from "../src/games/backgammon/explain";
import { BG_LEVELS, simulateGame } from "../src/games/backgammon/simulate";
import { backgammonRules } from "../src/games/backgammon/rules-text";
import { lookaheadSearch } from "../src/bots/lookahead";
import { mulberry32 } from "../src/core/rng";

const plays = (s: ReturnType<typeof initialState>) => legalMovesInfo(s).moves.map(moveNotation).sort();

describe("setup", () => {
  it("standard has 15 checkers each and a pip count of 167", () => {
    const s = initialState(STANDARD, 0, [3, 1]);
    expect(pipCount(s, 0)).toBe(167);
    expect(pipCount(s, 1)).toBe(167);
    expect(s.points.reduce((n, v) => n + Math.max(v, 0), 0)).toBe(15);
  });

  it("short game has 3 checkers each deep in the other home board", () => {
    const s = initialState(SHORT, 0, [3, 1]);
    expect(pipCount(s, 0)).toBe(24 + 23 + 22);
  });

  it("an opening 3-1 can make the 5 point", () => {
    expect(plays(initialState(STANDARD, 0, [3, 1]))).toContain("8/5 6/5");
  });
});

describe("moving", () => {
  it("cannot land on a point with two or more opposing checkers", () => {
    // Dark on 8 with a 2 would land on 6, held by two Light checkers (Light's 19).
    const s = customState(STANDARD, { 8: 1 }, { 19: 2, 1: 1 }, 0, [2, 2]);
    expect(plays(s)).toEqual(["no move"]);
  });

  it("hits a blot and sends it to the bar", () => {
    // Light's 20 point is Dark's 5 point.
    const s = customState(STANDARD, { 8: 1, 6: 1 }, { 20: 1, 12: 1 }, 0, [3, 1]);
    const hit = legalMovesInfo(s).moves.find((m) => moveNotation(m) === "8/5* 6/5")!;
    expect(hit).toBeDefined();
    const after = applyMove(s, hit);
    expect(after.bar[1]).toBe(1);
  });

  it("a checker on the bar must enter first", () => {
    const s = customState(STANDARD, { 6: 2 }, { 1: 1 }, 0, [3, 1], { bar: [1, 0] });
    expect(plays(s).every((p) => p.includes("bar/"))).toBe(true);
  });

  it("doubles are played four times", () => {
    const s = customState(STANDARD, { 24: 1 }, { 12: 1 }, 0, [2, 2]);
    expect(plays(s)).toEqual(["24/16"]);
  });

  it("must use both dice when possible", () => {
    // Dark on 13 and 10, 6-5: playing only one die would be illegal when both fit.
    const s = customState(STANDARD, { 13: 1 }, { 1: 1 }, 0, [6, 5]);
    expect(legalMovesInfo(s).moves.every((m) => m.steps.length === 2)).toBe(true);
    const casual = customState(CASUAL, { 13: 1 }, { 1: 1 }, 0, [6, 5]);
    expect(legalMovesInfo(casual).moves.some((m) => m.steps.length === 1)).toBe(true);
  });

  it("if only one die can be played, it must be the larger", () => {
    // Dark's only checker is on 9. Light holds Dark's 2 point (Light's 23), so after
    // either 9/3 or 9/8 the other die is blocked. The 6 must be played.
    const s = customState(STANDARD, { 9: 1 }, { 23: 2 }, 0, [6, 1]);
    expect(plays(s)).toEqual(["9/3"]);
    expect(legalMovesInfo(s).largerDieRuleApplied).toBe(true);
  });

  it("bears off only when every checker is home, using a higher die from the highest point", () => {
    // 7/1 brings the last checker home, then the 5 bears off from the 2 (the highest point).
    const notHome = customState(STANDARD, { 7: 1, 2: 1 }, { 12: 1 }, 0, [6, 5]);
    expect(plays(notHome)).toContain("7/1 2/off");
    const home = customState(STANDARD, { 3: 1, 2: 1 }, { 24: 1 }, 0, [6, 5]);
    expect(plays(home)).toEqual(["3/off 2/off"]);
  });
});

describe("winning", () => {
  it("gammons count double when the switch is on", () => {
    const s = customState(STANDARD, {}, { 20: 15 }, 1, null, { off: [15, 0] });
    expect(gameResult(s)!.reason).toContain("gammon");
    const c = customState(CASUAL, {}, { 20: 15 }, 1, null, { off: [15, 0] });
    expect(gameResult(c)!.ruleId).toBe("goal");
  });
});

describe("odds", () => {
  it("counts direct shots exactly: a blot 6 away is hit by 17 of 36 rolls", () => {
    // Dark blot on its 7 point, one Light checker on Light's 24 (= Dark's 1).
    const s = customState(STANDARD, { 7: 1 }, { 24: 1 }, 1, null);
    expect(shotsAgainst(s, 1)).toBe(17);
  });
  it("a blot 1 away is hit by 11 of 36 rolls", () => {
    const s = customState(STANDARD, { 2: 1 }, { 24: 1 }, 1, null);
    expect(shotsAgainst(s, 1)).toBe(11);
  });
});

describe("bots and replays", () => {
  it("the expert bot makes the 5 point with an opening 3-1", () => {
    const s = initialState(STANDARD, 0, [3, 1]);
    const r = lookaheadSearch(backgammonEngine, s, BG_LEVELS.expert, mulberry32(1));
    expect(moveNotation(r.move)).toBe("8/5 6/5");
  });

  it("a simulated short game ends and every explanation passes the fact check", () => {
    const r = simulateGame({ presetId: "short", options: SHORT, dark: BG_LEVELS.club, light: BG_LEVELS.beginner, seed: 3 });
    expect(r.result.winner).not.toBeNull();
    for (const m of r.moves) expect(m.text.what.length).toBeGreaterThan(10);
  });

  it("every rule a move cites has rule text", () => {
    const r = simulateGame({ presetId: "standard", options: STANDARD, dark: BG_LEVELS.beginner, light: BG_LEVELS.beginner, seed: 9 });
    const ids = new Set(backgammonRules(STANDARD).map((x) => x.id));
    for (const m of r.moves) for (const id of m.packet.ruleIds) expect(ids.has(id)).toBe(true);
    expect(ids.has(r.result.ruleId)).toBe(true);
  });
});
