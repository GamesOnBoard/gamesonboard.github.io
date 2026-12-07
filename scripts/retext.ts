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

type Explainer = { explainMove(p: never): MoveText; checkTextAgainstPacket(t: string, p: never): string[] };
const GAMES: Record<string, Explainer> = { checkers, backgammon, morris, ludo } as unknown as Record<string, Explainer>;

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
