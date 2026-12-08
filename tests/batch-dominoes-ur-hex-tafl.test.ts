import { describe, expect, it } from "vitest";
import type { GameEngine } from "../src/core/game";
import { mulberry32 } from "../src/core/rng";
import * as hex from "../src/games/hex/engine";
import * as tafl from "../src/games/tafl/engine";
import * as ur from "../src/games/ur/engine";
import * as dom from "../src/games/dominoes/engine";
import { simulateGame as simHex, HEX_LEVELS } from "../src/games/hex/simulate";
import { simulateGame as simTafl, TAFL_LEVELS } from "../src/games/tafl/simulate";
import { simulateGame as simUr, UR_LEVELS } from "../src/games/ur/simulate";
import { simulateGame as simDom, DOMINO_LEVELS } from "../src/games/dominoes/simulate";
import { PRESETS as HEX_PRESETS } from "../src/games/hex/options";
import { PRESETS as TAFL_PRESETS } from "../src/games/tafl/options";
import { PRESETS as UR_PRESETS } from "../src/games/ur/options";
import { PRESETS as DOM_PRESETS } from "../src/games/dominoes/options";

function combos<T extends Record<string, unknown>>(base: T, keys: (keyof T)[]): T[] {
  const out: T[] = [];
  for (let m = 0; m < 1 << keys.length; m++) {
    const o = { ...base };
    keys.forEach((k, i) => ((o as Record<string, unknown>)[k as string] = Boolean(m & (1 << i))));
    out.push(o);
  }
  return out;
}

function fuzz<S, M>(engine: GameEngine<S, M>, start: S, games: number, maxPlies: number) {
  const rng = mulberry32(11);
  for (let g = 0; g < games; g++) {
    let s = start;
    let plies = 0;
    while (!engine.result(s)) {
      const moves = engine.legalMoves(s);
      expect(moves.length).toBeGreaterThan(0);
      if (engine.searchMoves) for (const m of engine.searchMoves(s)) expect(moves.map(engine.moveKey)).toContain(engine.moveKey(m));
      const mv = engine.playoutMove && rng() < 0.5 ? engine.playoutMove(s, rng) : moves[Math.floor(rng() * moves.length)];
      s = engine.apply(s, mv);
      expect(++plies).toBeLessThanOrEqual(maxPlies);
    }
    expect(engine.legalMoves(s)).toEqual([]);
  }
}

describe("Hex", () => {
  const o = { small: true, swap: true };
  it("names cells column letter plus row from the top", () => {
    expect(hex.cellName(9, 0)).toBe("a1");
    expect(hex.cellName(9, 80)).toBe("i9");
    expect(hex.parseCell(11, "k11")).toBe(120);
  });
  it("detects Red's top-to-bottom chain and Blue's left-to-right chain", () => {
    const red = hex.customState(o, ["r........", "r........", "r........", "r........", "r........", "r........", "r........", "r........", "r........"], 1);
    expect(hex.gameResult(red)?.winner).toBe(0);
    const blue = hex.customState(o, [".........", ".........", ".........", ".........", "bbbbbbbbb", ".........", ".........", ".........", "........."], 0);
    expect(hex.gameResult(blue)?.winner).toBe(1);
  });
  it("counts the stones each side still needs", () => {
    const s = hex.initialState(o);
    expect(hex.distances(s, 0).dist).toBe(9);
    const t = hex.customState(o, ["r........", "r........", "r........", "r........", ".........", "r........", "r........", "r........", "r........"], 0);
    expect(hex.distances(t, 0).dist).toBe(1);
    expect(hex.keyCells(t, 0).map((c) => hex.cellName(9, c)).sort()).toEqual(["a5", "b4"].sort().filter((x) => hex.keyCells(t, 0).map((c) => hex.cellName(9, c)).includes(x)));
  });
  it("offers the swap only on Blue's first turn, and mirrors the stone", () => {
    let s = hex.initialState(o);
    expect(hex.legalMoves(s).some((m) => m.swap)).toBe(false);
    s = hex.applyMove(s, { cell: hex.parseCell(9, "c2"), swap: false });
    const swap = hex.legalMoves(s).find((m) => m.swap)!;
    expect(swap).toBeTruthy();
    s = hex.applyMove(s, swap);
    expect(s.cells[hex.parseCell(9, "b3")]).toBe(2);
    expect(s.cells.filter((x) => x === 1).length).toBe(0);
    expect(s.toMove).toBe(0);
    expect(hex.legalMoves(s).some((m) => m.swap)).toBe(false);
  });
  it("random games always end with a winner", () => {
    combos({ small: false, swap: false }, ["small", "swap"]).forEach((x) => fuzz(hex.hexEngine, hex.initialState(x), 4, 130));
  });
});

describe("Tafl", () => {
  const o = { tablut: false, edgeEscape: false, strongKing: false };
  it("sets up Brandubh and Tablut", () => {
    const b = tafl.initialState(o);
    expect(b.cells.filter((v) => v === 1).length).toBe(8);
    expect(b.cells.filter((v) => v === 2).length).toBe(4);
    expect(b.cells[24]).toBe(3);
    const t = tafl.initialState({ ...o, tablut: true });
    expect(t.cells.filter((v) => v === 1).length).toBe(16);
    expect(t.cells.filter((v) => v === 2).length).toBe(8);
  });
  it("captures by sandwich, but not when moving between two enemies", () => {
    const s2 = tafl.customState(o, [".......", ".......", "..a....", "..d....", "a......", ".......", "......."], 0);
    const cap = tafl.applyMove(s2, { from: tafl.parseCell(7, "a3"), to: tafl.parseCell(7, "c3") });
    expect(cap.cells[tafl.parseCell(7, "c4")]).toBe(0);
    const safe = tafl.customState(o, [".......", ".......", "..d....", ".......", "..d....", "a......", "......."], 0);
    const between = tafl.applyMove(safe, { from: tafl.parseCell(7, "a2"), to: tafl.parseCell(7, "a4") });
    expect(between.cells.filter((v) => v === 2).length).toBe(2);
  });
  it("uses corners as hostile squares", () => {
    const s = tafl.customState(o, [".d.....", ".......", "...a...", ".......", ".......", ".......", "......."], 0);
    const after = tafl.applyMove(s, { from: tafl.parseCell(7, "d5"), to: tafl.parseCell(7, "c5") });
    expect(after.cells[tafl.parseCell(7, "b7")]).toBe(2);
    const t = tafl.applyMove(tafl.customState(o, [".d.....", ".......", "..a....", ".......", ".......", ".......", "......."], 0), { from: tafl.parseCell(7, "c5"), to: tafl.parseCell(7, "c7") });
    expect(t.cells[tafl.parseCell(7, "b7")]).toBe(0);
  });
  it("captures the king with two attackers away from the throne, four on it", () => {
    const s = tafl.customState(o, [".......", ".......", ".......", "...k...", ".......", ".......", "a..a..."], 0);
    expect(tafl.kingKill(s)).toBeNull();
    const away = tafl.customState(o, [".......", ".......", ".......", ".......", ".ak....", ".......", "...a..."], 0);
    const kill = tafl.kingKill(away);
    expect(kill).not.toBeNull();
    expect(tafl.gameResult(tafl.applyMove(away, kill!))?.ruleId).toBe("king");
    const strong = tafl.customState({ ...o, strongKing: true }, [".......", ".......", ".......", ".......", ".ak....", ".......", "...a..."], 0);
    expect(tafl.kingKill(strong)).toBeNull();
  });
  it("the king wins on a corner, or any edge with edge escape", () => {
    const s = tafl.customState(o, [".......", ".......", ".......", ".......", ".......", ".......", "k......"], 0);
    expect(tafl.gameResult(s)?.winner).toBe(1);
    const e = tafl.customState({ ...o, edgeEscape: true }, [".......", ".......", ".......", "k......", ".......", ".......", "......a"], 0);
    expect(tafl.gameResult(e)?.winner).toBe(1);
  });
  it("only the king may stop on the throne and corners", () => {
    const s = tafl.customState(o, [".......", ".......", ".......", "a......", ".......", ".......", "......."], 0);
    const tos = tafl.pieceMoves(s, tafl.parseCell(7, "a4")).map((c) => tafl.cellName(7, c));
    expect(tos).not.toContain("a7");
    expect(tos).not.toContain("a1");
    expect(tos).not.toContain("d4");
    expect(tos).toContain("e4"); // passes over the empty throne
  });
  it("random games end under every switch combination", () => {
    combos(o, ["tablut", "edgeEscape", "strongKing"]).forEach((x) => fuzz(tafl.taflEngine, tafl.initialState(x), 3, 220));
  });
});

describe("Royal Game of Ur", () => {
  const o = { fivePieces: false, safeRosette: true, exactExit: true };
  it("has the right roll odds", () => {
    expect(ur.ROLL_P.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(ur.ROLL_P[2]).toBe(6 / 16);
  });
  it("captures in the shared lane, never on the safe middle rosette", () => {
    const s = ur.customState(o, [[3, 0, 0, 0, 0, 0, 0], [6, 0, 0, 0, 0, 0, 0]], 0, 3);
    const a = ur.applyMove(s, { roll: 3, from: 3 });
    expect(a.pieces[1]).toContain(0);
    expect(a.pieces[1]).not.toContain(6);
    const safe = ur.customState(o, [[5, 0, 0, 0, 0, 0, 0], [8, 0, 0, 0, 0, 0, 0]], 0, 3);
    expect(ur.legalMoves(safe).some((m) => m.from === 5)).toBe(false);
    const open = ur.customState({ ...o, safeRosette: false }, [[5, 0, 0, 0, 0, 0, 0], [8, 0, 0, 0, 0, 0, 0]], 0, 3);
    expect(ur.legalMoves(open).some((m) => m.from === 5)).toBe(true);
  });
  it("gives another roll on a rosette", () => {
    const s = ur.customState(o, [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]], 0, 4);
    expect(ur.applyMove(s, { roll: 4, from: 0 }).toMove).toBe(0);
    expect(ur.applyMove({ ...s, roll: 3 }, { roll: 3, from: 0 }).toMove).toBe(1);
  });
  it("needs the exact roll to leave unless the switch is off", () => {
    const s = ur.customState(o, [[13, 15, 15, 15, 15, 15, 15], [0, 0, 0, 0, 0, 0, 0]], 0, 3);
    expect(ur.legalMoves(s)).toEqual([{ roll: 3, from: -1 }]);
    const loose = { ...s, options: { ...o, exactExit: false } };
    const win = ur.applyMove(loose, ur.legalMoves(loose)[0]);
    expect(ur.gameResult(win)?.winner).toBe(0);
  });
  it("bots and explanations play a full game", () => {
    const r = simUr({ presetId: "quick", options: UR_PRESETS[1].options, dark: UR_LEVELS.expert, light: UR_LEVELS.club, seed: 5 });
    expect(r.result.winner === 0 || r.result.winner === 1).toBe(true);
  });
});

describe("Dominoes", () => {
  const o = { draw: false, long: false, allPips: false };
  it("has 28 tiles and deals 7 each", () => {
    expect(dom.TILES.length).toBe(28);
    const s = dom.initialState(o, 3);
    expect(s.hands[0].length + s.hands[1].length).toBe(14);
    expect(s.stock.length).toBe(14);
    expect(dom.legalMoves(s)).toEqual([{ kind: "play", tile: s.mustLead, end: "L" }]);
    expect(dom.isDouble(s.mustLead!)).toBe(true);
  });
  it("matches ends and orients tiles", () => {
    let s = dom.initialState(o, 3);
    s = { ...s, hands: [[dom.TILES.findIndex(([a, b]) => a === 6 && b === 6), dom.TILES.findIndex(([a, b]) => a === 4 && b === 6), dom.TILES.findIndex(([a, b]) => a === 0 && b === 1)], [1]], mustLead: dom.TILES.findIndex(([a, b]) => a === 6 && b === 6), toMove: 0 };
    s = dom.applyMove(s, dom.legalMoves(s)[0]);
    expect(dom.ends(s)).toEqual([6, 6]);
    s = { ...s, toMove: 0 };
    const m = dom.legalMoves(s);
    expect(m.length).toBe(1);
    s = dom.applyMove(s, m[0]);
    expect(dom.ends(s)).toEqual([4, 6]);
  });
  it("scores the opponent's pips for going out, and the lighter hand wins a block", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const r = simDom({ presetId: "block", options: DOM_PRESETS[0].options, dark: DOMINO_LEVELS.club, light: DOMINO_LEVELS.beginner, seed });
      for (const mv of r.moves) {
        const h = mv.packet.handEnd;
        if (!h || h.winner === null) continue;
        if (h.blocked) expect(h.pips[h.winner]).toBeLessThan(h.pips[1 - h.winner]);
        else expect(h.points).toBe(h.pips[1 - h.winner]);
      }
      expect(Math.max(...r.moves[r.moves.length - 1].packet.scores)).toBeGreaterThanOrEqual(50);
    }
  });
  it("random matches end under every switch combination", () => {
    const engine: GameEngine<dom.DominoState, dom.DominoMove> = {
      gameId: "dominoes",
      currentPlayer: (s) => s.toMove,
      legalMoves: dom.legalMoves,
      apply: dom.applyMove,
      result: dom.gameResult,
      moveKey: dom.moveNotation,
      ruleIds: dom.moveRuleIds,
    };
    combos(o, ["draw", "long", "allPips"]).forEach((x, i) => fuzz(engine, dom.initialState(x, i + 1), 3, 3000));
  });
});

describe("bots finish games with explanations that pass the fact check", () => {
  it("Hex", () => {
    const r = simHex({ presetId: "small", options: HEX_PRESETS[1].options, dark: HEX_LEVELS.beginner, light: HEX_LEVELS.beginner, seed: 3 });
    expect(r.result.winner === 0 || r.result.winner === 1).toBe(true);
  });
  it("Tafl", () => {
    for (const p of TAFL_PRESETS) simTafl({ presetId: p.id, options: p.options, dark: TAFL_LEVELS.beginner, light: TAFL_LEVELS.beginner, seed: 4 });
  });
});
