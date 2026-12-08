/**
 * Re-renders every replay's explanation text from its stored fact packets,
 * so template changes do not need a new (slow) simulation.
 *
 *   npm run retext                       # every game
 *   npm run retext -- backgammon         # one game
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { MoveText } from "../src/core/packet";
import * as checkers from "../src/games/checkers/explain";
import * as backgammon from "../src/games/backgammon/explain";
import * as morris from "../src/games/morris/explain";
import * as ludo from "../src/games/ludo/explain";
import * as reversi from "../src/games/reversi/explain";
import * as fourrow from "../src/games/fourrow/explain";
import * as mancala from "../src/games/mancala/explain";
import * as dots from "../src/games/dots/explain";
import * as gomoku from "../src/games/gomoku/explain";
import * as go from "../src/games/go/explain";
import * as halma from "../src/games/halma/explain";
import * as hearts from "../src/games/hearts/explain";
import * as gin from "../src/games/gin/explain";
import * as spades from "../src/games/spades/explain";
import * as shogi from "../src/games/shogi/explain";
import * as chess from "../src/games/chess/explain";
import * as foxgeese from "../src/games/foxgeese/explain";
import * as xiangqi from "../src/games/xiangqi/explain";
import * as eights from "../src/games/eights/explain";
import * as liars from "../src/games/liars/explain";
import * as yacht from "../src/games/yacht/explain";
import * as dominoes from "../src/games/dominoes/explain";
import * as tafl from "../src/games/tafl/explain";
import * as ur from "../src/games/ur/explain";
import * as hex from "../src/games/hex/explain";


type Explainer = { explainMove(p: never): MoveText; checkTextAgainstPacket(t: string, p: never): string[] };
const GAMES: Record<string, Explainer> = { checkers, backgammon, morris, ludo, reversi, fourrow, mancala, dots, gomoku, go, halma, hearts, hex } as unknown as Record<string, Explainer>;

const only = process.argv[2];
for (const [id, ex] of Object.entries(GAMES)) {
  if (only && only !== id) continue;
  const dir = `site/public/replays/${id}`;
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json") && x !== "index.json")) {
    const file = join(dir, f);
    const bundle = JSON.parse(readFileSync(file, "utf8")) as { replays: Array<{ id: string; moves: Array<{ packet: never; text: MoveText }> }> };
    for (const r of bundle.replays) {
      for (const m of r.moves) {
        m.text = ex.explainMove(m.packet);
        const problems = [m.text.what, m.text.why, m.text.smart ?? ""].flatMap((t) => ex.checkTextAgainstPacket(t, m.packet));
        if (problems.length) throw new Error(`${id} ${r.id}: ${problems.join("; ")}`);
      }
    }
    writeFileSync(file, JSON.stringify(bundle));
    console.log(`Re-rendered ${bundle.replays.length} replays in ${file}`);
  }
}
