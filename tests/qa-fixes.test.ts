import { describe, expect, it } from "vitest";
import { parseDeepLink, plural } from "../site/src/viewer/links";
import * as gomoku from "../src/games/gomoku/engine";
import { STANDARD as GOMOKU_EXACT } from "../src/games/gomoku/options";
import * as checkers from "../src/games/checkers/engine";
import { ENGLISH } from "../src/games/checkers/options";
import { checkersRules } from "../src/games/checkers/rules-text";
import * as bg from "../src/games/backgammon/engine";
import { SHORT, STANDARD as BG_STANDARD } from "../src/games/backgammon/options";
import { backgammonRules } from "../src/games/backgammon/rules-text";
import { BG_LEVELS, simulateGame as simulateBackgammon } from "../src/games/backgammon/simulate";
import * as ludo from "../src/games/ludo/engine";
import { CLASSIC } from "../src/games/ludo/options";
import { ludoRules } from "../src/games/ludo/rules-text";
import * as morris from "../src/games/morris/engine";
import { NINE } from "../src/games/morris/options";
import { morrisRules } from "../src/games/morris/rules-text";
import * as go from "../src/games/go/engine";
import { NINE as GO_NINE } from "../src/games/go/options";
import { goRules } from "../src/games/go/rules-text";

describe("QA pass fixes", () => {
  it("Gomoku: the bots' estimate stays a number when an exact-five board has a line of six", () => {
    expect(GOMOKU_EXACT.exactFive).toBe(true);
    // Six Dark stones in a row: no win under the exact-five rule, so play goes on.
    const s = gomoku.customState(GOMOKU_EXACT, { c8: "d", d8: "d", e8: "d", f8: "d", g8: "d", h8: "d", c9: "l", d9: "l", e9: "l", f9: "l", a1: "l" }, 1);
    expect(gomoku.gameResult(s)).toBeNull();
    for (const p of [0, 1] as const) {
      const v = gomoku.heuristic(s, p);
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("Backgammon: move text starts every sentence with a capital", () => {
    for (const [options, seed] of [[SHORT, 3], [SHORT, 4], [BG_STANDARD, 9]] as const) {
      const r = simulateBackgammon({ presetId: "x", options, dark: BG_LEVELS.beginner, light: BG_LEVELS.beginner, seed });
      for (const m of r.moves) for (const t of [m.text.what, m.text.why, m.text.smart ?? ""]) expect(t).not.toMatch(/\. [a-z]/);
    }
  });

  it("length-limit endings name our length-limit rule, which the rulebook explains", () => {
    const cases: Array<[string, { ruleId: string } | null, Set<string>]> = [
      ["checkers", checkers.gameResult({ ...checkers.initialState(ENGLISH), ply: checkers.MAX_PLIES }), new Set(checkersRules(ENGLISH).map((r) => r.id))],
      ["backgammon", bg.gameResult({ ...bg.initialState(BG_STANDARD), ply: bg.MAX_PLIES }), new Set(backgammonRules(BG_STANDARD).map((r) => r.id))],
      ["ludo", ludo.gameResult({ ...ludo.initialState(CLASSIC), ply: ludo.MAX_PLIES }), new Set(ludoRules(CLASSIC).map((r) => r.id))],
      ["go", go.gameResult({ ...go.initialState(GO_NINE), ply: go.maxPlies(9) }), new Set(goRules(GO_NINE).map((r) => r.id))],
    ];
    // Morris: mid-game position (pieces on the board, moves left) at the cap.
    const m = morris.customState(NINE, { a7: "d", d7: "d", g1: "d", b6: "d", a1: "l", d1: "l", g7: "l", f6: "l" }, 0);
    cases.push(["morris", morris.gameResult({ ...m, ply: morris.MAX_PLIES }), new Set(morrisRules(NINE).map((r) => r.id))]);
    for (const [game, result, ids] of cases) {
      expect(result, game).not.toBeNull();
      expect(result!.ruleId, game).toBe("limit");
      expect(ids.has("limit"), game).toBe(true);
    }
    // A real ending still names its own rule.
    expect(go.gameResult({ ...go.initialState(GO_NINE), passes: 2 })!.ruleId).toBe("score");
  });

  it("deep links ignore broken numbers instead of breaking the page", () => {
    const ids = ["english", "international"];
    expect(parseDeepLink("#preset=international&game=2&move=20", ids, "english")).toEqual({ presetId: "international", game: 1, move: 20, tries: [] });
    expect(parseDeepLink("#preset=nope&game=abc&move=abc", ids, "english")).toEqual({ presetId: "english", game: 0, move: null, tries: [] });
    expect(parseDeepLink("", ids, "english")).toEqual({ presetId: "english", game: 0, move: null, tries: [] });
    expect(parseDeepLink("#game=0&move=-3", ids, "english")).toEqual({ presetId: "english", game: 0, move: null, tries: [] });
  });

  it("counts read naturally", () => {
    expect(plural(1, "key moment")).toBe("1 key moment");
    expect(plural(0, "key moment")).toBe("0 key moments");
    expect(plural(3, "move")).toBe("3 moves");
  });
});
