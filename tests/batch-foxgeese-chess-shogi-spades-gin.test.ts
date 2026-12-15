import { describe, expect, it } from "vitest";
import { mulberry32 } from "../src/core/rng";
import * as fg from "../src/games/foxgeese/engine";
import { PRESETS as FG_PRESETS } from "../src/games/foxgeese/options";
import { simulateGame as simFg, FOXGEESE_LEVELS } from "../src/games/foxgeese/simulate";

describe("Fox and Geese", () => {
  const o = { seventeen: false, diagonals: true, forcedJump: false };
  it("has 33 points and starts with 13 or 17 geese", () => {
    expect(fg.POINTS.length).toBe(33);
    expect(fg.geeseLeft(fg.initialState(o))).toBe(13);
    expect(fg.geeseLeft(fg.initialState({ ...o, seventeen: true }))).toBe(17);
    expect(fg.cellName(fg.foxAt(fg.initialState(o)))).toBe("d4");
  });
  it("only draws diagonals through every other point", () => {
    expect(fg.dirsFrom(o, fg.parseCell("d4")).length).toBe(8);
    expect(fg.dirsFrom(o, fg.parseCell("d5")).length).toBe(4);
    expect(fg.dirsFrom({ ...o, diagonals: false }, fg.parseCell("d4")).length).toBe(4);
  });
  it("lets the fox chain jumps and never lets geese move backward", () => {
    const s = fg.customState(o, ["  ...  ", "  ...  ", ".......", "...g...", "...F...", "  ...  ", "  ...  "].map((r) => r.replace(/ /g, ".")), 1);
    const t = fg.customState(o, ["..g....", "..g....", ".......", "...g...", "...F...", ".......", "......."], 1);
    expect(fg.foxMoves(s).some((m) => fg.captured(s, m).length === 1)).toBe(true);
    // d4 jumps d5 to d6... then no goose next to d6 to chain.
    const chain = fg.customState(o, [".......", ".......", "...g...", ".......", "...g...", "...F...", "......."], 1);
    expect(fg.foxMoves(chain).some((m) => fg.captured(chain, m).length === 2)).toBe(true);
    for (const m of fg.geeseMoves({ ...t, toMove: 0 })) expect(Math.floor(m.path[1] / 7)).toBeGreaterThanOrEqual(Math.floor(m.path[0] / 7));
  });
  it("forces the jump only under the switch", () => {
    const s = fg.customState({ ...o, forcedJump: true }, [".......", ".......", ".......", "...g...", "...F...", ".......", "......."], 1);
    expect(fg.legalMoves(s).every((m) => fg.captured(s, m).length > 0)).toBe(true);
  });
  it("scores a trapped fox, too few geese, and a fox behind the line", () => {
    const trapped = fg.customState({ ...o, diagonals: false }, ["..gFg..", "..ggg..", "...g...", "ggggg..", ".......", ".......", "......."], 1);
    expect(fg.gameResult(trapped)?.winner).toBe(0);
    const behind = fg.customState(o, ["..F....", ".......", "ggggggg", "ggggg..", ".......", ".......", "......."], 0);
    expect(fg.gameResult(behind)?.winner).toBe(1);
    const few = fg.customState(o, [".......", ".......", "gggggg.", "..g....", "...F...", ".......", "......."], 0);
    expect(fg.gameResult(few)?.winner).toBe(1);
  });
  it("plays random games under every preset", () => {
    for (const p of FG_PRESETS) {
      const rng = mulberry32(3);
      for (let g = 0; g < 20; g++) {
        let s = fg.initialState(p.options);
        while (!fg.gameResult(s)) {
          const ms = fg.legalMoves(s);
          s = fg.applyMove(s, ms[Math.floor(rng() * ms.length)]);
          expect(fg.geeseLeft(s) + 1).toBe(s.cells.filter((v) => v > 0).length);
        }
      }
    }
  });
  it("bots finish a game with checked explanations", () => {
    const r = simFg({ presetId: "classic", options: FG_PRESETS[0].options, dark: FOXGEESE_LEVELS.club, light: FOXGEESE_LEVELS.club, seed: 5 });
    expect(r.result).toBeTruthy();
    expect(r.moves.length).toBeGreaterThan(5);
  }, 300_000);
});

import * as ch from "../src/games/chess/engine";
import { PRESETS as CH_PRESETS } from "../src/games/chess/options";

describe("Chess", () => {
  const o = CH_PRESETS[0].options;
  const perft = (s: ch.ChessState, d: number): number => (d === 0 ? 1 : ch.movesOf(s).reduce((n, m) => n + perft(ch.applyMove(s, m), d - 1), 0));
  it("matches published perft counts (start, Kiwipete, position 3, position 5)", () => {
    expect(perft(ch.initialState(o), 3)).toBe(8902);
    const kiwi = ch.customState(o, ["r...k..r", "p.ppqpb.", "bn..pnp.", "...PN...", ".p..P...", "..N..Q.p", "PPPBBPPP", "R...K..R"], 0, 15);
    expect(perft(kiwi, 2)).toBe(2039);
    const p3 = ch.customState(o, ["........", "..p.....", "...p....", "KP.....r", ".R...p.k", "........", "....P.P.", "........"], 0);
    expect(perft(p3, 3)).toBe(2812);
    const p5 = ch.customState(o, ["rnbq.k.r", "pp.Pbppp", "..p.....", "........", "..B.....", "........", "PPP.NnPP", "RNBQK..R"], 0, 3);
    expect(perft(p5, 2)).toBe(1486);
  });
  it("writes standard notation", () => {
    const s = ch.initialState(o);
    expect(ch.moveNotation(s, { from: ch.parseCell("g1"), to: ch.parseCell("f3"), promo: 0 })).toBe("Nf3");
    const mate = ch.customState(o, ["......k.", ".....ppp", "........", "........", "........", "........", "........", "R.....K."], 0);
    expect(ch.moveNotation(mate, { from: ch.parseCell("a1"), to: ch.parseCell("a8"), promo: 0 })).toBe("Ra8#");
  });
  it("scores mate, stalemate (and the stalemate-wins switch), repetition and bare kings", () => {
    const mated = ch.customState(o, ["R.....k.", ".....ppp", "........", "........", "........", "........", "........", "......K."], 1);
    expect(ch.gameResult(mated)?.winner).toBe(0);
    const stale = ch.customState(o, ["k.......", "..Q.....", ".K......", "........", "........", "........", "........", "........"], 1);
    expect(ch.gameResult(stale)?.winner).toBe(null);
    expect(ch.gameResult({ ...stale, options: { ...o, stalemateWins: true } })?.winner).toBe(0);
    const bare = ch.customState(o, ["k.......", "........", ".K......", "........", "........", "........", "........", "......N."], 1);
    expect(ch.gameResult(bare)?.ruleId).toBe("draw");
    let s = ch.customState(o, ["k.......", "........", "........", "........", "........", "........", "R.......", "......K."], 0);
    const shuffle = [["g1", "h1"], ["a8", "b8"], ["h1", "g1"], ["b8", "a8"]];
    for (let i = 0; i < 8; i++) {
      const [f, t] = shuffle[i % 4];
      s = ch.applyMove(s, { from: ch.parseCell(f), to: ch.parseCell(t), promo: 0 });
    }
    expect(ch.gameResult(s)?.reason).toContain("three times");
  });
  it("starts the learning game with kings and pawns only and no castling", () => {
    const s = ch.initialState(CH_PRESETS[1].options);
    expect(s.board.filter((v) => v !== 0).length).toBe(18);
    expect(s.castling).toBe(0);
  });
});

import * as sg from "../src/games/shogi/engine";
import { PRESETS as SG_PRESETS } from "../src/games/shogi/options";

describe("Shogi", () => {
  const o = SG_PRESETS[0].options;
  const perft = (s: sg.ShogiState, d: number): number => (d === 0 ? 1 : sg.movesOf(s).reduce((n, m) => n + perft(sg.applyMove(s, m), d - 1), 0));
  it("matches the published move counts from the start", () => {
    expect(perft(sg.initialState(o), 3)).toBe(25470);
  });
  it("names squares file then rank", () => {
    expect(sg.cellName(sg.kingAt(sg.initialState(o).board, 0))).toBe("5i");
    expect(sg.parseCell("7g")).toBe(6 * 9 + 2);
  });
  it("puts captured pieces in hand and lets them be dropped, with the two-pawn rule", () => {
    const s = sg.customState(o, ["....k....", ".........", ".........", ".........", "....p....", "....P....", ".........", ".........", "....K...."], 0);
    const cap = sg.movesOf(s).find((m) => m.from === sg.parseCell("5f") && m.to === sg.parseCell("5e"))!;
    const t = sg.applyMove(s, cap);
    expect(t.hands[0][sg.PAWN]).toBe(1);
    const t2 = sg.applyMove(t, sg.movesOf(t).find((m) => m.from >= 0)!);
    const drops = sg.movesOf(t2).filter((m) => m.from < 0);
    expect(drops.length).toBeGreaterThan(0);
    // Sente has a pawn on file 5 now (the capturer), so no pawn drop on file 5.
    expect(drops.some((m) => sg.colOf(m.to) === 4)).toBe(false);
    // Never on the last rank.
    expect(drops.some((m) => sg.rowOf(m.to) === 0)).toBe(false);
  });
  it("forbids a pawn drop that mates at once", () => {
    // Gote king on 1a boxed in by its own lance on 2a and silver on 2b, Sente gold on 2c guards 1b.
    const s = sg.customState(o, [".......lk", ".......s.", ".......G.", ".........", ".........", ".........", ".........", ".........", "K........"], 0, [[0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0]]);
    expect(sg.movesOf(s).some((m) => m.from < 0 && m.to === sg.parseCell("1b"))).toBe(false);
  });
  it("forces promotion when a piece could never move again", () => {
    const s = sg.customState(o, [".........", "P...k....", ".........", ".........", ".........", ".........", ".........", ".........", "....K...."], 0);
    const pushes = sg.movesOf(s).filter((m) => m.from === sg.parseCell("9b"));
    expect(pushes.every((m) => m.promo)).toBe(true);
  });
  it("lets Gote move first in handicap games", () => {
    expect(sg.initialState(SG_PRESETS[1].options).toMove).toBe(1);
    expect(sg.initialState(SG_PRESETS[2].options).board.filter((v) => v !== 0).length).toBe(38);
  });
});

import * as sp from "../src/games/spades/engine";
import { PRESETS as SP_PRESETS } from "../src/games/spades/options";
import { simulateGame as simSp } from "../src/games/spades/simulate";
import { SPADES_LEVELS } from "../src/games/spades/bot";

describe("Spades", () => {
  const o = SP_PRESETS[0].options;
  it("scores contracts, nil bids and bags", () => {
    // North and South bid 4+3 and take 8: made, one bag. East and West bid 5+0, West nil fails with 1 trick.
    const { score, bags } = sp.scoreHand({ ...o, nil: true, bags: true }, [4, 0, 3, 5], [5, 1, 3, 4], [9, 0]);
    expect(score.made[0]).toBe(true);
    expect(score.points[0]).toBe(70 + 1 - 100);
    expect(score.bagPenalty[0]).toBe(true);
    expect(bags[0]).toBe(0);
    expect(score.nils[1]).toBe(false);
    expect(score.made[1]).toBe(false);
    // The failed nil's trick counts as a bag (+1).
    expect(score.points[1]).toBe(-100 - 50 + 1);
  });
  it("lets the highest spade win, else the highest card of the suit led", () => {
    const c = (r: number, s: number) => s * 13 + r;
    expect(sp.trickWinner([{ seat: 0, card: c(12, 0) }, { seat: 1, card: c(0, 3) }, { seat: 2, card: c(11, 0) }, { seat: 3, card: c(5, 1) }])).toBe(1);
    expect(sp.trickWinner([{ seat: 0, card: c(3, 0) }, { seat: 1, card: c(9, 0) }, { seat: 2, card: c(12, 1) }, { seat: 3, card: c(5, 0) }])).toBe(1);
  });
  it("plays random games to the end under every preset, never leading spades too early", () => {
    for (const p of SP_PRESETS) {
      const rng = mulberry32(4);
      let s = sp.initialState(p.options, 2);
      while (!sp.gameResult(s)) {
        if (s.phase === "play" && s.trick.length === 0 && !s.spadesBroken && s.hands[s.toMove].some((c) => sp.suitOf(c) !== sp.SPADE)) {
          expect(sp.legalCards(s).some((c) => sp.suitOf(c) === sp.SPADE)).toBe(false);
        }
        const ms = sp.legalMoves(s);
        s = sp.applyMove(s, ms[Math.floor(rng() * ms.length)]);
      }
    }
  });
  it("bots finish a match with checked explanations", () => {
    const b = [SPADES_LEVELS.club, SPADES_LEVELS.beginner, SPADES_LEVELS.club, SPADES_LEVELS.beginner];
    const r = simSp({ presetId: "short", options: o, bots: b, seed: 3 });
    expect(r.result).toBeTruthy();
  }, 300_000);
});

import * as gn from "../src/games/gin/engine";
import { PRESETS as GN_PRESETS } from "../src/games/gin/options";
import { simulateGame as simGn, GIN_LEVELS } from "../src/games/gin/simulate";

describe("Gin Rummy", () => {
  const o = GN_PRESETS[0].options;
  const c = (name: string) => [...Array(52).keys()].find((x) => gn.cardName(x) === name)!;
  it("finds the melds that leave the least deadwood", () => {
    // The 6♥ fits the 4-5-6♥ run or the set of sixes, never both: use it in the run and keep 6♣6♦6♠ as a set.
    const hand = ["4♥", "5♥", "6♥", "6♣", "6♦", "6♠", "K♣", "K♦", "A♠", "2♠"].map(c);
    const b = gn.bestMelds(hand);
    expect(b.melds.length).toBe(2);
    expect(b.deadwood).toBe(10 + 10 + 1 + 2);
  });
  it("counts aces low and face cards as 10", () => {
    expect(gn.cardValue(c("A♠"))).toBe(1);
    expect(gn.cardValue(c("K♦"))).toBe(10);
    expect(gn.bestMelds(["Q♠", "K♠", "A♠"].map(c)).deadwood).toBe(21);
    expect(gn.bestMelds(["A♠", "2♠", "3♠"].map(c)).deadwood).toBe(0);
  });
  it("scores knocks, undercuts and gin", () => {
    const knocker = ["2♣", "3♣", "4♣", "7♦", "7♥", "7♠", "J♥", "Q♥", "K♥", "3♦"].map(c);
    const def = ["5♣", "9♠", "9♦", "9♣", "K♠", "Q♦", "8♥", "4♠", "A♦", "2♦"].map(c);
    const e = gn.scoreKnock(o, 0, [knocker, def], 0);
    // Defender lays off 5♣ on 2-3-4♣; deadwood K♠ Q♦ 8♥ 4♠ A♦ 2♦ = 35 versus 3.
    expect(e.layoffs).toContain(c("5♣"));
    expect(e.winner).toBe(0);
    expect(e.points).toBe(35 - 3);
    const low = ["A♣", "A♦", "A♥", "5♠", "6♠", "7♠", "8♠", "9♦", "10♦", "J♦"].map(c);
    const under = gn.scoreKnock(o, 0, [knocker, low], 0);
    expect(under.undercut).toBe(true);
    expect(under.winner).toBe(1);
    expect(under.points).toBe(3 + 25);
    const ginHand = ["2♣", "3♣", "4♣", "7♦", "7♥", "7♠", "J♥", "Q♥", "K♥", "10♥"].map(c);
    const g = gn.scoreKnock(o, 0, [ginHand, def], 0);
    expect(g.gin).toBe(true);
    expect(g.layoffs.length).toBe(0);
    expect(g.points).toBe(gn.deadwoodOf(def) + 25);
  });
  it("plays random games to the end under every preset with the deck intact", () => {
    for (const p of GN_PRESETS) {
      const rng = mulberry32(5);
      let s = gn.initialState(p.options, 4);
      while (!gn.gameResult(s)) {
        expect(s.hands[0].length + s.hands[1].length + s.stock.length + s.discard.length).toBe(52);
        const ms = gn.legalMoves(s);
        if (s.phase === "discard" && s.took >= 0) expect(ms.some((m) => m.kind === "discard" && m.card === s.took)).toBe(false);
        s = gn.applyMove(s, ms[Math.floor(rng() * ms.length)]);
      }
    }
  });
  it("bots finish a match with checked explanations", () => {
    for (const p of GN_PRESETS) {
      const r = simGn({ presetId: p.id, options: p.options, dark: GIN_LEVELS.expert, light: GIN_LEVELS.beginner, seed: 6 });
      expect(r.result).toBeTruthy();
    }
  }, 300_000);
});
