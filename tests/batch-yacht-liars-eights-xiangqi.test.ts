import { describe, expect, it } from "vitest";
import * as xq from "../src/games/xiangqi/engine";
import * as yacht from "../src/games/yacht/engine";
import * as liars from "../src/games/liars/engine";
import * as eights from "../src/games/eights/engine";
import { bidOdds } from "../src/games/liars/bot";
import { simulateGame as simXq, XIANGQI_LEVELS } from "../src/games/xiangqi/simulate";
import { simulateGame as simYacht } from "../src/games/yacht/simulate";
import { simulateGame as simLiars } from "../src/games/liars/simulate";
import { simulateGame as simEights } from "../src/games/eights/simulate";
import { YACHT_LEVELS } from "../src/games/yacht/bot";
import { LIARS_LEVELS } from "../src/games/liars/bot";
import { EIGHTS_LEVELS } from "../src/games/eights/bot";
import { PRESETS as XQ_PRESETS } from "../src/games/xiangqi/options";
import { PRESETS as YACHT_PRESETS } from "../src/games/yacht/options";
import { PRESETS as LIARS_PRESETS } from "../src/games/liars/options";
import { PRESETS as EIGHTS_PRESETS } from "../src/games/eights/options";
import { mulberry32 } from "../src/core/rng";

describe("Xiangqi", () => {
  const o = { noCannons: false, stalemateDraw: false };
  const perft = (s: xq.XiangqiState, d: number): number => (d === 0 ? 1 : xq.movesOf(s).reduce((n, m) => n + perft(xq.applyMove(s, m), d - 1), 0));
  it("matches the published move counts from the start", () => {
    const s = xq.initialState(o);
    expect(perft(s, 1)).toBe(44);
    expect(perft(s, 2)).toBe(1920);
    expect(perft(s, 3)).toBe(79666);
  });
  it("names points file letter plus rank from Red's side", () => {
    expect(xq.cellName(81)).toBe("a1");
    expect(xq.cellName(4)).toBe("e10");
    expect(xq.parseCell("e10")).toBe(4);
  });
  it("blocks a horse whose leg is taken and an elephant whose eye is taken", () => {
    const s = xq.initialState(o);
    // Red horse on b1 (cell 82): its forward leg b2 is empty, so it can go to a3 and c3.
    expect(xq.pseudoTargets(s.board, 82).map(xq.cellName).sort()).toEqual(["a3", "c3"]);
    const blocked = xq.customState(o, ["....g....", ".........", ".........", ".........", ".........", ".........", ".........", ".........", ".S.......", ".H..G...."], 0);
    expect(xq.pseudoTargets(blocked.board, 82).map(xq.cellName).sort()).toEqual(["d2"]);
  });
  it("lets a cannon capture only over exactly one screen", () => {
    const s = xq.customState(o, ["....g....", ".........", ".........", ".........", "....s....", ".........", ".........", "....p....".replace("p", "S"), ".........", "...G..C.."], 0);
    // Cannon on g1 has no screen on its file: it cannot capture anything.
    expect(xq.pseudoTargets(s.board, 87).every((t) => s.board[t] === 0)).toBe(true);
    const t = xq.customState(o, ["....g....", ".........", ".........", ".........", "....s....", ".........", "....S....", ".........", ".........", "...GC...."], 0);
    // Cannon on e1 jumps its own soldier on e4 and captures the black soldier on e6.
    expect(xq.pseudoTargets(t.board, 85).map(xq.cellName)).toContain("e6");
  });
  it("forbids the generals facing each other on an open file", () => {
    const s = xq.customState(o, ["...g.....", ".........", ".........", ".........", ".........", ".........", ".........", ".........", ".........", "....G...."], 0);
    expect(xq.movesOf(s).some((m) => xq.cellName(m.to) === "d1")).toBe(false);
  });
  it("lets soldiers step sideways only after crossing the river", () => {
    const s = xq.customState(o, ["...g.....", ".........", ".........", ".........", "......S..", "..S......", ".........", ".........", ".........", "....G...."], 0);
    expect(xq.pseudoTargets(s.board, xq.parseCell("c5")).map(xq.cellName)).toEqual(["c6"]);
    expect(xq.pseudoTargets(s.board, xq.parseCell("g6")).map(xq.cellName).sort()).toEqual(["f6", "g7", "h6"]);
  });
  it("scores checkmate as a win and no legal move as a loss, or a draw under the switch", () => {
    // Black general on d10: a chariot on the d-file checks, one on the 9th rank covers d9, and the Red general covers e10.
    const mate = xq.customState(o, ["...g.....", "R........", ".........", ".........", ".........", "...R.....", ".........", ".........", ".........", "....G...."], 1);
    expect(xq.movesOf(mate).length).toBe(0);
    expect(xq.gameResult(mate)?.winner).toBe(0);
    const stale = xq.customState({ ...o, stalemateDraw: true }, ["...g.....", "R........", ".........", ".........", ".........", ".........", ".........", ".........", ".........", "....G...."], 1);
    // d10 general: d9 is covered by the chariot, e10 faces the Red general; no legal move, not in check.
    expect(xq.inCheck(stale.board, 1)).toBe(false);
    expect(xq.movesOf(stale).length).toBe(0);
    expect(xq.gameResult(stale)?.winner).toBe(null);
  });
  it("plays a random game under every switch without breaking", () => {
    for (const p of XQ_PRESETS) {
      const rng = mulberry32(5);
      let s = xq.initialState(p.options);
      while (!xq.gameResult(s)) {
        const ms = xq.movesOf(s);
        s = xq.applyMove(s, ms[Math.floor(rng() * ms.length)]);
        expect(xq.inCheck(s.board, (1 - s.toMove) as 0 | 1)).toBe(false);
      }
    }
  });
  it("club bot beats beginner bot and explanations pass the fact check", () => {
    const r = simXq({ presetId: "standard", options: XQ_PRESETS[0].options, dark: XIANGQI_LEVELS.club, light: XIANGQI_LEVELS.beginner, seed: 3 });
    expect(r.result.winner).toBe(0);
    expect(r.moves.every((m) => m.text.what.length > 0)).toBe(true);
  }, 300_000);
});

describe("Yacht", () => {
  it("scores boxes", () => {
    expect(yacht.boxScore("full", [2, 2, 3, 3, 3])).toBe(13);
    expect(yacht.boxScore("full", [3, 3, 3, 3, 3])).toBe(0);
    expect(yacht.boxScore("four", [5, 5, 5, 5, 2])).toBe(20);
    expect(yacht.boxScore("littleStraight", [1, 2, 3, 4, 5])).toBe(30);
    expect(yacht.boxScore("bigStraight", [1, 2, 3, 4, 5])).toBe(0);
    expect(yacht.boxScore("yacht", [6, 6, 6, 6, 6])).toBe(50);
    expect(yacht.boxScore("sixes", [6, 6, 1, 2, 6])).toBe(18);
  });
  it("plays every preset to the end with each seat filling every box", () => {
    for (const p of YACHT_PRESETS) {
      const r = simYacht({ presetId: p.id, options: p.options, dark: YACHT_LEVELS.club, light: YACHT_LEVELS.beginner, seed: 9 });
      expect(r.result).toBeTruthy();
      const boxes = yacht.boxesOf(p.options).length;
      expect(r.moves.filter((m) => m.move.kind === "score").length).toBe(boxes * 2);
    }
  });
});

describe("Liar's Dice", () => {
  const o = { wildOnes: true, spotOn: true, threeDice: false };
  it("counts ones as wild and resolves challenges", () => {
    const s = { ...liars.initialState(o, [[1, 2, 5, 5, 6], [1, 3, 5, 6, 6]]), bid: { q: 5, f: 5, by: 0 as const }, toMove: 1 as const };
    expect(liars.countFor(s, 5)).toBe(5);
    expect(liars.challengeLoser(s, "liar")).toBe(1);
    expect(liars.challengeLoser(s, "spot")).toBe(0);
    expect(liars.countFor({ ...s, options: { ...o, wildOnes: false } }, 5)).toBe(3);
  });
  it("only allows higher bids", () => {
    expect(liars.isHigher({ q: 3, f: 2 }, { q: 2, f: 6 })).toBe(true);
    expect(liars.isHigher({ q: 2, f: 5 }, { q: 2, f: 6 })).toBe(false);
  });
  it("gives sensible bid odds", () => {
    const s = liars.initialState(o, [[2, 2, 3, 4, 6], [1, 1, 1, 1, 1]]);
    // Seat 0 holds two 2s; it needs at least 0 more of five unseen dice for "two 2s".
    expect(bidOdds(s, 0, { q: 2, f: 2 }, 1).atLeast).toBeCloseTo(1, 5);
    expect(bidOdds(s, 0, { q: 7, f: 2 }, 1).atLeast).toBeLessThan(0.05);
  });
  it("plays every preset to a winner", () => {
    for (const p of LIARS_PRESETS) {
      const r = simLiars({ presetId: p.id, options: p.options, dark: LIARS_LEVELS.expert, light: LIARS_LEVELS.club, seed: 4 });
      expect(r.result.winner === 0 || r.result.winner === 1).toBe(true);
    }
  });
});

describe("Crazy Eights", () => {
  it("lets an eight go on anything and names a suit", () => {
    const s = eights.initialState({ drawOne: false, short: false }, 7);
    const eight = 13 + eights.EIGHT;
    expect(eights.fits({ ...s, hands: [[eight], s.hands[1]] }, eight)).toBe(true);
    expect(eights.cardValue(eight)).toBe(50);
  });
  it("plays every preset to the end with the deck intact", () => {
    for (const p of EIGHTS_PRESETS) {
      const r = simEights({ presetId: p.id, options: p.options, dark: EIGHTS_LEVELS.club, light: EIGHTS_LEVELS.beginner, seed: 2 });
      expect(r.result).toBeTruthy();
    }
    let s = eights.initialState({ drawOne: true, short: true }, 3);
    const rng = mulberry32(1);
    while (!eights.gameResult(s)) {
      expect(s.hands[0].length + s.hands[1].length + s.pile.length + s.stock.length).toBe(52);
      const ms = eights.legalMoves(s);
      s = eights.applyMove(s, ms[Math.floor(rng() * ms.length)]);
    }
  });
});
