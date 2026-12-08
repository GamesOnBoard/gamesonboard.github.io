/**
 * Offline simulation: plays bot-vs-bot games and writes replay bundles the
 * static site serves. Run on your own computer; nothing runs per visitor.
 *
 *   npm run simulate                                  # every game, every preset
 *   npm run simulate -- --game backgammon --games 4
 *   npm run simulate -- --game checkers --preset english --matchups expert-expert
 *   npm run simulate -- --game chess --matchups expert-expert --append 1   # keep old replays, add new ones
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Preset } from "../src/core/game";
import type { BotLevel } from "../src/bots/mcts";
import * as checkers from "./games/checkers";
import * as backgammon from "./games/backgammon";
import * as morris from "./games/morris";
import * as ludo from "./games/ludo";
import * as reversi from "./games/reversi";
import * as fourrow from "./games/fourrow";
import * as mancala from "./games/mancala";
import * as dots from "./games/dots";
import * as gomoku from "./games/gomoku";
import * as go from "./games/go";
import * as halma from "./games/halma";
import * as hearts from "./games/hearts";
import * as gin from "./games/gin";
import * as spades from "./games/spades";
import * as shogi from "./games/shogi";
import * as chess from "./games/chess";
import * as foxgeese from "./games/foxgeese";
import * as xiangqi from "./games/xiangqi";
import * as eights from "./games/eights";
import * as liars from "./games/liars";
import * as yacht from "./games/yacht";
import * as dominoes from "./games/dominoes";
import * as tafl from "./games/tafl";
import * as ur from "./games/ur";
import * as hex from "./games/hex";

export interface GameScript {
  id: string;
  presets: Preset<unknown>[];
  levels: Record<string, BotLevel>;
  defaultMatchups: string;
  simulate(args: { presetId: string; options: unknown; dark: BotLevel; light: BotLevel; seed: number }): {
    moves: unknown[];
    players: Array<{ side: string; bot: BotLevel }>;
    result: { winner: number | null; reason: string };
    keyMoments: number[];
    id: string;
  };
}

const GAMES: Record<string, GameScript> = {
  checkers: checkers.script,
  backgammon: backgammon.script,
  morris: morris.script,
  ludo: ludo.script,
  reversi: reversi.script,
  fourrow: fourrow.script,
  mancala: mancala.script,
  dots: dots.script,
  gomoku: gomoku.script,
  go: go.script,
  halma: halma.script,
  hearts: hearts.script,
  gin: gin.script,
  spades: spades.script,
  shogi: shogi.script,
  chess: chess.script,
  foxgeese: foxgeese.script,
  xiangqi: xiangqi.script,
  eights: eights.script,
  liars: liars.script,
  yacht: yacht.script,
  dominoes: dominoes.script,
  tafl: tafl.script,
  ur: ur.script,
  hex: hex.script,
};

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ""), process.argv[i + 1]);

const games = args.has("game") ? [GAMES[args.get("game")!]] : Object.values(GAMES);
if (games.some((g) => !g)) throw new Error(`Unknown game. Pick one of: ${Object.keys(GAMES).join(", ")}`);

for (const game of games) {
  const presets = args.has("preset") ? game.presets.filter((p) => p.id === args.get("preset")) : game.presets;
  const perMatchup = Number(args.get("games") ?? 2);
  const matchups = (args.get("matchups") ?? game.defaultMatchups).split(",").map((m) =>
    m.split("-").map((id) => {
      const level = game.levels[id];
      if (!level) throw new Error(`Unknown bot level ${id}`);
      return level;
    }),
  );
  const seedBase = Number(args.get("seed") ?? 1000);
  const outDir = args.get("out") ?? `site/public/replays/${game.id}`;
  mkdirSync(outDir, { recursive: true });

  for (const preset of presets) {
    const file = join(outDir, `${preset.id}.json`);
    // --append keeps the replays already in the bundle and continues the seeds after them.
    const replays: ReturnType<GameScript["simulate"]>[] =
      args.has("append") && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).replays : [];
    let seed = Math.max(seedBase, ...replays.map((r) => (r as unknown as { seed: number }).seed ?? 0));
    for (const [dark, light] of matchups) {
      for (let g = 0; g < perMatchup; g++) {
        seed++;
        const t0 = Date.now();
        const replay = game.simulate({ presetId: preset.id, options: preset.options, dark, light, seed });
        replays.push(replay);
        const secs = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(
          `${game.id}/${preset.id} #${seed} ${replay.players.map((x) => x.bot.name).join(" vs ")}: ${replay.moves.length} moves, ` +
            `${replay.result.winner === null ? "draw" : replay.players[replay.result.winner].side + " wins"} (${secs}s)`,
        );
      }
    }
    writeFileSync(file, JSON.stringify({ presetId: preset.id, replays }));
    console.log(`Wrote ${replays.length} replays to ${file}`);
  }

  // Index of available bundles for the viewer
  const index = game.presets
    .filter((p) => existsSync(join(outDir, `${p.id}.json`)))
    .map((p) => {
      const bundle = JSON.parse(readFileSync(join(outDir, `${p.id}.json`), "utf8")) as { replays: ReturnType<GameScript["simulate"]>[] };
      return {
        presetId: p.id,
        replays: bundle.replays.map((r) => ({
          id: r.id,
          players: r.players.map((x) => `${x.side}: ${x.bot.name}`),
          moves: r.moves.length,
          result: r.result,
          keyMoments: r.keyMoments.length,
        })),
      };
    });
  writeFileSync(join(outDir, "index.json"), JSON.stringify(index, null, 1));
}
