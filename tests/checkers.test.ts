import { describe, expect, it } from "vitest";
import {
  applyMove,
  checkersEngine,
  customState,
  gameResult,
  initialState,
  legalMovesInfo,
  moveNotation,
  parseSquare,
  squareName,
} from "../src/games/checkers/engine";
import { CASUAL, ENGLISH, INTERNATIONAL } from "../src/games/checkers/options";
import { BOT_LEVELS, mctsSearch } from "../src/bots/mcts";
import { mulberry32 } from "../src/core/rng";
import { BOT_LEVELS as AB_LEVELS, simulateGame } from "../src/games/checkers/simulate";
import { checkersRules } from "../src/games/checkers/rules-text";

const notations = (s: ReturnType<typeof initialState>) =>
  legalMovesInfo(s).moves.map((m) => moveNotation(m, s.options.boardSize)).sort();

describe("setup", () => {
  it("English starts with 12 men each and 7 opening moves for Dark", () => {
    const s = initialState(ENGLISH);
    expect(s.board.filter((c) => c === 1)).toHaveLength(12);
    expect(s.board.filter((c) => c === -1)).toHaveLength(12);
    expect(s.toMove).toBe(0);
    expect(notations(s)).toHaveLength(7);
  });

  it("International starts with 20 men each, Light first, 9 opening moves", () => {
    const s = initialState(INTERNATIONAL);
    expect(s.board.filter((c) => c === 1)).toHaveLength(20);
    expect(s.board.filter((c) => c === -1)).toHaveLength(20);
    expect(s.toMove).toBe(1);
    expect(notations(s)).toHaveLength(9);
  });

  it("square names round-trip and a1 is a playing square", () => {
    for (const n of [8, 10]) {
      const a1 = parseSquare("a1", n);
      expect(squareName(a1, n)).toBe("a1");
      expect((Math.floor(a1 / n) + (a1 % n)) % 2).toBe(1);
    }
  });
});

describe("English rules", () => {
  it("captures are mandatory", () => {
    const s = customState(ENGLISH, { c3: "d", d4: "l", g3: "d" }, 0);
    expect(notations(s)).toEqual(["c3xe5"]);
    expect(legalMovesInfo(s).forcedCapture).toBe(true);
  });

  it("men do not capture backward", () => {
    const s = customState(ENGLISH, { d4: "d", c3: "l", h8: "l" }, 0);
    expect(notations(s).some((m) => m.includes("x"))).toBe(false);
  });

  it("multiple jumps continue in one turn and the player may pick a shorter one", () => {
    const s = customState(ENGLISH, { a1: "d", b2: "l", d4: "l", f2: "d", g3: "l" }, 0);
    // a1xc3xe5 is the only capture for a1; f2xh4 is a single jump
    expect(notations(s)).toEqual(["a1xc3xe5", "f2xh4"]);
  });

  it("a man reaching the far row by a jump is crowned and stops", () => {
    const s = customState(ENGLISH, { c6: "d", d7: "l", f7: "l" }, 0);
    const moves = legalMovesInfo(s).moves;
    expect(moves.map((m) => moveNotation(m, 8))).toEqual(["c6xe8"]);
    expect(moves[0].promotes).toBe(true);
    const after = applyMove(s, moves[0]);
    expect(after.board[parseSquare("e8", 8)]).toBe(2);
  });

  it("kings move one square in all directions", () => {
    const s = customState(ENGLISH, { d4: "D", h8: "l" }, 0);
    expect(notations(s)).toEqual(["d4-c3", "d4-c5", "d4-e3", "d4-e5"]);
  });

  it("a blocked player loses", () => {
    const s = customState(ENGLISH, { a1: "d", b2: "l", c3: "l" }, 0);
    expect(gameResult(s)).toMatchObject({ winner: 1, ruleId: "win.no-moves" });
  });

  it("a player with no pieces loses", () => {
    const s = customState(ENGLISH, { a1: "d" }, 1);
    expect(gameResult(s)?.reason).toBe("Light has no pieces left");
  });

  it("quiet king moves end in a draw", () => {
    let s = customState(ENGLISH, { a1: "D", h8: "L", h2: "l" }, 0);
    s = { ...s, quietPlies: ENGLISH.drawAfterQuietPlies - 1 };
    s = applyMove(s, legalMovesInfo(s).moves.find((m) => moveNotation(m, 8) === "a1-b2")!);
    expect(gameResult(s)).toMatchObject({ winner: null, ruleId: "draw.quiet-moves" });
  });

  it("a man move resets the quiet-move count", () => {
    let s = customState(ENGLISH, { a1: "d", h8: "L" }, 0);
    s = { ...s, quietPlies: ENGLISH.drawAfterQuietPlies - 1 };
    s = applyMove(s, legalMovesInfo(s).moves[0]);
    expect(s.quietPlies).toBe(0);
    expect(gameResult(s)).toBeNull();
  });
});

describe("Casual rules", () => {
  it("captures are optional", () => {
    const s = customState(CASUAL, { c3: "d", d4: "l" }, 0);
    expect(notations(s)).toEqual(["c3-b4", "c3xe5"]);
  });
});

describe("International rules", () => {
  it("men capture backward", () => {
    const s = customState(INTERNATIONAL, { d4: "d", c3: "l", j10: "l" }, 0);
    expect(notations(s)).toEqual(["d4xb2"]);
  });

  it("flying kings move and capture at a distance", () => {
    const s = customState(INTERNATIONAL, { a1: "D", e5: "l", j10: "l" }, 0);
    // a1 slides to b2..d4 or jumps e5 and lands f6..i9; captures are mandatory
    expect(notations(s)).toEqual(["a1xf6", "a1xg7", "a1xh8", "a1xi9"]);
  });

  it("must take the longest capture", () => {
    const s = customState(INTERNATIONAL, { a1: "d", b2: "l", d4: "l", g1: "d", h2: "l", j10: "l" }, 0);
    expect(notations(s)).toEqual(["a1xc3xe5"]);
    expect(legalMovesInfo(s).longestApplied).toBe(true);
  });

  it("a man passing the far row mid-capture stays a man", () => {
    // Dark man on c8 jumps d9 to e10 (far row), then must continue backward over f9 to g8.
    const s = customState(INTERNATIONAL, { c8: "d", d9: "l", f9: "l", a1: "l" }, 0);
    const moves = legalMovesInfo(s).moves;
    expect(moves.map((m) => moveNotation(m, 10))).toEqual(["c8xe10xg8"]);
    expect(moves[0].promotes).toBe(false);
  });

  it("a piece cannot be jumped twice", () => {
    const s = customState(INTERNATIONAL, { a1: "D", c3: "l", j10: "l" }, 0);
    for (const m of legalMovesInfo(s).moves) expect(new Set(m.captures).size).toBe(m.captures.length);
  });
});

describe("bot", () => {
  it("takes a free king-making capture over a quiet move", () => {
    const s = customState(CASUAL, { c6: "d", d7: "l", a1: "d", h8: "l", f8: "l" }, 0);
    const r = mctsSearch(checkersEngine, s, BOT_LEVELS.club, mulberry32(7));
    expect(moveNotation(r.move, 8)).toBe("c6xe8");
  });

  it("reports candidates with win rates", () => {
    const s = initialState(ENGLISH);
    const r = mctsSearch(checkersEngine, s, BOT_LEVELS.beginner, mulberry32(1));
    expect(r.candidates.length).toBe(7);
    for (const c of r.candidates) expect(c.winRate).toBeGreaterThanOrEqual(0);
  });
});

describe("simulation and explanations", () => {
  it("plays a full game where every move is legal and explained", () => {
    const replay = simulateGame({
      presetId: "english",
      options: ENGLISH,
      dark: AB_LEVELS.beginner,
      light: AB_LEVELS.beginner,
      seed: 42,
    });
    expect(replay.result).toBeTruthy();
    let s = initialState(ENGLISH);
    const ruleIds = new Set(checkersRules(ENGLISH).map((r) => r.id));
    for (const m of replay.moves) {
      const legal = legalMovesInfo(s).moves.map((x) => checkersEngine.moveKey(x));
      expect(legal).toContain(checkersEngine.moveKey(m));
      expect(m.text.what.length).toBeGreaterThan(10);
      for (const id of m.packet.ruleIds) expect(ruleIds.has(id)).toBe(true);
      s = applyMove(s, m);
    }
    expect(gameResult(s)).toEqual(replay.result);
  });
});

describe("fact-check guardrail", () => {
  it("rejects squares and numbers that are not in the facts", async () => {
    const { checkTextAgainstPacket } = await import("../src/games/checkers/explain");
    const replay = simulateGame({
      presetId: "english",
      options: ENGLISH,
      dark: AB_LEVELS.beginner,
      light: AB_LEVELS.beginner,
      seed: 7,
    });
    const p = replay.moves[0].packet;
    expect(checkTextAgainstPacket(replay.moves[0].text.what, p)).toEqual([]);
    const { strategyTags } = await import("../src/games/checkers/explain");
    for (const m of replay.moves) {
      const tags = strategyTags(m.packet);
      expect(tags.length).toBeGreaterThan(0);
      for (const t of tags) expect(checkTextAgainstPacket(t.detail, m.packet)).toEqual([]);
    }
    expect(checkTextAgainstPacket(`Dark moves to h8 with a 99% chance to win.`, p).length).toBeGreaterThan(0);
  });
});
