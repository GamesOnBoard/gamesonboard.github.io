import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import * as chess from "../src/games/chess/engine";
import { STANDARD } from "../src/games/chess/options";
import { explainMove as explainChess, insightFacts as chessFacts, type ChessPacket } from "../src/games/chess/explain";
import { explainMove as explainCheckers, type FactPacket } from "../src/games/checkers/explain";
import { standingLine } from "../src/core/insight";
import type { BasePacket } from "../src/core/packet";

function play(sans: string[]): { before: chess.ChessState; move: chess.ChessMove } {
  let s = chess.initialState(STANDARD);
  let last: { before: chess.ChessState; move: chess.ChessMove } | null = null;
  for (const san of sans) {
    const move = chess.legalMoves(s).find((m) => chess.moveNotation(s, m).replace(/[+#]/, "") === san);
    if (!move) throw new Error(`${san} is not legal`);
    last = { before: s, move };
    s = chess.applyMove(s, move);
  }
  return last!;
}

describe("chess insight facts", () => {
  it("spots a mate threat and the move that stops it", () => {
    const threat = play(["e4", "e5", "Qh5", "Nc6", "Bc4"]);
    expect(chessFacts(threat.before, threat.move).insight.mateThreat).toBe("Qxf7#");
    const block = play(["e4", "e5", "Qh5", "Nc6", "Bc4", "g6"]);
    const ins = chessFacts(block.before, block.move).insight;
    expect(ins.stopsMate).toBe("Qxf7#");
  });
  it("names a threat that a move ends", () => {
    const { before, move } = play(["e4", "e5", "Nf3", "Nc6"]);
    const ins = chessFacts(before, move).insight;
    expect(ins.saved.map((t) => `${t.piece} ${t.sq}`)).toEqual(["pawn e5"]);
  });
  it("says a piece is left open to capture, and by what", () => {
    const { before, move } = play(["e4", "d5", "Nc3", "Bg4"]);
    // The bishop on g4 is covered by nothing and attacked by the queen on d1.
    const ins = chessFacts(before, move).insight;
    expect(ins.hanging).toEqual([{ sq: "g4", piece: "bishop", by: ["d1"], wasOpen: false }]);
  });
});

describe("insight lines in stored replays", () => {
  it("in Checkers, a piece left open under compulsory capture is always taken next move", () => {
    const bundle = JSON.parse(readFileSync("site/public/replays/checkers/english.json", "utf8")) as { replays: Array<{ moves: Array<{ packet: FactPacket }> }> };
    let seen = 0;
    for (const r of bundle.replays)
      r.moves.forEach((m, i) => {
        const ins = m.packet.insight!;
        expect(ins).toBeDefined();
        if (ins.foeMustCapture && r.moves[i + 1]) {
          seen++;
          expect(r.moves[i + 1].packet.captured.length).toBeGreaterThan(0);
          const taken = r.moves[i + 1].packet.captured.map((c) => c.square);
          expect(ins.openTo.some((o) => taken.includes(o.square))).toBe(true);
        }
        expect(explainCheckers(m.packet).insight === null || typeof explainCheckers(m.packet).insight === "string").toBe(true);
      });
    expect(seen).toBeGreaterThan(20);
  });
  it("in Chess, the material line matches the board", () => {
    const bundle = JSON.parse(readFileSync("site/public/replays/chess/standard.json", "utf8")) as { replays: Array<{ moves: Array<{ packet: ChessPacket }> }> };
    for (const r of bundle.replays)
      for (const m of r.moves) {
        const text = explainChess(m.packet).insight ?? "";
        if (/now ahead on material/.test(text)) expect(m.packet.captured ?? m.packet.promo).toBeTruthy();
      }
  });
});

describe("standing line", () => {
  const p = (winPct: number, reactionWinPct: number): BasePacket => ({
    ply: 1, player: 0, notation: "x", ruleIds: [], legalMoveCount: 2, candidates: [], winPct, p0WinPct: winPct, swing: 0,
    reaction: { player: 1, winPct: reactionWinPct, swing: 0 }, keyMoment: true,
  });
  it("speaks only when both bots agree", () => {
    expect(standingLine(p(80, 15), ["Dark", "Light"])).toBe("Both bots now see Dark as clearly ahead.");
    expect(standingLine(p(30, 80), ["Dark", "Light"])).toBe("Both bots now see Light as ahead.");
    expect(standingLine(p(52, 50), ["Dark", "Light"])).toBe("Both bots see the game as roughly even.");
    expect(standingLine(p(80, 70), ["Dark", "Light"])).toBeNull();
  });
});

import * as rv from "../src/games/reversi/engine";
import { STANDARD as RV } from "../src/games/reversi/options";
import { stableDiscs } from "../src/games/reversi/explain";
import * as hx from "../src/games/hex/engine";
import { NO_SWAP } from "../src/games/hex/options";
import { insightFacts as hexFacts } from "../src/games/hex/explain";
import { chains } from "../src/games/dots/explain";
import * as dt from "../src/games/dots/engine";
import { SMALL as DOTS } from "../src/games/dots/options";

describe("line game insight facts", () => {
  it("Reversi: corner discs and the edge run they anchor can never flip; a centre disc can", () => {
    const s = rv.customState(RV, { a1: "d", b1: "d", c1: "d", d4: "d", e5: "l" }, 1);
    const st = stableDiscs(s.board, s.n);
    for (const sq of ["a1", "b1", "c1"]) expect(st[rv.parseSquare(s.n, sq)], sq).toBe(true);
    expect(st[rv.parseSquare(s.n, "d4")]).toBe(false);
  });
  it("Hex: a stone in one cell of a bridge names the cell that saves the link", () => {
    const s0 = hx.initialState(NO_SWAP);
    const a = 5 * s0.n + 5;
    const { to, via } = hx.bridges(s0.n)[a][0];
    const s = { ...s0, cells: s0.cells.slice(), toMove: 0 as const, ply: 3 };
    s.cells[a] = 2;
    s.cells[to] = 2;
    const ins = hexFacts(s, { cell: via[0], swap: false }).insight;
    expect(ins.intrusions).toHaveLength(1);
    expect(ins.intrusions[0].reply).toBe(hx.cellName(s.n, via[1]));
    expect([...ins.intrusions[0].stones].sort()).toEqual([hx.cellName(s.n, a), hx.cellName(s.n, to)].sort());
  });
  it("Dots: no chains on an empty board, and every stored chain list fits the boxes", () => {
    expect(chains(dt.initialState(DOTS))).toEqual([]);
    const bundle = JSON.parse(readFileSync("site/public/replays/dots/small.json", "utf8")) as { replays: Array<{ moves: Array<{ packet: { insight: { chainsAfter: number[]; boxesLeft: number } } }> }> };
    for (const r of bundle.replays) for (const m of r.moves) expect(m.packet.insight.chainsAfter.reduce((x, y) => x + y, 0)).toBeLessThanOrEqual(m.packet.insight.boxesLeft);
  });
});

describe("race and dice game insight lines in stored replays", () => {
  const all = (game: string) => {
    const dir = `site/public/replays/${game}`;
    const out: Array<{ packet: Record<string, unknown> & { insight?: Record<string, unknown> }; text: { insight?: string | null } }> = [];
    for (const f of readdirSync(dir).filter((x) => x !== "index.json"))
      for (const r of JSON.parse(readFileSync(`${dir}/${f}`, "utf8")).replays) out.push(...r.moves);
    return out;
  };
  it("Backgammon: entry odds match the closed points (36 minus closed squared)", () => {
    let seen = 0;
    for (const m of all("backgammon")) {
      const hit = m.text.insight?.match(/(\d+) of 36 rolls bring one in/);
      if (!hit) continue;
      seen++;
      const c = m.packet.insight!.homeClosed as number;
      expect(Number(hit[1])).toBe(36 - c * c);
      expect(m.packet.insight!.foeOnBar).toBeGreaterThan(0);
    }
    expect(seen).toBeGreaterThan(5);
  });
  it("Liar's Dice: a bid's shortfall is the bid count minus the bidder's own dice", () => {
    for (const m of all("liars")) {
      const p = m.packet as unknown as { kind: string; bid: { q: number } | null; own: number };
      if (p.kind !== "bid" || !p.bid) continue;
      expect(m.text.insight).toMatch(p.bid.q - p.own <= 0 ? /already true/ : /needs/);
    }
  });
  it("Mancala: a capture taken away was really on offer before the move", () => {
    for (const m of all("mancala")) {
      const stopped = m.packet.insight?.stopped as { seeds: number } | null;
      if (stopped) expect(stopped.seeds).toBeGreaterThan(0);
    }
  });
});
