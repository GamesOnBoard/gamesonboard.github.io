import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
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
