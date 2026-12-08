import { describe, expect, it } from "vitest";
import * as hex from "../src/games/hex/engine";
import { NO_SWAP, SMALL, STANDARD as HEX_STANDARD } from "../src/games/hex/options";
import { buildFactPacket as hexPacket, explainMove as explainHex, strategyTags as hexTags } from "../src/games/hex/explain";
import { hexGuide } from "../src/games/hex/guide";
import * as fg from "../src/games/foxgeese/engine";
import { CLASSIC as FG_CLASSIC } from "../src/games/foxgeese/options";
import { foxGeeseRules } from "../src/games/foxgeese/rules-text";
import * as tafl from "../src/games/tafl/engine";
import { BRANDUBH } from "../src/games/tafl/options";
import { taflRules } from "../src/games/tafl/rules-text";
import { simulateGame as simYacht } from "../src/games/yacht/simulate";
import { YACHT_LEVELS } from "../src/games/yacht/bot";
import { CLASSIC as YACHT_CLASSIC } from "../src/games/yacht/options";
import type { YachtPacket } from "../src/games/yacht/explain";
import { keyButtonLabel, nextKeyStep, sideWins } from "../site/src/viewer/links";

describe("QA pass on all 25 games", () => {
  it("Hex: under the swap rule Red opens near the edge, so the swap is a real choice", () => {
    for (const o of [HEX_STANDARD, SMALL]) {
      const s = hex.initialState(o);
      const n = s.n;
      const first = hex.searchMoves(s);
      expect(first.length).toBeGreaterThan(0);
      for (const m of first) {
        const r = Math.floor(m.cell / n);
        const c = m.cell % n;
        expect(Math.min(r, c, n - 1 - r, n - 1 - c)).toBeLessThanOrEqual(1);
      }
      // After the opening the normal shortlist, led by the centre, is back.
      const after = hex.applyMove(s, first[0]);
      expect(hex.searchMoves(after).some((m) => m.swap)).toBe(true);
    }
    // Without the swap, the strong central cells stay on the list.
    const centre = (11 * 11 - 1) / 2;
    expect(hex.searchMoves(hex.initialState(NO_SWAP)).map((m) => m.cell)).toContain(centre);
  });

  it("Hex: the opening move explains the offer and links to the swap section", () => {
    const s = hex.initialState(HEX_STANDARD);
    const move = { cell: hex.parseCell(11, "b10"), swap: false };
    const p = hexPacket(s, move, { move, candidates: [{ move, winRate: 0.5, visits: 10 }], iterations: 10 }, 50);
    expect(p.offer).toBe(true);
    expect(explainHex(p).why).toMatch(/swap rule is on/);
    const tag = hexTags(p).find((t) => t.label === "Swap");
    expect(tag).toBeTruthy();
    expect(hexGuide.sections.some((sec) => sec.tags?.includes("Swap"))).toBe(true);
    const later = hexPacket(hex.applyMove(s, move), { cell: 60, swap: false }, { move: { cell: 60, swap: false }, candidates: [], iterations: 0 }, 50);
    expect(later.offer).toBe(false);
  });

  it("Yacht: the other player's rating after each turn counts, so key moments can appear", () => {
    const r = simYacht({ presetId: "classic", options: YACHT_CLASSIC, dark: YACHT_LEVELS.expert, light: YACHT_LEVELS.club, seed: 1001 });
    const packets = r.moves.map((m) => m.packet as YachtPacket);
    // Every turn but the last ends with a scoring move, and the next player's opening roll reacts to it.
    const scored = packets.filter((p) => p.kind === "score");
    expect(scored.slice(0, -1).every((p) => p.reaction !== null)).toBe(true);
    expect(r.keyMoments.length).toBeGreaterThan(0);
  });

  it("Fox and Geese: a position that comes up three times is a draw, and a forward goose move resets the count", () => {
    const rows = [".......", ".......", "gggggg.", "ggg....", ".......", "...F...", "......."];
    const s0 = fg.customState(FG_CLASSIC, rows, 0);
    const c = (n: string) => fg.parseCell(n);
    const cycle = [
      { path: [c("f5"), c("g5")] },
      { path: [c("d2"), c("d1")] },
      { path: [c("g5"), c("f5")] },
      { path: [c("d1"), c("d2")] },
    ];
    let s = s0;
    for (let i = 0; i < 8; i++) {
      expect(fg.gameResult(s)).toBeNull();
      const legal = fg.legalMoves(s).map((m) => m.path.join("-"));
      expect(legal).toContain(cycle[i % 4].path.join("-"));
      s = fg.applyMove(s, cycle[i % 4]);
    }
    expect(fg.gameResult(s)).toMatchObject({ winner: null, ruleId: "repeat" });
    expect(foxGeeseRules(FG_CLASSIC).some((r) => r.id === "repeat")).toBe(true);
    // A goose stepping forward can never be undone, so the history starts again.
    const fwd = fg.applyMove(fg.applyMove(s0, cycle[0]), cycle[1]);
    const t = fg.applyMove(fwd, { path: [c("a4"), c("a3")] });
    expect(t.keys.length).toBe(1);
  });

  it("Tafl: a position that comes up three times is a draw", () => {
    const rows = [".......", ".....a.", ".......", ".k.....", ".......", ".......", "......."];
    const s0 = tafl.customState(BRANDUBH, rows, 0);
    const m = (a: string, b: string) => ({ from: tafl.parseCell(7, a), to: tafl.parseCell(7, b) });
    const cycle = [m("f6", "f5"), m("b4", "b3"), m("f5", "f6"), m("b3", "b4")];
    let s = s0;
    for (let i = 0; i < 8; i++) {
      expect(tafl.gameResult(s)).toBeNull();
      s = tafl.applyMove(s, cycle[i % 4]);
    }
    expect(tafl.gameResult(s)).toMatchObject({ winner: null, ruleId: "limit", reason: "the same position came up three times" });
    expect(taflRules(BRANDUBH).find((r) => r.id === "limit")!.summary).toMatch(/third time/);
  });

  it("the result line agrees with plural sides", () => {
    expect(sideWins("Dark")).toBe("Dark wins");
    expect(sideWins("Fox")).toBe("Fox wins");
    expect(sideWins("Defenders")).toBe("Defenders win");
    expect(sideWins("Geese")).toBe("Geese win");
    expect(sideWins("North and South")).toBe("North and South win");
  });
});

describe("Next key moment button", () => {
  it("never jumps to the end when no key moment is left", () => {
    expect(nextKeyStep([], 0)).toBeNull();
    expect(keyButtonLabel([], 0)).toBe("No key moments");
    // Key moment at ply 30 is shown at step 31.
    expect(nextKeyStep([30, 50], 0)).toBe(31);
    expect(nextKeyStep([30, 50], 31)).toBe(51);
    expect(nextKeyStep([30, 50], 51)).toBeNull();
    expect(keyButtonLabel([30, 50], 31)).toBe("Next key moment");
    expect(keyButtonLabel([30, 50], 51)).toBe("No more key moments");
  });
});
