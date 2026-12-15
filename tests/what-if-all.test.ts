import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { playLine } from "../src/core/runner";
import { branchId, decisionFor } from "../src/core/branch";

/* eslint-disable @typescript-eslint/no-explicit-any */
const GAMES = readdirSync("src/games").filter((g) => readdirSync(`src/games/${g}`).includes("simulate.ts"));

/** The cheapest recorded game for a quick test: weak bots, few moves. */
function cheapest(game: string): any {
  const cost = (b: any) => (b.iterations ?? 0) + (b.depth ?? 0) * 1000 + (b.samples ?? 0) * 10 + 1;
  const all: any[] = [];
  for (const f of readdirSync(`site/public/replays/${game}`)) {
    if (f !== "index.json") all.push(...JSON.parse(readFileSync(`site/public/replays/${game}/${f}`, "utf8")).replays);
  }
  const score = (r: any) => r.players.reduce((s: number, p: any) => s + cost(p.bot), 0) * r.moves.length;
  return all.sort((a, b) => score(a) - score(b))[0];
}

describe("what-if lines in every game", () => {
  it("covers all 25 games", () => expect(GAMES.length).toBe(25));

  for (const game of GAMES) {
    it(`${game}: plays another of the bot's choices late in a recorded game`, async () => {
      const { simulateGame } = await import(`../src/games/${game}/simulate.ts`);
      const r = cheapest(game);
      // The last decision with an alternative, so the rest of the game is short.
      const at = decisionFor(r.moves, r.moves.length - 1);
      if (at === null) return; // Gin shows no candidate list, so it offers no picks.
      const p = r.moves[at].packet;
      const pick = p.candidates.find((c: any) => c.notation !== p.notation);
      const streamed: number[] = [];
      const line = playLine(simulateGame, r, at, pick.notation, 99, (_m: any, i: number) => streamed.push(i));
      expect(JSON.stringify(line.moves.slice(0, at))).toBe(JSON.stringify(r.moves.slice(0, at)));
      expect(line.moves[at].packet.notation).toBe(pick.notation);
      expect(line.moves[at].packet.candidates).toEqual(p.candidates);
      expect(streamed).toEqual(line.moves.slice(at).map((_: unknown, i: number) => at + i));
      expect(line.result.reason).toBeTruthy();
      expect(line.id).toBe(branchId(r.id, at, pick.notation));
    }, 300_000);
  }
});
