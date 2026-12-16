import { describe, expect, it } from "vitest";
import { mulberry32 } from "../src/core/rng";
import { geo, Pos, Solver } from "../src/games/dots/bot";
import { gomokuSearch, GOMOKU_LEVELS } from "../src/games/gomoku/bot";
import { customState as gomokuState, parsePoint, pointName } from "../src/games/gomoku/engine";
import { FREESTYLE } from "../src/games/gomoku/options";
import { hexSearch, HEX_BOT_LEVELS } from "../src/games/hex/bot";
import { cellName, customState as hexState } from "../src/games/hex/engine";
import { SMALL as HEX_SMALL } from "../src/games/hex/options";

/** Net boxes for the player to move, by trying every line (no shortcuts). */
function brute(p: Pos, memo: Map<number, number>): number {
  if (p.free === 0) return 0;
  const k = p.key();
  const m = memo.get(k);
  if (m !== undefined) return m;
  let best = -99;
  for (let l = 0; l < p.g.L; l++) {
    if (p.lines[l]) continue;
    const got = p.draw(l);
    const sub = brute(p, memo);
    p.undraw(l);
    best = Math.max(best, got ? got + sub : -sub);
  }
  memo.set(k, best);
  return best;
}

describe("dots and boxes endgame solver", () => {
  it("agrees with a plain full search on random endgames", () => {
    for (const n of [3, 4]) {
      const g = geo(n);
      for (let t = 0; t < 60; t++) {
        const rng = mulberry32(t + 7);
        const order = [...Array(g.L).keys()].sort(() => rng() - 0.5);
        const lines = new Array(g.L).fill(0);
        for (const l of order.slice(0, g.L - 12)) lines[l] = 1;
        const p = new Pos(g, lines);
        expect(new Solver().value(p)).toBe(brute(p, new Map()));
      }
    }
  });
});

describe("gomoku threat search", () => {
  it("finds a win by continuous fours", () => {
    // Black: two broken lines that give four after four.
    const s = gomokuState(FREESTYLE, { f8: "d", g8: "d", h8: "d", h7: "d", h6: "d", a1: "l", a2: "l", a3: "l", o15: "l", o14: "l" }, 0);
    const r = gomokuSearch(s, GOMOKU_LEVELS.club, mulberry32(1));
    expect(r.candidates[0].winRate).toBeGreaterThan(0.95);
  });

  it("blocks a four", () => {
    const s = gomokuState(FREESTYLE, { d4: "d", e4: "d", f4: "d", g4: "d", h5: "l", h6: "l" }, 1);
    const pick = pointName(15, gomokuSearch(s, GOMOKU_LEVELS.expert, mulberry32(1)).move.pt);
    expect(["c4", "h4"]).toContain(pick);
    expect(parsePoint(15, pick)).toBeGreaterThanOrEqual(0);
  });
});

describe("hex search", () => {
  it("wins at once when it can", () => {
    // Red needs only c5 to join top and bottom.
    const rows = ["..r......", "..r......", "..r......", "..r......", ".........", "..r......", "..r......", "..r......", "..r......"];
    const s = hexState(HEX_SMALL, rows, 0);
    expect(cellName(9, hexSearch(s, HEX_BOT_LEVELS.club, mulberry32(1)).move.cell)).toBe("c5");
  });

  it("blocks a one-move win", () => {
    const rows = ["..r......", "..r......", "..r......", "..r......", ".........", "..r......", "..r......", "..r......", "..r......"];
    const s = hexState(HEX_SMALL, rows, 1);
    expect(cellName(9, hexSearch(s, HEX_BOT_LEVELS.club, mulberry32(1)).move.cell)).toBe("c5");
  });
});
