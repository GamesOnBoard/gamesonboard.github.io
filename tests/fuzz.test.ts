import { describe, expect, it } from "vitest";
import type { GameEngine } from "../src/core/game";
import { mulberry32 } from "../src/core/rng";
import * as reversi from "../src/games/reversi/engine";
import * as fourrow from "../src/games/fourrow/engine";
import * as mancala from "../src/games/mancala/engine";
import * as dots from "../src/games/dots/engine";
import * as gomoku from "../src/games/gomoku/engine";
import * as go from "../src/games/go/engine";
import * as halma from "../src/games/halma/engine";

/** Every on/off combination of the given switches. */
function combos<T extends Record<string, unknown>>(base: T, keys: (keyof T)[]): T[] {
  const out: T[] = [];
  for (let m = 0; m < 1 << keys.length; m++) {
    const o = { ...base };
    keys.forEach((k, i) => ((o as Record<string, unknown>)[k as string] = Boolean(m & (1 << i))));
    out.push(o);
  }
  return out;
}

/**
 * Random games under every switch combination: a game that is not over always
 * has a legal move, every legal move applies, and every game ends.
 */
function fuzz<S, M>(engine: GameEngine<S, M>, start: S, games: number, maxPlies: number) {
  const rng = mulberry32(7);
  for (let g = 0; g < games; g++) {
    let s = start;
    let plies = 0;
    while (!engine.result(s)) {
      const moves = engine.legalMoves(s);
      expect(moves.length, `no legal move at ply ${plies}`).toBeGreaterThan(0);
      if (engine.searchMoves) expect(engine.searchMoves(s).length).toBeGreaterThan(0);
      const mv = engine.playoutMove && rng() < 0.5 ? engine.playoutMove(s, rng) : moves[Math.floor(rng() * moves.length)];
      expect(moves.map(engine.moveKey)).toContain(engine.moveKey(mv));
      s = engine.apply(s, mv);
      expect(++plies).toBeLessThanOrEqual(maxPlies);
    }
    expect(engine.legalMoves(s)).toEqual([]);
  }
}

describe("random games end cleanly under every switch combination", () => {
  it("Reversi", () => combos({ small: false, emptyStart: false }, ["small", "emptyStart"]).forEach((o) => fuzz(reversi.reversiEngine, reversi.initialState(o), 20, 200)));
  it("Four in a Row", () => combos({ large: false, pop: false }, ["large", "pop"]).forEach((o) => fuzz(fourrow.fourRowEngine, fourrow.initialState(o), 40, 400)));
  it("Mancala", () =>
    [3, 4].forEach((seeds) =>
      combos({ oware: false, seeds, extraTurn: false, emptyCapture: false }, ["oware", "extraTurn", "emptyCapture"]).forEach((o) =>
        fuzz(mancala.mancalaEngine, mancala.initialState(o), 20, 400),
      ),
    ));
  it("Dots and Boxes", () => combos({ big: false, border: false }, ["big", "border"]).forEach((o) => fuzz(dots.dotsEngine, dots.initialState(o), 20, 200)));
  it("Gomoku", () => combos({ big: false, exactFive: false }, ["big", "exactFive"]).forEach((o) => fuzz(gomoku.gomokuEngine, gomoku.initialState(o), 5, 400)));
  it("Go", () => combos({ small: false, territory: false }, ["small", "territory"]).forEach((o) => fuzz(go.goEngine, go.initialState(o), 5, 300)));
  it("Chinese Checkers", () => combos({ small: false, longHops: false }, ["small", "longHops"]).forEach((o) => fuzz(halma.halmaEngine, halma.initialState(o), 5, 500)));
});
