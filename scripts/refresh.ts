/**
 * Re-records every stored replay with the current code: the same moves and
 * bot estimates, with fresh engine facts (each game's insightFacts) and text.
 * Nothing is searched, so it takes seconds, and it fails if any move, result
 * or estimate would change.
 *
 *   npm run refresh                    # every game
 *   npm run refresh -- checkers chess  # some games
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { refreshGame } from "../src/core/runner";
import { simulateGame as checkers } from "../src/games/checkers/simulate";
import { simulateGame as backgammon } from "../src/games/backgammon/simulate";
import { simulateGame as morris } from "../src/games/morris/simulate";
import { simulateGame as ludo } from "../src/games/ludo/simulate";
import { simulateGame as reversi } from "../src/games/reversi/simulate";
import { simulateGame as fourrow } from "../src/games/fourrow/simulate";
import { simulateGame as mancala } from "../src/games/mancala/simulate";
import { simulateGame as dots } from "../src/games/dots/simulate";
import { simulateGame as gomoku } from "../src/games/gomoku/simulate";
import { simulateGame as go } from "../src/games/go/simulate";
import { simulateGame as halma } from "../src/games/halma/simulate";
import { simulateGame as hearts } from "../src/games/hearts/simulate";
import { simulateGame as gin } from "../src/games/gin/simulate";
import { simulateGame as spades } from "../src/games/spades/simulate";
import { simulateGame as shogi } from "../src/games/shogi/simulate";
import { simulateGame as chess } from "../src/games/chess/simulate";
import { simulateGame as foxgeese } from "../src/games/foxgeese/simulate";
import { simulateGame as xiangqi } from "../src/games/xiangqi/simulate";
import { simulateGame as eights } from "../src/games/eights/simulate";
import { simulateGame as liars } from "../src/games/liars/simulate";
import { simulateGame as yacht } from "../src/games/yacht/simulate";
import { simulateGame as dominoes } from "../src/games/dominoes/simulate";
import { simulateGame as tafl } from "../src/games/tafl/simulate";
import { simulateGame as ur } from "../src/games/ur/simulate";
import { simulateGame as hex } from "../src/games/hex/simulate";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const GAMES: Record<string, (args: any) => any> = {
  checkers, backgammon, morris, ludo, reversi, fourrow, mancala, dots, gomoku, go, halma, hearts,
  gin, spades, shogi, chess, foxgeese, xiangqi, eights, liars, yacht, dominoes, tafl, ur, hex,
};

/** Packet fields that must not change: the move, its legality and the bots' estimates. */
const KEEP = ["ply", "player", "notation", "legalMoveCount", "candidates", "winPct", "p0WinPct", "winPcts", "swing", "reaction", "keyMoment"];

function strip(m: Record<string, unknown>): string {
  const { packet, text: _t, ...rest } = m as { packet: Record<string, unknown>; text: unknown };
  // A candidate's `why` is engine text, refreshed like the rest; its move and estimate must not change.
  const keep = KEEP.map((k) => (k === "candidates" ? (packet[k] as Array<Record<string, unknown>>).map(({ why: _w, ...c }) => c) : packet[k]));
  return JSON.stringify([rest, keep]);
}

const only = process.argv.slice(2);
for (const [id, simulate] of Object.entries(GAMES)) {
  if (only.length && !only.includes(id)) continue;
  const dir = `site/public/replays/${id}`;
  if (!existsSync(dir)) continue;
  const t0 = Date.now();
  let changed = 0;
  let total = 0;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json") && x !== "index.json")) {
    const file = join(dir, f);
    const bundle = JSON.parse(readFileSync(file, "utf8")) as { replays: Array<{ id: string; moves: Array<Record<string, unknown>>; result: unknown }> };
    bundle.replays = bundle.replays.map((r) => {
      const out = refreshGame(simulate, r as never) as typeof r;
      if (out.moves.length !== r.moves.length) throw new Error(`${id} ${r.id}: ${out.moves.length} moves instead of ${r.moves.length}`);
      out.moves.forEach((m, i) => {
        if (strip(m) !== strip(r.moves[i])) throw new Error(`${id} ${r.id} move ${i}: the move or its estimates changed`);
        total++;
        const reasons = (x: unknown) => JSON.stringify(((x as { packet: { candidates: unknown } }).packet.candidates as Array<{ why?: string }>).map((c) => c.why ?? null));
        if (JSON.stringify(m.text) !== JSON.stringify(r.moves[i].text) || reasons(m) !== reasons(r.moves[i])) changed++;
      });
      return out;
    });
    writeFileSync(file, JSON.stringify(bundle));
  }
  console.log(`${id}: ${changed} of ${total} move texts changed (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}
