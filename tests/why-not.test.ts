import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import * as chess from "../src/games/chess/engine";
import { STANDARD } from "../src/games/chess/options";
import { whyNot as chessWhyNot } from "../src/games/chess/explain";
import { contrast, measure, type Fact } from "../src/core/why-not";
import type { BasePacket } from "../src/core/packet";

function position(sans: string[]): chess.ChessState {
  let s = chess.initialState(STANDARD);
  for (const san of sans) {
    const move = chess.legalMoves(s).find((m) => chess.moveNotation(s, m).replace(/[+#]/, "") === san);
    if (!move) throw new Error(`${san} is not legal`);
    s = chess.applyMove(s, move);
  }
  return s;
}
const moveOf = (s: chess.ChessState, san: string) => chess.legalMoves(s).find((m) => chess.moveNotation(s, m) === san)!;

describe("contrast", () => {
  it("says what the alternative gives away or misses, highest rank first", () => {
    const played: Fact[] = [{ key: "takes", rank: 80, miss: "It does not take the rook." }];
    const alt: Fact[] = [{ key: "open:g4", rank: 70, bad: "It would leave the bishop open." }];
    expect(contrast(played, alt)).toBe("It does not take the rook.");
    expect(contrast([], alt)).toBe("It would leave the bishop open.");
    // Something the move played gives away is no reason against the alternative.
    expect(contrast(alt, played)).toBeNull();
  });
  it("says nothing when both moves share the fact", () => {
    const f: Fact[] = [{ key: "open:g4", rank: 70, bad: "x", miss: "y" }];
    expect(contrast(f, f)).toBeNull();
  });
  it("compares counts only when the alternative is worse by the margin", () => {
    const say = (a: number, p: number, pn: string) => `${a} against ${p} after ${pn}`;
    expect(contrast([measure("m", 50, 3, "low", say, 2)], [measure("m", 50, 4, "low", say, 2)], "e4")).toBeNull();
    expect(contrast([measure("m", 50, 3, "low", say, 2)], [measure("m", 50, 5, "low", say, 2)], "e4")).toBe("5 against 3 after e4");
    expect(contrast([measure("m", 50, 3, "high", say)], [measure("m", 50, 1, "high", say)], "e4")).toBe("1 against 3 after e4");
  });
});

describe("chess reasons", () => {
  it("names the mate an alternative allows", () => {
    // After 1.f3 e5, 2.g4 lets Black mate with Qh4; 2.e4 does not.
    const s = position(["f3", "e5"]);
    expect(chessWhyNot(s, moveOf(s, "e4"), "g4")).toBe("It would let Black win at once with Qh4#.");
  });
  it("names a piece an alternative leaves hanging", () => {
    const s = position(["e4", "d5", "Nc3"]);
    expect(chessWhyNot(s, moveOf(s, "Nf6"), "Bg4")).toBe("It would leave the bishop on g4 open to capture from d1.");
  });
  it("names the capture an alternative misses", () => {
    const s = position(["e4", "d5"]);
    expect(chessWhyNot(s, moveOf(s, "exd5"), "Nc3")).toBe("It does not take the pawn on d5 as exd5 does.");
  });
});

interface Stored {
  replays: Array<{ moves: Array<{ packet: BasePacket }> }>;
}

describe("stored reasons", () => {
  const games = readdirSync("site/public/replays");
  it("only explain moves the bot rated lower than the move it played", () => {
    let reasons = 0;
    for (const g of games)
      for (const f of readdirSync(`site/public/replays/${g}`).filter((x) => x !== "index.json")) {
        const b = JSON.parse(readFileSync(`site/public/replays/${g}/${f}`, "utf8")) as Stored;
        for (const r of b.replays)
          for (const { packet: p } of r.moves) {
            const played = p.candidates.find((c) => c.notation === p.notation);
            for (const c of p.candidates) {
              if (!c.why) continue;
              reasons++;
              expect(c.notation, `${g} ${f}`).not.toBe(p.notation);
              expect(c.winRate).toBeLessThan(played?.winRate ?? p.winPct);
              expect(c.why).toMatch(/^(It|After it)\b[^\n]+\.$/);
            }
          }
      }
    expect(reasons).toBeGreaterThan(10000);
  });
  it("hold up in chess: every winning reply named is legal and wins", () => {
    for (const f of readdirSync("site/public/replays/chess").filter((x) => x !== "index.json")) {
      const b = JSON.parse(readFileSync(`site/public/replays/chess/${f}`, "utf8")) as { replays: Array<{ options: typeof STANDARD; moves: Array<{ packet: BasePacket } & chess.ChessMove> }> };
      for (const r of b.replays) {
        let s = chess.initialState(r.options);
        for (const m of r.moves) {
          for (const c of m.packet.candidates) {
            const won = c.why?.match(/win at once with (\S+)\.$/);
            if (!won) continue;
            const after = chess.applyMove(s, moveOf(s, c.notation));
            const reply = moveOf(after, won[1]);
            expect(reply, `${c.notation} then ${won[1]}`).toBeDefined();
            expect(chess.chessEngine.result(chess.applyMove(after, reply))?.winner).toBe(after.toMove);
          }
          s = chess.applyMove(s, m);
        }
      }
    }
  });
});
