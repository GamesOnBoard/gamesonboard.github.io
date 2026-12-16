/**
 * Checks well-known backgammon rules of thumb against our own bots.
 *
 * Every number comes from our engine and our self-trained network
 * (src/games/backgammon/net.ts), so the data is entirely our own. The rollout
 * player is the network choosing its top-rated play each turn (no lookahead),
 * without the doubling cube. Results say what our bot finds, not what the
 * strongest engines find; the write-up in guide.ts says so too.
 *
 *   npx tsx scripts/backgammon-rules.ts shots
 *   npx tsx scripts/backgammon-rules.ts openings --games 2000 --part 0 --parts 4
 *   npx tsx scripts/backgammon-rules.ts hits --positions 300 --games 300 --part 0 --parts 4
 *   npx tsx scripts/backgammon-rules.ts racepairs --pairs 4000 --games 20 --part 0 --parts 4
 *   npx tsx scripts/backgammon-rules.ts report        (merges the part files)
 *
 * Part files go to research/backgammon-rules/<experiment>-<part>.json.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { mulberry32, type Rng } from "../src/core/rng";
import type { PlayerId } from "../src/core/game";
import {
  applyMove,
  gameResult,
  initialState,
  isRace,
  legalMovesInfo,
  moveNotation,
  ownAt,
  pipCount,
  rollDice,
  type BackgammonMove,
  type BackgammonState,
} from "../src/games/backgammon/engine";
import { STANDARD } from "../src/games/backgammon/options";
import { rollerWins, type NetWeights } from "../src/games/backgammon/net";
import WEIGHTS from "../src/games/backgammon/weights.json";

const W = WEIGHTS as NetWeights;
const OUT_DIR = "research/backgammon-rules";

const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = new Map<string, string>();
for (let i = 1; i < argv.length; i += 2) opt.set(argv[i].replace(/^--/, ""), argv[i + 1]);
const num = (k: string, d: number) => Number(opt.get(k) ?? d);
const part = num("part", 0);
const parts = num("parts", 1);

// ---------- the rollout player ----------

/** Our win chance after making `m` (the opponent is then to roll). */
function valueAfter(s: BackgammonState, m: BackgammonMove): number {
  const after = applyMove(s, m);
  const r = gameResult(after);
  if (r) return r.winner === s.toMove ? 1 : 0;
  return 1 - rollerWins(W, after);
}

function bestMove(s: BackgammonState, moves = legalMovesInfo(s).moves): BackgammonMove {
  let best = moves[0];
  let bestV = -1;
  if (moves.length === 1) return best;
  for (const m of moves) {
    const v = valueAfter(s, m);
    if (v > bestV) {
      bestV = v;
      best = m;
    }
  }
  return best;
}

interface Outcome {
  winner: PlayerId;
  points: number;
}

/** Plays `s` out to the end with the network on both sides; dice from `dice`. */
function playOut(s: BackgammonState, dice: Rng): Outcome {
  let st = s;
  for (;;) {
    const r = gameResult(st);
    if (r) {
      if (r.winner === null) return { winner: 0, points: 0 };
      const pts = r.ruleId === "win.gammon" ? (r.reason.includes("backgammon") ? 3 : 2) : 1;
      return { winner: r.winner as PlayerId, points: pts };
    }
    if (!st.dice) st = { ...st, dice: rollDice(dice) };
    st = applyMove(st, bestMove(st));
  }
}

/**
 * Rolls out each play from `s` with the same dice for every play (common
 * random numbers), so differences come from the plays, not luck.
 */
function rollout(s: BackgammonState, plays: BackgammonMove[], games: number, seed: number) {
  const me = s.toMove;
  return plays.map((m) => {
    const after = applyMove(s, m);
    let wins = 0;
    let points = 0;
    for (let g = 0; g < games; g++) {
      const o = playOut(after, mulberry32(seed + g * 7919));
      if (o.winner === me) {
        wins++;
        points += o.points;
      } else points -= o.points;
    }
    return { play: moveNotation(m), winPct: (100 * wins) / games, ppg: points / games };
  });
}

function save(name: string, data: unknown) {
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(`${OUT_DIR}/${name}-${part}.json`, JSON.stringify(data, null, 1));
}

// ---------- 1. shots: exact count, no bot ----------

/** Rolls (of 36) that hit a blot `d` pips away on an otherwise open board. */
function shotsAt(d: number): number {
  let n = 0;
  for (let a = 1; a <= 6; a++)
    for (let b = 1; b <= 6; b++) {
      const reach = a === b ? [a, 2 * a, 3 * a, 4 * a] : [a, b, a + b];
      if (reach.includes(d)) n++;
    }
  return n;
}

// ---------- 2. opening rolls ----------

function openings() {
  const games = num("games", 2000);
  const top = num("top", 4);
  const rolls: number[][] = [];
  for (let a = 2; a <= 6; a++) for (let b = 1; b < a; b++) rolls.push([a, b]);
  // Plays people argue about, rolled out even if the network ranks them low.
  const named: Record<string, string[]> = {
    "2-1": ["13/11 6/5*", "13/11 6/5", "24/23 13/11"],
    "4-1": ["24/23 13/9", "13/9 6/5"],
    "5-1": ["24/23 13/8", "13/8 6/5"],
  };
  const out: unknown[] = [];
  rolls.forEach((dice, i) => {
    if (i % parts !== part) return;
    const s = initialState(STANDARD, 0, dice);
    const moves = legalMovesInfo(s).moves;
    const ranked = moves.map((m) => ({ m, v: valueAfter(s, m) })).sort((x, y) => y.v - x.v);
    const pick = ranked.slice(0, top).map((x) => x.m);
    for (const want of named[`${dice[0]}-${dice[1]}`] ?? []) {
      const m = moves.find((x) => moveNotation(x) === want);
      if (m && !pick.includes(m)) pick.push(m);
    }
    const t = Date.now();
    const res = rollout(s, pick, games, 1000 + i * 100003);
    console.log(`${dice.join("-")}: ${res.map((r) => `${r.play} ${r.winPct.toFixed(1)}%`).join(", ")} (${((Date.now() - t) / 1000).toFixed(0)}s)`);
    out.push({ roll: `${dice[0]}-${dice[1]}`, games, plays: res });
  });
  save("openings", out);
}

// ---------- 3. when in doubt, hit ----------

/** Positions from network self-play where the mover can choose to hit or not. */
function hitPositions(count: number, seed: number): BackgammonState[] {
  const out: BackgammonState[] = [];
  const rng = mulberry32(seed);
  let g = 0;
  while (out.length < count) {
    const dice = mulberry32(seed * 31 + g++);
    let s = initialState(STANDARD, 0, null);
    const candidates: BackgammonState[] = [];
    while (!gameResult(s)) {
      s = { ...s, dice: rollDice(dice) };
      const moves = legalMovesInfo(s).moves;
      const hits = moves.filter((m) => m.steps.some((x) => x.hit));
      if (hits.length > 0 && hits.length < moves.length) candidates.push(s);
      s = applyMove(s, bestMove(s, moves));
    }
    // One position per game, so a single long game can't dominate.
    if (candidates.length) out.push(candidates[Math.floor(rng() * candidates.length)]);
  }
  return out;
}

/** Points the opponent holds in their home board (where a hit checker must re-enter). */
function foeBoard(s: BackgammonState): number {
  const foe = (1 - s.toMove) as PlayerId;
  let n = 0;
  for (let k = 1; k <= 6; k++) {
    const v = s.points[foe === 0 ? k : 25 - k];
    if ((foe === 0 ? v : -v) >= 2) n++;
  }
  return n;
}

function hits() {
  const total = num("positions", 300);
  const games = num("games", 300);
  const all = hitPositions(total, 4242);
  const out: unknown[] = [];
  all.forEach((s, i) => {
    if (i % parts !== part) return;
    const moves = legalMovesInfo(s).moves;
    const hitBest = bestMove(s, moves.filter((m) => m.steps.some((x) => x.hit)));
    const quietBest = bestMove(s, moves.filter((m) => !m.steps.some((x) => x.hit)));
    const netPick = bestMove(s, moves);
    const [h, q] = rollout(s, [hitBest, quietBest], games, 50000 + i * 7);
    out.push({
      ply: s.ply,
      dice: s.dice,
      foeBoard: foeBoard(s),
      pipLead: pipCount(s, (1 - s.toMove) as PlayerId) - pipCount(s, s.toMove),
      hit: h,
      quiet: q,
      netHits: netPick === hitBest,
    });
    if (out.length % 10 === 0) console.log(`part ${part}: ${out.length} positions`);
  });
  save("hits", out);
}

// ---------- 4. the race ----------

/**
 * Races with a fair spread of leads. Positions reached in play are skewed (a
 * side that broke contact early is usually far ahead), so instead we take one
 * side's checkers from many self-play races and pair them at random with
 * another side of similar length with the same number of checkers
 * already borne off. Each pairing is played out several times.
 */
function racePairs() {
  const pairs = num("pairs", 4000);
  const games = num("games", 20);
  // Collect one-sided race layouts: own point counts 1..12 plus checkers off.
  const sides: Array<{ pts: number[]; off: number; pips: number }> = [];
  const rng = mulberry32(777);
  for (let g = 0; sides.length < 3000; g++) {
    const dice = mulberry32(300000 + g);
    let s = initialState(STANDARD, 0, null);
    while (!gameResult(s) && !isRace(s)) {
      s = { ...s, dice: rollDice(dice) };
      s = applyMove(s, bestMove(s));
    }
    if (gameResult(s)) continue;
    for (const p of [0, 1] as PlayerId[]) {
      const pts = Array.from({ length: 13 }, (_, k) => (k === 0 ? 0 : Math.max(0, p === 0 ? s.points[k] : -s.points[25 - k])));
      const onBoard = pts.reduce((a, b) => a + b, 0);
      if (onBoard + s.off[p] !== 15) continue; // a checker beyond point 12
      const pips = pts.reduce((a, c, k) => a + c * k, 0);
      if (pips >= 30) sides.push({ pts, off: s.off[p], pips });
    }
  }
  const out: Array<[number, number, number]> = []; // [roller pips, other pips, roller win share]
  for (let i = 0; i < pairs; i++) {
    const a = sides[Math.floor(rng() * sides.length)];
    let b = sides[Math.floor(rng() * sides.length)];
    // Same number of checkers left, so the pip count is a fair measure of the race.
    for (let t = 0; t < 500 && (b.off !== a.off || Math.abs(b.pips - a.pips) > 0.25 * a.pips); t++) b = sides[Math.floor(rng() * sides.length)];
    if (b.off !== a.off) continue;
    if (i % parts !== part) continue;
    const points = new Array(26).fill(0);
    for (let k = 1; k <= 12; k++) {
      points[k] += a.pts[k]; // roller is Dark
      points[25 - k] -= b.pts[k];
    }
    const s: BackgammonState = { options: STANDARD, points, bar: [0, 0], off: [a.off, b.off], toMove: 0, dice: null, ply: 100 };
    let won = 0;
    for (let g = 0; g < games; g++) if (playOut(s, mulberry32(i * 1000 + g)).winner === 0) won++;
    out.push([a.pips, b.pips, won / games]);
  }
  save("racepairs", out);
}

// ---------- report ----------

function load<T>(name: string): T[] {
  const files = readdirSync(OUT_DIR).filter((f) => f.startsWith(name + "-") && f.endsWith(".json"));
  return files.flatMap((f) => JSON.parse(readFileSync(`${OUT_DIR}/${f}`, "utf8")) as T[]);
}

function report() {
  const lines: string[] = ["# Backgammon rules of thumb, checked by our bots", ""];

  lines.push("## Shots at a blot (exact, open board)", "", "| Distance | Rolls of 36 | Chance |", "|---|---|---|");
  for (let d = 1; d <= 24; d++) {
    const n = shotsAt(d);
    if (n) lines.push(`| ${d} | ${n} | ${((100 * n) / 36).toFixed(0)}% |`);
  }

  type Op = { roll: string; games: number; plays: Array<{ play: string; winPct: number; ppg: number }> };
  const ops = load<Op>("openings").sort((a, b) => Math.max(...b.plays.map((p) => p.winPct)) - Math.max(...a.plays.map((p) => p.winPct)));
  if (ops.length) {
    lines.push("", `## Opening rolls (${ops[0].games} rollouts per play, mover's win chance)`, "", "| Roll | Plays (win %, points per game) |", "|---|---|");
    for (const o of ops) {
      const ps = [...o.plays].sort((a, b) => b.winPct - a.winPct).map((p) => `${p.play} ${p.winPct.toFixed(1)}% (${p.ppg >= 0 ? "+" : ""}${p.ppg.toFixed(3)})`);
      lines.push(`| ${o.roll} | ${ps.join("; ")} |`);
    }
  }

  type Hit = { ply: number; foeBoard: number; pipLead: number; hit: { winPct: number; play: string }; quiet: { winPct: number; play: string }; netHits: boolean };
  const hs = load<Hit>("hits");
  if (hs.length) {
    const summary = (xs: Hit[]) => {
      const diff = xs.map((x) => x.hit.winPct - x.quiet.winPct);
      const better = diff.filter((d) => d > 2).length;
      const worse = diff.filter((d) => d < -2).length;
      const mean = diff.reduce((a, b) => a + b, 0) / Math.max(1, diff.length);
      return `${xs.length} | ${((100 * better) / xs.length).toFixed(0)}% | ${((100 * (xs.length - better - worse)) / xs.length).toFixed(0)}% | ${((100 * worse) / xs.length).toFixed(0)}% | ${mean >= 0 ? "+" : ""}${mean.toFixed(1)}`;
    };
    lines.push("", "## Hit or not (best hitting play vs best quiet play)", "", "| Positions | Count | Hit better (>2 pts) | Within 2 pts | Quiet better (>2 pts) | Mean gain from hitting |", "|---|---|---|---|---|---|");
    lines.push(`| All | ${summary(hs)} |`);
    lines.push(`| Opponent's board 0-2 points | ${summary(hs.filter((x) => x.foeBoard <= 2))} |`);
    lines.push(`| Opponent's board 3+ points | ${summary(hs.filter((x) => x.foeBoard >= 3))} |`);
    lines.push(`| First 20 turns | ${summary(hs.filter((x) => x.ply < 20))} |`);
    lines.push(`| After turn 20 | ${summary(hs.filter((x) => x.ply >= 20))} |`);
    // Regenerate the same positions (seeded) to sort them by what the hit costs.
    const byIndex: Hit[] = [];
    const files = readdirSync(OUT_DIR).filter((f) => /^hits-\d+\.json$/.test(f));
    for (const f of files) {
      const p = Number(f.match(/\d+/)![0]);
      (JSON.parse(readFileSync(`${OUT_DIR}/${f}`, "utf8")) as Hit[]).forEach((r, k) => (byIndex[p + files.length * k] = r));
    }
    const groups = new Map<string, Hit[]>();
    const put = (k: string, h: Hit) => groups.set(k, [...(groups.get(k) ?? []), h]);
    hitPositions(byIndex.length, 4242).forEach((s, i) => {
      const r = byIndex[i];
      const moves = legalMovesInfo(s).moves;
      const hm = moves.find((m) => moveNotation(m) === r.hit.play)!;
      const qm = moves.find((m) => moveNotation(m) === r.quiet.play)!;
      const me = s.toMove;
      const homeBlots = (x: BackgammonState) => [1, 2, 3, 4, 5, 6].filter((k) => ownAt(x, me, k) === 1).length;
      const extra = homeBlots(applyMove(s, hm)) > homeBlots(applyMove(s, qm));
      put(extra ? "Hit leaves an extra blot in your home board" : "Hit leaves no extra home-board blot", r);
      const at = hm.steps.find((x) => x.hit)!.to;
      put(at <= 6 ? "Hit in your home board (their checker had moved 1-6 pips)" : at <= 12 ? "Hit in your outer board" : "Hit in their half (their checker had travelled far)", r);
      put(r.pipLead > 15 ? "You lead the race by 15+ pips" : r.pipLead < -15 ? "You trail the race by 15+ pips" : "Race within 15 pips", r);
    });
    for (const [k, xs] of groups) lines.push(`| ${k} | ${summary(xs)} |`);
    const worst = [...hs].sort((a, b) => a.hit.winPct - a.quiet.winPct - (b.hit.winPct - b.quiet.winPct)).slice(0, 5);
    lines.push("", "Biggest cases where not hitting was better:", "");
    for (const w of worst) lines.push(`- ply ${w.ply}, opp board ${w.foeBoard}: quiet ${w.quiet.play} ${w.quiet.winPct.toFixed(1)}% vs hit ${w.hit.play} ${w.hit.winPct.toFixed(1)}%`);
  }

  const rs = load<[number, number, number]>("racepairs");
  if (rs.length) {
    lines.push("", `## Race (${rs.length} random race pairings, player on roll)`, "", "| Roller's pips | Roller's lead | Pairings | Roller won |", "|---|---|---|---|");
    const lens: Array<[number, number]> = [[30, 70], [70, 110], [110, 200]];
    const leads: Array<[number, number, string]> = [[-99, -0.15, "behind 15%+"], [-0.15, -0.10, "behind 10-15%"], [-0.10, -0.05, "behind 5-10%"], [-0.05, 0, "behind 0-5%"], [0, 0.05, "ahead 0-5%"], [0.05, 0.10, "ahead 5-10%"], [0.10, 0.15, "ahead 10-15%"], [0.15, 99, "ahead 15%+"]];
    const share = (xs: Array<[number, number, number]>) => ((100 * xs.reduce((s, x) => s + x[2], 0)) / xs.length).toFixed(0);
    for (const [lo, hi] of lens) {
      for (const [a, b, label] of leads) {
        const xs = rs.filter(([p, o]) => p >= lo && p < hi && (o - p) / p >= a && (o - p) / p < b);
        if (xs.length >= 30) lines.push(`| ${lo}-${hi} | ${label} | ${xs.length} | ${share(xs)}% |`);
      }
    }
    lines.push("", "Even races (lead within 2 pips):", "");
    for (const [lo, hi] of lens) {
      const xs = rs.filter(([p, o]) => p >= lo && p < hi && Math.abs(o - p) <= 2);
      if (xs.length >= 30) lines.push(`- ${lo}-${hi} pips: roller won ${share(xs)}% of ${xs.length}`);
    }
  }
  writeFileSync(`${OUT_DIR}/report.md`, lines.join("\n") + "\n");
  console.log(lines.join("\n"));
}

if (cmd === "shots") for (let d = 1; d <= 24; d++) console.log(d, shotsAt(d));
else if (cmd === "openings") openings();
else if (cmd === "hits") hits();
else if (cmd === "racepairs") racePairs();
else if (cmd === "report") report();
else throw new Error("Use: shots | openings | hits | racepairs | report");
