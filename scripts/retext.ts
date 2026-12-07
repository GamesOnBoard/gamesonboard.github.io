/**
 * Re-renders every replay's explanation text from its stored fact packets,
 * so template changes do not need a new (slow) simulation.
 *
 *   npm run retext
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkTextAgainstPacket, explainMove } from "../src/games/checkers/explain";
import type { Replay } from "../src/games/checkers/simulate";

const dir = process.argv[2] ?? "site/public/replays/checkers";
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json") && x !== "index.json")) {
  const file = join(dir, f);
  const bundle = JSON.parse(readFileSync(file, "utf8")) as { replays: Replay[] };
  for (const r of bundle.replays) {
    for (const m of r.moves) {
      m.text = explainMove(m.packet);
      const problems = [m.text.what, m.text.why, m.text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, m.packet));
      if (problems.length) throw new Error(`${r.id} move ${m.packet.ply}: ${problems.join("; ")}`);
    }
  }
  writeFileSync(file, JSON.stringify(bundle));
  console.log(`Re-rendered ${bundle.replays.length} replays in ${file}`);
}
