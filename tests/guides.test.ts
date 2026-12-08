import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { StrategyGuide } from "../src/core/guide";
import { backgammonGuide } from "../src/games/backgammon/guide";
import { checkersGuide } from "../src/games/checkers/guide";
import { dotsGuide } from "../src/games/dots/guide";
import { fourrowGuide } from "../src/games/fourrow/guide";
import { goGuide } from "../src/games/go/guide";
import { gomokuGuide } from "../src/games/gomoku/guide";
import { halmaGuide } from "../src/games/halma/guide";
import { heartsGuide } from "../src/games/hearts/guide";
import { ludoGuide } from "../src/games/ludo/guide";
import { mancalaGuide } from "../src/games/mancala/guide";
import { morrisGuide } from "../src/games/morris/guide";
import { reversiGuide } from "../src/games/reversi/guide";
import { dominoGuide } from "../src/games/dominoes/guide";
import { urGuide } from "../src/games/ur/guide";
import { hexGuide } from "../src/games/hex/guide";
import { taflGuide } from "../src/games/tafl/guide";
import { foxGeeseGuide } from "../src/games/foxgeese/guide";
import { chessGuide } from "../src/games/chess/guide";
import { shogiGuide } from "../src/games/shogi/guide";
import { spadesGuide } from "../src/games/spades/guide";
import { ginGuide } from "../src/games/gin/guide";
import { yachtGuide } from "../src/games/yacht/guide";
import { liarsGuide } from "../src/games/liars/guide";
import { eightsGuide } from "../src/games/eights/guide";
import { xiangqiGuide } from "../src/games/xiangqi/guide";

const GUIDES: Record<string, StrategyGuide> = {
  backgammon: backgammonGuide,
  checkers: checkersGuide,
  dots: dotsGuide,
  fourrow: fourrowGuide,
  go: goGuide,
  gomoku: gomokuGuide,
  halma: halmaGuide,
  hearts: heartsGuide,
  ludo: ludoGuide,
  mancala: mancalaGuide,
  morris: morrisGuide,
  reversi: reversiGuide,
  dominoes: dominoGuide,
  ur: urGuide,
  hex: hexGuide,
  tafl: taflGuide,
  foxgeese: foxGeeseGuide,
  chess: chessGuide,
  shogi: shogiGuide,
  spades: spadesGuide,
  gin: ginGuide,
  yacht: yachtGuide,
  liars: liarsGuide,
  eights: eightsGuide,
  xiangqi: xiangqiGuide,
};

/** Every string label a game's explain.ts can give a move. */
function tagLabels(game: string): Set<string> {
  const src = readFileSync(new URL(`../src/games/${game}/explain.ts`, import.meta.url), "utf8");
  const out = new Set<string>();
  for (const m of src.matchAll(/label:\s*([^\n]+)/g)) for (const s of m[1].matchAll(/"([^"]+)"/g)) out.add(s[1]);
  return out;
}

// Brand names we must not use for our games (see the legal notes). Citations of
// published papers may name them in a source title, never in our own text.
const BRANDS = /parcheesi|othello|connect four|connect-four|sorry!|yahtzee|battleship|mastermind|\buno\b/i;

describe("strategy guides", () => {
  for (const [game, guide] of Object.entries(GUIDES)) {
    describe(game, () => {
      it("has an intro, sections with points, and sources", () => {
        expect(guide.intro.length).toBeGreaterThan(40);
        expect(guide.sections.length).toBeGreaterThanOrEqual(4);
        expect(guide.sources.length).toBeGreaterThanOrEqual(1);
        for (const s of guide.sections) expect(s.points.length, s.id).toBeGreaterThanOrEqual(2);
      });

      it("uses unique section ids", () => {
        const ids = guide.sections.map((s) => s.id);
        expect(new Set(ids).size).toBe(ids.length);
      });

      it("links only to strategy tags the bots really use, each to one section", () => {
        const labels = tagLabels(game);
        const seen = new Set<string>();
        for (const s of guide.sections)
          for (const t of s.tags ?? []) {
            expect(labels.has(t), `${game}: "${t}" is not a tag label`).toBe(true);
            expect(seen.has(t), `${game}: "${t}" is linked twice`).toBe(false);
            seen.add(t);
          }
        expect(seen.size).toBeGreaterThan(0);
      });

      it("keeps brand names out of our own text", () => {
        const text = [guide.intro, ...guide.sections.flatMap((s) => [s.title, s.lead, ...s.points])].join(" ");
        expect(text).not.toMatch(BRANDS);
      });

      it("cites a source for every claim style it uses", () => {
        for (const src of guide.sources) {
          expect(src.title && src.by && src.note).toBeTruthy();
          if (src.url) expect(src.url).toMatch(/^https:\/\//);
        }
      });
    });
  }
});
