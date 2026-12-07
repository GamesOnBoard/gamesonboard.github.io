/**
 * Offline simulation: plays bot-vs-bot games and writes replay bundles the
 * static site serves. Run on your own computer; nothing runs per visitor.
 *
 *   npm run simulate                       # default set for every preset
 *   npm run simulate -- --preset english --games 20
 *   npm run simulate -- --matchups expert-expert,expert-beginner
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BOT_LEVELS } from "../src/bots/mcts";
import { PRESETS, presetById } from "../src/games/checkers/options";
import { simulateGame, type Replay } from "../src/games/checkers/simulate";

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ""), process.argv[i + 1]);

const presets = args.has("preset") ? [presetById(args.get("preset")!)] : PRESETS;
const games = Number(args.get("games") ?? 2);
const matchups = (args.get("matchups") ?? "club-beginner,club-club,expert-club")
  .split(",")
  .map((m) => m.split("-").map((id) => {
    const level = BOT_LEVELS[id];
    if (!level) throw new Error(`Unknown bot level ${id}`);
    return level;
  }));
const seedBase = Number(args.get("seed") ?? 1000);
const outDir = args.get("out") ?? "site/public/replays/checkers";
mkdirSync(outDir, { recursive: true });

for (const preset of presets) {
  const replays: Replay[] = [];
  let seed = seedBase;
  for (const [dark, light] of matchups) {
    for (let g = 0; g < games; g++) {
      seed++;
      const t0 = Date.now();
      const replay = simulateGame({ presetId: preset.id, options: preset.options, dark, light, seed });
      replays.push(replay);
      const secs = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(
        `${preset.id} #${seed} ${dark.name} vs ${light.name}: ${replay.moves.length} moves, ` +
          `${replay.result.winner === null ? "draw" : replay.players[replay.result.winner].side + " wins"} (${secs}s)`,
      );
    }
  }
  const file = join(outDir, `${preset.id}.json`);
  writeFileSync(file, JSON.stringify({ presetId: preset.id, replays }));
  console.log(`Wrote ${replays.length} replays to ${file}`);
}

// Index of available bundles for the viewer
const indexFile = join(outDir, "index.json");
const index = PRESETS.filter((p) => existsSync(join(outDir, `${p.id}.json`))).map((p) => {
  const bundle = JSON.parse(readFileSync(join(outDir, `${p.id}.json`), "utf8")) as { replays: Replay[] };
  return {
    presetId: p.id,
    replays: bundle.replays.map((r) => ({
      id: r.id,
      dark: r.players[0].bot.name,
      light: r.players[1].bot.name,
      moves: r.moves.length,
      result: r.result,
      keyMoments: r.keyMoments.length,
    })),
  };
});
writeFileSync(indexFile, JSON.stringify(index, null, 1));
console.log(`Wrote ${indexFile}`);
