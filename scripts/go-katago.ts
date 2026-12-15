/**
 * Records Go replays with KataGo (MIT-licensed engine and networks) instead of
 * the built-in Monte Carlo bot, which is far too weak for Go.
 *
 * KataGo runs offline on your own computer; the site only serves the recorded
 * games. Build KataGo (https://github.com/lightvector/KataGo, any backend),
 * download a network from katagotraining.org, set `reportAnalysisWinratesAs = SIDETOMOVE`
 * in the analysis config, then:
 *
 *   npx tsx scripts/go-katago.ts --katago ./katago --model net.bin.gz --config analysis.cfg
 *   npx tsx scripts/go-katago.ts ... --preset nine --games 6 --visits 400
 *
 * Every move's search (KataGo's candidate moves, win chances and score
 * estimates) is fetched first; then the normal simulator replays the game with
 * those searches, so the fact packets and notes are built exactly as for any
 * other game.
 */
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mulberry32 } from "../src/core/rng";
import { applyMove, goEngine, initialState, komi, LETTERS, pointName, scores, type GoMove, type GoState } from "../src/games/go/engine";
import { PRESETS } from "../src/games/go/options";
import { simulateGame, type GoSearch } from "../src/games/go/simulate";
import type { BotLevel } from "../src/bots/mcts";

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ""), process.argv[i + 1]);
const need = (k: string) => {
  const v = args.get(k);
  if (!v) throw new Error(`--${k} is required`);
  return v;
};

const visits = Number(args.get("visits") ?? 400);
const games = Number(args.get("games") ?? 6);
const seedBase = Number(args.get("seed") ?? 1000);
const outDir = args.get("out") ?? "site/public/replays/go";
const presets = args.has("preset") ? PRESETS.filter((p) => p.id === args.get("preset")) : PRESETS;

/** The bot as shown in the viewer. */
const LEVEL: BotLevel = { id: "katago", name: "KataGo", iterations: visits, playoutDepth: 0 };

// Area scoring with positional superko and no suicide. Dead stones must be captured
// before passing (friendlyPassOk false), because the site's engine counts the board as it stands.
const RULES = { ko: "POSITIONAL", scoring: "AREA", tax: "NONE", suicide: false, hasButton: false, whiteHandicapBonus: "0", friendlyPassOk: false };

const kg = spawn(need("katago"), ["analysis", "-config", need("config"), "-model", need("model")], { stdio: ["pipe", "pipe", "inherit"] });
const pending = new Map<string, (r: KataResponse) => void>();
createInterface({ input: kg.stdout }).on("line", (line) => {
  const r = JSON.parse(line) as KataResponse;
  if (r.error) throw new Error(`KataGo: ${r.error}`);
  pending.get(r.id)?.(r);
  pending.delete(r.id);
});

interface KataMoveInfo {
  move: string;
  visits: number;
  winrate: number;
  scoreLead: number;
  order: number;
}
interface KataResponse {
  id: string;
  error?: string;
  moveInfos: KataMoveInfo[];
}

let qid = 0;
function analyse(state: GoState, history: string[][], noPass = false): Promise<KataResponse> {
  const id = String(++qid);
  const query = {
    id,
    moves: history,
    rules: RULES,
    komi: komi(state.options),
    boardXSize: state.n,
    boardYSize: state.n,
    maxVisits: visits,
    ...(noPass ? { avoidMoves: [{ player: state.toMove === 0 ? "B" : "W", moves: ["pass"], untilDepth: 1 }] } : {}),
  };
  return new Promise((resolve) => {
    pending.set(id, resolve);
    kg.stdin.write(JSON.stringify(query) + "\n");
  });
}

/** Site point name ("c4") from a KataGo vertex ("C4"); KataGo skips the letter I, and so does the site. */
function parseVertex(n: number, v: string): GoMove {
  if (v.toLowerCase() === "pass") return { pt: -1 };
  const col = LETTERS.indexOf(v[0].toLowerCase());
  const row = n - Number(v.slice(1));
  if (col < 0 || row < 0 || row >= n) throw new Error(`Bad vertex ${v}`);
  return { pt: row * n + col };
}
const vertex = (n: number, m: GoMove) => (m.pt < 0 ? "pass" : pointName(n, m.pt).toUpperCase());

/** The mover's margin if the board were counted now by area (stones plus surrounded points, komi included). */
function areaMargin(s: GoState): number {
  const [b, w] = scores({ ...s, options: { ...s.options, territory: false } });
  const k = komi(s.options) - komi({ ...s.options, territory: false });
  const margin = b - (w + k);
  return s.toMove === 0 ? margin : -margin;
}
const legalNonPass = (s: GoState) => goEngine.legalMoves(s).some((m) => m.pt >= 0);

function applyAll(options: GoState["options"], moves: GoMove[]): GoState {
  let s = initialState(options);
  for (const m of moves) s = applyMove(s, { pt: m.pt });
  return s;
}

/** Plays one game with KataGo, returning its search at every ply. */
async function playGame(options: (typeof PRESETS)[number]["options"], seed: number): Promise<GoSearch[]> {
  const rng = mulberry32(seed);
  let state = initialState(options);
  const history: string[][] = [];
  const searches: GoSearch[] = [];
  while (!goEngine.result(state)) {
    let r = await analyse(state, history);
    // KataGo may pass with dead stones still on the board, expecting them to be removed by agreement.
    // The site counts the board as it stands, so while the board count is short of KataGo's estimate, it must keep
    // playing and capture them (which costs nothing under area scoring).
    const top = r.moveInfos.find((i) => i.order === 0);
    // Only the player whose count is too low (the opponent's dead stones sit in their area) is made to play on;
    // the other side may pass, or it would be forced to fill its own eyes.
    // It plays on only if that costs nothing by KataGo's own estimate; otherwise (seki, own eyes) it passes.
    if (top && top.move.toLowerCase() === "pass" && areaMargin(state) <= top.scoreLead - 1 && legalNonPass(state)) {
      const alt = await analyse(state, history, true);
      const altTop = alt.moveInfos.find((i) => i.order === 0);
      if (altTop && altTop.scoreLead >= top.scoreLead - 0.5 && altTop.winrate >= top.winrate - 0.02) r = alt;
    }
    const infos = r.moveInfos.slice().sort((a, b) => a.order - b.order);
    const legal = new Set(goEngine.legalMoves(state).map((m) => m.pt));
    const usable = infos.filter((i) => legal.has(parseVertex(state.n, i.move).pt));
    if (!usable.length) throw new Error(`KataGo found no legal move at ply ${state.ply}`);
    if (usable[0] !== infos[0]) console.warn(`  ply ${state.ply}: KataGo's ${infos[0].move} is not legal on the site; playing ${usable[0].move}`);
    // Variety: in the first moves, pick among the plays KataGo rates within 2 points of win chance
    // of its best and searched well. Afterwards, always KataGo's best.
    const best = usable[0];
    const close = state.ply < 6 ? usable.filter((i) => i.winrate >= best.winrate - 0.02 && i.visits >= best.visits * 0.15) : [best];
    const pick = close[Math.floor(rng() * close.length)];
    const move = parseVertex(state.n, pick.move);
    const ordered = [pick, ...usable.filter((i) => i !== pick)];
    searches[state.ply] = {
      move,
      iterations: ordered.reduce((t, i) => t + i.visits, 0),
      candidates: ordered.map((i) => ({ move: parseVertex(state.n, i.move), visits: i.visits, winRate: i.winrate })),
      lead: pick.scoreLead,
      best: parseVertex(state.n, best.move),
      leads: Object.fromEntries(ordered.map((i) => [i.move.toLowerCase() === "pass" ? "pass" : i.move.toLowerCase(), i.scoreLead])),
    };
    history.push([state.toMove === 0 ? "B" : "W", vertex(state.n, move)]);
    state = applyMove(state, move);
  }
  return searches;
}

for (const preset of presets) {
  const replays = [];
  for (let g = 0; g < games; g++) {
    const seed = seedBase + g + 1;
    const t0 = Date.now();
    const searches = await playGame(preset.options, seed);
    const replay = simulateGame({ presetId: preset.id, options: preset.options, dark: LEVEL, light: LEVEL, seed, searchFor: (s) => searches[s.ply] });
    replays.push(replay);
    // The final count must agree with KataGo's last estimate, or the notes would contradict the result.
    const last = replay.moves.filter((m) => m.packet.lead !== undefined).at(-1)?.packet;
    const final = scores(applyAll(preset.options, replay.moves));
    const blackMargin = final[0] - final[1];
    if (last && Math.abs((last.player === 0 ? last.lead! : -last.lead!) - blackMargin) >= 1) console.warn(`  count ${blackMargin} differs from KataGo's last estimate`);
    console.log(`go/${preset.id} #${seed}: ${replay.moves.length} moves, ${replay.result.reason} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, `${preset.id}.json`), JSON.stringify({ presetId: preset.id, replays }));
}

const index = PRESETS.filter((p) => existsSync(join(outDir, `${p.id}.json`))).map((p) => {
  const bundle = JSON.parse(readFileSync(join(outDir, `${p.id}.json`), "utf8")) as { replays: ReturnType<typeof simulateGame>[] };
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
kg.stdin.end();
