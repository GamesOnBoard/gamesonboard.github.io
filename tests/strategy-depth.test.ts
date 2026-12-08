import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as backgammon from "../src/games/backgammon/explain";
import * as checkers from "../src/games/checkers/explain";
import * as chess from "../src/games/chess/explain";
import * as liars from "../src/games/liars/explain";
import * as morris from "../src/games/morris/explain";
import * as shogi from "../src/games/shogi/explain";

type Tagger = { strategyTags(p: never): Array<{ label: string }> };

// Strategy tags added with the deeper guides: each one must show up in the
// shipped replays, so the guide section it links to is reachable from a move.
const NEW_TAGS: Array<[string, Tagger, string]> = [
  ["checkers", checkers as unknown as Tagger, "Set up a shot"],
  ["chess", chess as unknown as Tagger, "Active king"],
  ["shogi", shogi as unknown as Tagger, "Swing the rook"],
  ["morris", morris as unknown as Tagger, "Fly"],
  ["backgammon", backgammon as unknown as Tagger, "Anchor"],
  ["liars", liars as unknown as Tagger, "Spot-on call"],
];

function packets(game: string): unknown[] {
  const dir = new URL(`../site/public/replays/${game}/`, import.meta.url);
  const out: unknown[] = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json") && x !== "index.json")) {
    const bundle = JSON.parse(readFileSync(new URL(f, dir), "utf8")) as { replays: Array<{ moves: Array<{ packet: unknown }> }> };
    for (const r of bundle.replays) for (const m of r.moves) out.push(m.packet);
  }
  return out;
}

describe("new strategy tags", () => {
  for (const [game, ex, label] of NEW_TAGS) {
    it(`${game}: "${label}" appears in the replays`, () => {
      const hits = packets(game).filter((p) => ex.strategyTags(p as never).some((t) => t.label === label));
      expect(hits.length).toBeGreaterThan(0);
    });
  }
});
