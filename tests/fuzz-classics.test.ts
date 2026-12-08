import { describe, expect, it } from "vitest";
import { mulberry32 } from "../src/core/rng";
import * as checkers from "../src/games/checkers/engine";
import * as morris from "../src/games/morris/engine";
import * as bg from "../src/games/backgammon/engine";
import * as ludo from "../src/games/ludo/engine";
import * as hearts from "../src/games/hearts/engine";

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

const pick = <T>(xs: T[], rng: () => number) => xs[Math.floor(rng() * xs.length)];

/**
 * The first four games, played at random under every switch combination: a
 * game that is not over always has a legal move, pieces are never created or
 * lost by accident, and every game ends with a winner or draw the rules allow.
 */
describe("random games of the first four games and Hearts end cleanly", () => {
  it("Checkers", () => {
    const rng = mulberry32(11);
    for (const size of [8, 10] as const)
      for (const o of combos({ boardSize: size, flyingKings: false, menCaptureBackward: false, mandatoryCapture: false, longestCapture: false, firstPlayer: 0 as 0 | 1, drawAfterQuietPlies: 80 }, ["flyingKings", "menCaptureBackward", "mandatoryCapture", "longestCapture"]))
        for (let g = 0; g < 4; g++) {
          let s = checkers.initialState(o);
          let plies = 0;
          while (!checkers.checkersEngine.result(s)) {
            const moves = checkers.checkersEngine.legalMoves(s);
            expect(moves.length).toBeGreaterThan(0);
            const before = checkers.countPieces(s, 0).men + checkers.countPieces(s, 0).kings + checkers.countPieces(s, 1).men + checkers.countPieces(s, 1).kings;
            const mv = pick(moves, rng);
            s = checkers.applyMove(s, mv);
            const after = checkers.countPieces(s, 0).men + checkers.countPieces(s, 0).kings + checkers.countPieces(s, 1).men + checkers.countPieces(s, 1).kings;
            expect(after).toBe(before - mv.captures.length);
            expect(++plies).toBeLessThanOrEqual(checkers.MAX_PLIES);
          }
          expect(checkers.checkersEngine.legalMoves(s)).toEqual([]);
        }
  });

  it("Nine Men's Morris", () => {
    const rng = mulberry32(12);
    for (const o of combos({ twelve: false, flying: false, millsProtected: false, drawAfterQuietPlies: 50 }, ["twelve", "flying", "millsProtected"]))
      for (let g = 0; g < 8; g++) {
        let s = morris.initialState(o);
        let plies = 0;
        while (!morris.morrisEngine.result(s)) {
          const moves = morris.morrisEngine.legalMoves(s);
          expect(moves.length).toBeGreaterThan(0);
          s = morris.applyMove(s, pick(moves, rng));
          expect(++plies).toBeLessThanOrEqual(morris.MAX_PLIES);
        }
        expect(morris.morrisEngine.legalMoves(s)).toEqual([]);
      }
  });

  it("Backgammon", () => {
    const rng = mulberry32(13);
    for (const o of combos({ shortGame: false, mustUseBothDice: false, countGammons: false }, ["shortGame", "mustUseBothDice", "countGammons"]))
      for (let g = 0; g < 4; g++) {
        const open = bg.openingRoll(rng);
        let s = bg.initialState(o, open.first, open.dice);
        const n = bg.checkersPerSide(o);
        while (!bg.gameResult(s)) {
          if (!s.dice) s = { ...s, dice: bg.rollDice(rng) };
          const moves = bg.legalMovesInfo(s).moves;
          expect(moves.length).toBeGreaterThan(0);
          s = bg.applyMove(s, pick(moves, rng));
          for (const p of [0, 1] as const) {
            let total = s.bar[p] + s.off[p];
            for (let k = 1; k <= 24; k++) total += bg.ownAt(s, p, k);
            expect(total).toBe(n);
          }
        }
        const r = bg.gameResult(s)!;
        expect(r.winner).not.toBeNull();
      }
  });

  it("Ludo", () => {
    const rng = mulberry32(14);
    for (const o of combos({ fourPlayers: false, safeStars: false, blocks: false, bonusRolls: false }, ["fourPlayers", "safeStars", "blocks", "bonusRolls"]))
      for (let g = 0; g < 3; g++) {
        let s = ludo.initialState(o);
        while (!ludo.gameResult(s)) {
          expect(ludo.seatsOf(o)).toContain(s.toMove);
          s = { ...s, die: ludo.rollDie(rng) };
          const moves = ludo.legalMovesInfo(s).moves;
          expect(moves.length).toBeGreaterThan(0);
          s = ludo.applyMove(s, pick(moves, rng));
          expect(s.tokens.flat().every((p) => p >= ludo.YARD && p <= ludo.HOME)).toBe(true);
        }
        expect(ludo.gameResult(s)!.winner).not.toBeNull();
      }
  });

  it("Hearts", () => {
    const rng = mulberry32(15);
    for (const o of combos({ target: 50, passing: false, moon: false, jackDiamonds: false }, ["passing", "moon", "jackDiamonds"]))
      for (let g = 0; g < 2; g++) {
        let s = hearts.initialState(o, 100 + g);
        let hands = 0;
        while (!hearts.gameResult(s)) {
          if (s.phase === "pass") {
            const h = s.hands[s.toMove].slice();
            const cards = [0, 1, 2].map(() => h.splice(Math.floor(rng() * h.length), 1)[0]);
            s = hearts.applyMove(s, { kind: "pass", cards });
            continue;
          }
          const moves = hearts.legalMoves(s);
          expect(moves.length).toBeGreaterThan(0);
          const handBefore = s.hand;
          // Every card is somewhere: in a hand, on the table, or in a finished trick.
          const seen = s.hands.flat().length + s.trick.length + s.tricks.length * 4;
          expect(seen).toBe(52);
          s = hearts.applyMove(s, pick(moves, rng));
          if (s.hand !== handBefore) hands++;
        }
        expect(hands).toBeLessThan(hearts.MAX_HANDS);
      }
  });
});
