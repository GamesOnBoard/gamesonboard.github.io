import { BOT_NOTES } from "../games/bot-notes";
import { botSvg, type Mood } from "../bots";
import { animateBoard, settleBoard, snapshot } from "./motion";
import { mountShell } from "./shell";
import { track } from "../analytics";
import { formatTries, keyButtonLabel, nextKeyStep, parseDeepLink, plural, sideWins } from "./links";
import { branchId, branchSeed, decisionFor } from "../../../src/core/branch";
import type { GameAdapter, ViewerReplay } from "./types";
import { sectionForTag, SOURCE_USE_LABEL, type GuideSection } from "../../../src/core/guide";
import { mountAiCommentary, type AiCard, type AiMove } from "../ai/commentary-ui";

/**
 * The shared replay viewer: a felt table with the board in the middle, the two
 * bots above and below it, a commentary card beside it and the rules in a
 * right-side drawer. Each game plugs in through a GameAdapter.
 */
export function startViewer<O, S, R extends ViewerReplay<O>>(game: GameAdapter<O, S, R>): void {
mountShell(game.title);
document.documentElement.style.setProperty("--aspect", String(game.aspect));
document.body.dataset.game = game.id;
const PRESETS = game.presets;
const SWITCHES = game.switches;
const PLAYER_NAMES = game.playerNames;
type Replay = R;
type GameState = S;
type Options = O;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Count a reader action for this game, e.g. "play/checkers" (once per page view). */
const count = (action: string, label: string) => track(`${action}/${game.id}`, `${label}: ${game.title}`);

interface View {
  presetId: string;
  options: Options;
  replays: Replay[];
  replay: Replay | null;
  positions: GameState[];
  step: number; // number of moves applied, 0..moves.length
  timer: number | null;
  thinkToken: number;
  /** A what-if line being shown instead of the recorded game, or null. */
  line: Line | null;
}

/** A what-if line: the recorded game with one or more moves replaced by the visitor's picks. */
interface Line {
  /** The recorded game it branches from. */
  base: Replay;
  /** Picks in order: move index, the visitor's move, and the move it replaced. */
  tries: Array<{ at: number; notation: string; played: string; player: number }>;
  /** The bots are still playing it out. */
  pending: boolean;
  worker: Worker | null;
}

const view: View = {
  presetId: PRESETS[0].id,
  options: PRESETS[0].options,
  replays: [],
  replay: null,
  positions: [],
  step: 0,
  timer: null,
  thinkToken: 0,
  line: null,
};

/** Finished what-if lines by id, so a pick made before shows again at once. */
const lineCache = new Map<string, Replay>();

const bundleCache = new Map<string, Replay[]>();

// Live AI commentary, for games that offer it. Nothing loads until the visitor opts in.
type Packet = Replay["moves"][number]["packet"];
const aiCard: AiCard<Packet> | null = game.ai ? mountAiCommentary(game.ai, PLAYER_NAMES, count) : null;
/** How many moves ahead the model writes while you watch. */
const AI_LOOKAHEAD = 2;

function aiMove(r: Replay, step: number): AiMove<Packet> | null {
  const m = r.moves[step - 1];
  if (!m) return null;
  const key = `${r.id}:${step}`;
  return { key, packet: m.packet, text: m.text, tags: game.strategyTags(m.packet) };
}

async function loadBundle(presetId: string): Promise<Replay[]> {
  if (bundleCache.has(presetId)) return bundleCache.get(presetId)!;
  try {
    const res = await fetch(`./replays/${game.id}/${presetId}.json`);
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { replays: Replay[] };
    bundleCache.set(presetId, data.replays);
    return data.replays;
  } catch {
    return [];
  }
}

// ---------- presets and switches ----------

function renderPresets() {
  const box = $("presets");
  box.innerHTML = "";
  for (const p of PRESETS) {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "tab");
    b.textContent = game.presetLabels[p.id] ?? p.name;
    b.title = p.name;
    b.className = p.id === view.presetId ? "active" : "";
    b.setAttribute("aria-selected", String(p.id === view.presetId));
    b.onclick = () => {
      if (p.id !== view.presetId) count(`rule-set-${p.id}`, `Rule set ${p.name}`);
      selectPreset(p.id);
    };
    box.appendChild(b);
  }
  const preset = PRESETS.find((p) => p.id === view.presetId);
  $("preset-desc").textContent = preset ? preset.description : "House rules: your own mix of switches.";
}

function renderSwitches() {
  const box = $("switches");
  box.innerHTML = "";
  for (const s of SWITCHES) {
    const row = document.createElement("label");
    row.className = "switch";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.dataset.key = String(s.key);
    input.checked = game.switchOn(view.options, s.key);
    row.innerHTML = `<span class="toggle" aria-hidden="true"></span><span class="switch-name"></span><span class="switch-note"></span>`;
    row.prepend(input);
    row.querySelector(".switch-name")!.textContent = s.label;
    row.querySelector(".switch-note")!.textContent = s.changes;
    box.appendChild(row);
  }
}

function optionsFromSwitches(): Options {
  let o: Options = { ...view.options };
  for (const input of $("switches").querySelectorAll<HTMLInputElement>("input")) {
    o = game.withSwitch(o, input.dataset.key as keyof Options, input.checked);
  }
  return o;
}

async function selectPreset(id: string) {
  const preset = PRESETS.find((p) => p.id === id)!;
  view.presetId = id;
  view.options = preset.options;
  renderPresets();
  renderSwitches();
  renderRules();
  view.replays = await loadBundle(id);
  renderGameSelect();
  selectReplay(view.replays[0] ?? null);
}

// ---------- in-browser custom simulation ----------

function runCustom() {
  const options = optionsFromSwitches();
  const button = $<HTMLButtonElement>("custom-run");
  const status = $("custom-status");
  button.disabled = true;
  count("house-rules", "Played house rules");
  status.textContent = "The bots are playing…";
  const worker = game.makeWorker();
  worker.onmessage = (e: MessageEvent) => {
    const msg = e.data as { type: "progress"; ply: number } | { type: "done"; replay: Replay };
    if (msg.type === "progress") {
      status.textContent = `The bots are playing… move ${msg.ply}`;
      return;
    }
    worker.terminate();
    button.disabled = false;
    status.textContent = "Ready. The new game is on the board.";
    setDrawer(false);
    view.presetId = "custom";
    view.options = options;
    view.replays = [msg.replay, ...view.replays.filter((r) => r.presetId === "custom")];
    renderPresets();
    renderRules();
    renderGameSelect();
    selectReplay(msg.replay);
  };
  worker.onerror = () => {
    worker.terminate();
    button.disabled = false;
    status.textContent = "Something went wrong while simulating.";
  };
  worker.postMessage({ options, seed: Math.floor(Math.random() * 1e9) });
}

// ---------- game selection ----------

function describeResult(r: Replay): string {
  if (r.result.winner === null) return `Draw: ${r.result.reason}`;
  const side = r.players[r.result.winner].side;
  return `${sideWins(side)}: ${r.result.reason}`;
}

/** "Expert bot vs Club bot", or "2 Expert bots, 2 Club bots" for more than two players. */
function matchup(r: Replay): string {
  const names = (game.seats ? game.seats(r.options) : [0, 1]).map((p) => r.players[p].bot.name);
  if (names.length === 2) return `${names[0]} vs ${names[1]}`;
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts].map(([n, k]) => (k > 1 ? `${k} ${n}s` : `1 ${n}`)).join(", ");
}

function renderGameSelect() {
  const sel = $<HTMLSelectElement>("game-select");
  sel.innerHTML = "";
  if (view.replays.length === 0) {
    const opt = document.createElement("option");
    opt.textContent = "No prepared games for these rules yet";
    sel.appendChild(opt);
    sel.disabled = true;
    return;
  }
  sel.disabled = false;
  view.replays.forEach((r, i) => {
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = `Game ${i + 1}: ${matchup(r)}`;
    sel.appendChild(opt);
  });
  sel.onchange = () => selectReplay(view.replays[Number(sel.value)]);
}

function selectReplay(r: Replay | null, keepLine = false) {
  stop();
  if (!keepLine) endLine();
  view.replay = r;
  view.positions = [];
  view.step = 0;
  if (r) {
    let s = game.initial(r, r.options);
    view.positions.push(s);
    r.moves.forEach((m, i) => {
      s = game.apply(s, m, i, r);
      view.positions.push(s);
    });
    renderMeta();
  } else {
    view.positions = [game.initial(null, view.options)];
    $("game-meta").textContent = "";
  }
  buildSeats(r?.options ?? view.options);
  for (const p of seats) {
    $(`name-${p}`).textContent = r ? r.players[p].bot.name : "Bot";
    $(`level-${p}`).textContent = `plays ${PLAYER_NAMES[p]}`;
  }
  renderMoveList();
  $<HTMLInputElement>("scrub").max = String(r ? r.moves.length : 0);
  renderLineBar();
  show(0);
}

function renderMeta() {
  const r = view.replay;
  if (!r) return;
  $("game-meta").textContent = view.line?.pending
    ? `${plural(r.moves.length, "move")} so far · the bots are playing on…`
    : `${plural(r.moves.length, "move")} · ${describeResult(r)} · ${plural(r.keyMoments.length, "key moment")}`;
}

// ---------- what-if lines ----------

const pending = () => view.line?.pending === true;

function endLine() {
  view.line?.worker?.terminate();
  view.line = null;
}

/** Shows a what-if line (finished or still being played) in place of the recorded game. */
function showLine(line: Line, r: Replay) {
  const old = view.line;
  if (old && old !== line) old.worker?.terminate();
  view.line = line;
  selectReplay(r, true);
}

/** The recorded game with these picks applied, if every line is finished. */
function replayFor(base: Replay, tries: Line["tries"]): Replay | null {
  let r: Replay | undefined = base;
  for (const t of tries) {
    r = lineCache.get(branchId(r.id, t.at, t.notation));
    if (!r) return null;
  }
  return r;
}

/** Which earlier line (or the recorded game) a line came from. */
const parentOf = (line: Line) => replayFor(line.base, line.tries.slice(0, -1));

/**
 * The game a pick at move `at` branches from: the shortest one with the same
 * moves before `at`, so a pick gets the same line however you reached it.
 */
function branchSource(at: number): Replay | null {
  const r = view.replay;
  if (!view.line) return r;
  return replayFor(view.line.base, view.line.tries.filter((t) => t.at < at)) ?? r;
}

/**
 * Replace move index `at` of the game on the board with `notation`, one of the
 * moves its bot considered, and let the same bots play on. Moves stream in
 * from the worker; resolves once the line is finished (false if refused).
 */
function startWhatIf(at: number, notation: string, autoplay: boolean): Promise<boolean> {
  const from = branchSource(at);
  if (!from) return Promise.resolve(false);
  const p = from.moves[at]?.packet;
  if (!p || p.legalMoveCount < 2 || !p.candidates.some((c) => c.notation === notation)) return Promise.resolve(false);
  const prev = view.line;
  // Picking the recorded move again at the latest pick means: go back.
  const last = prev?.tries[prev.tries.length - 1];
  if (prev && last && last.at === at && notation === last.played) {
    const tries = prev.tries.slice(0, -1);
    const parent = parentOf(prev);
    if (tries.length === 0 || !parent) selectReplay(prev.base);
    else showLine({ base: prev.base, tries, pending: false, worker: null }, parent);
    show(at + 1, true);
    return Promise.resolve(true);
  }
  if (notation === p.notation) return Promise.resolve(false);
  if (autoplay) count("what-if", "Tried a what-if move");
  const base = prev ? prev.base : from;
  const tries = [...(prev ? prev.tries.filter((t) => t.at < at) : []), { at, notation, played: p.notation, player: p.player }];
  const id = branchId(from.id, at, notation);
  const done = lineCache.get(id);
  if (done) {
    showLine({ base, tries, pending: false, worker: null }, done);
    if (autoplay) {
      show(at + 1, true);
      startTimer();
    } else show(at + 1);
    return Promise.resolve(true);
  }

  const r: Replay = {
    ...from,
    id,
    moves: from.moves.slice(0, at),
    result: { winner: null, ruleId: "", reason: "still being played" } as Replay["result"],
    keyMoments: from.keyMoments.filter((k) => k < at),
  };
  const worker = game.makeWorker();
  const line: Line = { base, tries, pending: true, worker };
  showLine(line, r);
  show(at);
  if (autoplay) showThinking(p.player);
  return new Promise((resolve) => {
    worker.onmessage = (e: MessageEvent) => {
      if (view.line !== line) return;
      const msg = e.data as { type: "move"; move: Replay["moves"][number]; index: number } | { type: "done"; replay: Replay };
      if (msg.type === "move") {
        const i = r.moves.length;
        r.moves.push(msg.move);
        view.positions.push(game.apply(view.positions[i], msg.move, i, r));
        if (msg.move.packet.keyMoment) r.keyMoments.push(msg.move.packet.ply);
        appendMoveItem(i);
        $<HTMLInputElement>("scrub").max = String(r.moves.length);
        renderCount();
        renderMeta();
        renderKeyButton();
        if (i === at && autoplay) {
          show(at + 1, true);
          startTimer();
        }
        return;
      }
      worker.terminate();
      line.worker = null;
      line.pending = false;
      r.result = msg.replay.result;
      lineCache.set(id, r);
      renderMeta();
      renderLineBar();
      // Refresh the card if it is showing the last move, so it says how the game ended.
      if (view.step === r.moves.length) show(view.step);
      resolve(true);
    };
    worker.onerror = () => {
      worker.terminate();
      line.worker = null;
      line.pending = false;
      $("game-meta").textContent = "Something went wrong while the bots played this line.";
      resolve(false);
    };
    worker.postMessage({ type: "branch", replay: from, at, notation, seed: branchSeed(from.id, at, notation) });
  });
}

/** How the recorded game ended, next to the end of a what-if line. */
function realGameNote(base: Replay, r: Replay): string {
  const res = base.result.winner === null ? "a draw" : `a win for ${base.players[base.result.winner].side}`;
  const n = plural(base.moves.length, "move");
  return base.result.winner === r.result.winner
    ? ` Same result as the real game (${res} in ${n}).`
    : ` The real game ended differently: ${res} in ${n}.`;
}

function renderLineBar() {
  const line = view.line;
  const bar = $("whatif-bar");
  bar.hidden = !line;
  if (!line) return;
  const t = line.tries[line.tries.length - 1];
  const mover = PLAYER_NAMES[t.player];
  const more = line.tries.length > 1 ? ` (${line.tries.length} changes from the real game)` : "";
  $("whatif-text").textContent = `At move ${t.at + 1}, ${mover} plays ${t.notation} instead of ${t.played}${more}. The bots play on from there, thinking a little less than in the recorded game.`;
}

$("whatif-back").onclick = () => {
  const line = view.line;
  if (!line) return;
  const at = line.tries[0].at;
  selectReplay(line.base);
  show(at + 1);
};

// ---------- the table: board and bots ----------

let shownStep = -1;
function renderBoard(animate: boolean) {
  const s = view.positions[view.step];
  // Glide pieces only for a single step forward; jumps and rewinds just redraw.
  const glide = animate && !reducedMotion && view.step === shownStep + 1;
  const before = glide ? snapshot($("board")) : null;
  const jumped = !glide && !reducedMotion && shownStep >= 0 && Math.abs(view.step - shownStep) > 1;
  shownStep = view.step;
  game.renderBoard($("board"), {
    state: s,
    prev: view.step > 0 ? view.positions[view.step - 1] : null,
    replay: view.replay,
    step: view.step,
    animate,
    reducedMotion,
  });
  if (before) animateBoard($("board"), before);
  else if (jumped) settleBoard($("board"));
  for (const p of seats) $(`left-${p}`).textContent = game.piecesLabel(s, p);
}

/** Seats of the players in the current game, and where each one sits. */
let seats: number[] = [0, 1];
const sideOf = (p: number) => (game.seatSide ? game.seatSide(p) : p === 1 ? "top" : "bottom");

function buildSeats(o: Options) {
  const next = game.seats ? game.seats(o) : [0, 1];
  if (next.join() === seats.join() && $("seats-top").childElementCount + $("seats-bottom").childElementCount > 0) return;
  seats = next;
  $("seats-top").innerHTML = "";
  $("seats-bottom").innerHTML = "";
  for (const p of seats) {
    const seat = document.createElement("div");
    seat.className = "seat";
    seat.id = `seat-${p}`;
    seat.innerHTML = `<div class="bot" id="bot-${p}" aria-hidden="true"></div>
      <div class="plate"><strong id="name-${p}"></strong><span id="level-${p}" class="level"></span></div>
      <span class="pieces-left" id="left-${p}"></span>`;
    $(sideOf(p) === "top" ? "seats-top" : "seats-bottom").appendChild(seat);
  }
  document.querySelector(".table")!.classList.toggle("many-seats", seats.length > 2);
}

/** Each bot's latest estimate of its own chance to win, up to the current step. */
function ownEstimate(player: number): number {
  const r = view.replay;
  if (!r) return 50;
  for (let i = view.step - 1; i >= 0; i--) {
    const p = r.moves[i].packet;
    if (p.player === player) return p.winPct;
  }
  return 50;
}

function moodFor(player: number): Mood {
  const r = view.replay;
  if (r && view.step === r.moves.length && r.moves.length > 0 && !pending()) {
    if (r.result.winner === null) return "neutral";
    return r.result.winner === player ? "win" : "sad";
  }
  const est = ownEstimate(player);
  const fair = 100 / seats.length;
  if (est >= fair + 15) return "happy";
  if (est <= fair - 15) return "worried";
  return "neutral";
}

/** The player whose move is shown (or who moves first at the start). */
function currentMover(): number {
  const r = view.replay;
  if (!r || view.step === 0) return game.firstMover(r, r?.options ?? view.options);
  return r.moves[view.step - 1].packet.player;
}

function renderBots(thinker: number | null) {
  const speaker = thinker ?? currentMover();
  for (const p of seats) {
    $(`bot-${p}`).innerHTML = botSvg(game.botLook ? game.botLook(p) : p, thinker === p ? "neutral" : moodFor(p), thinker === p);
    $(`seat-${p}`).classList.toggle("active", speaker === p);
  }
}

// ---------- the thought bubble ----------

function placeBubble(player: number) {
  const bubble = $("bubble");
  bubble.classList.toggle("from-top", sideOf(player) === "top");
  bubble.classList.toggle("from-bottom", sideOf(player) !== "top");
}

function renderBubble(animate: boolean) {
  const r = view.replay;
  const mover = currentMover();
  placeBubble(mover);
  $("thinking").hidden = true;
  const body = $("bubble-body");
  body.hidden = false;
  if (animate && !reducedMotion) {
    body.classList.remove("pop");
    void body.offsetWidth;
    body.classList.add("pop");
  }
  const rules = game.rules(r?.options ?? view.options);
  const ruleBox = $("why-rules");
  const tagBox = $("tags");
  const optBox = $("options");
  ruleBox.innerHTML = "";
  tagBox.innerHTML = "";
  optBox.innerHTML = "";
  $("bubble-key").hidden = true;

  let ruleCount = 0;
  const shown = new Set<string>();
  const addRule = (id: string) => {
    const rule = rules.find((x) => x.id === id);
    if (!rule || shown.has(id)) return;
    shown.add(id);
    const d = document.createElement("div");
    d.className = "rule-item";
    d.innerHTML = `<strong></strong><p></p>`;
    d.querySelector("strong")!.textContent = rule.title;
    d.querySelector("p")!.textContent = rule.summary;
    ruleBox.appendChild(d);
    $("rules-count").textContent = String(++ruleCount);
  };

  if (!r || view.step === 0) {
    const start = game.startText(r, r?.options ?? view.options);
    $("bubble-who").textContent = r ? `${r.players[mover].bot.name} · ${PLAYER_NAMES[mover]}` : "";
    const picks = !game.recordedOnly && r?.moves.some((m) => m.packet.legalMoveCount > 1 && m.packet.candidates.length > 1);
    const tip = picks ? " At a key moment, pick a different move from the list and the bots play it out, so you can see where it leads." : "";
    $("what").textContent = r ? start.what + tip : "No game loaded. Open House rules to start one.";
    $("why").textContent = start.why;
    $("insight").textContent = "";
    for (const id of start.ruleIds) addRule(id);
    $("smart").textContent = "";
    $("guide-links").innerHTML = "";
    $("part-strategy").hidden = true;
    aiCard?.show(null, r ? [1, 2].map((i) => aiMove(r, i)).filter((x) => x !== null) : [], "");
    return;
  }

  const m = r.moves[view.step - 1];
  const p = m.packet;
  const line = view.line;
  const last = view.step === r.moves.length && !pending();
  const of = pending() ? "" : ` of ${r.moves.length}`;
  $("bubble-who").textContent = `${r.players[p.player].bot.name} (${PLAYER_NAMES[p.player]}) · move ${view.step}${of}`;
  let suffix = last ? ` Game over: ${describeResult(r)}.` : "";
  if (last && line) suffix += realGameNote(line.base, r);
  const pick = line?.tries.find((t) => t.at === view.step - 1);
  $("what").textContent = (pick ? `Your pick instead of ${pick.played}: ` : "") + m.text.what + suffix;
  if (aiCard) {
    const ahead: AiMove<Packet>[] = [];
    for (let i = 1; i <= AI_LOOKAHEAD; i++) {
      const next = aiMove(r, view.step + i);
      if (next) ahead.push(next);
    }
    aiCard.show(aiMove(r, view.step), ahead, suffix);
  }
  $("insight").textContent = m.text.insight ?? "";
  $("bubble-key").hidden = !p.keyMoment;
  $("why").textContent = m.text.why;
  for (const id of p.ruleIds) addRule(id);
  if (last) addRule(r.result.ruleId);

  $("part-strategy").hidden = false;
  for (const t of game.strategyTags(p)) {
    const span = document.createElement("span");
    span.className = `tag tag-${t.id}`;
    span.innerHTML = `<b></b><span></span>`;
    span.querySelector("b")!.textContent = t.label;
    span.querySelector("span")!.textContent = t.detail;
    tagBox.appendChild(span);
  }
  renderGuideLinks(game.strategyTags(p).map((t) => t.label));
  $("smart").textContent = m.text.smart ?? "";
  renderOptions(r, view.step - 1, optBox);
}

/** The moves the bot considered; with what-if lines, each one can be played out. */
function renderOptions(r: Replay, at: number, box: HTMLElement) {
  const p = r.moves[at].packet;
  const canTry = !game.recordedOnly && p.legalMoveCount > 1 && p.candidates.length > 1;
  if (!canTry && p.keyMoment && !game.recordedOnly) {
    // A forced move: the real decision came earlier.
    const j = decisionFor(r.moves, at);
    if (j !== null) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "link-btn whatif-jump";
      b.textContent = `This move was forced. Try other choices at move ${j + 1}, the decision that led here`;
      b.onclick = () => (stop(), show(j + 1, true));
      box.appendChild(b);
    }
  }
  if (p.legalMoveCount < 2 || p.candidates.length < 2) return;
  const pick = view.line?.tries.find((t) => t.at === at);
  const h = document.createElement("div");
  h.className = "options-title";
  h.textContent = !canTry
    ? "Moves considered, with estimated chance to win"
    : p.keyMoment || pick
      ? "What if? Pick another move and watch the bots play it out"
      : "Moves considered · pick one to see how it plays out";
  box.appendChild(h);
  const latest = view.line?.tries[view.line.tries.length - 1];
  const outcomes: Array<Replay | null> = p.candidates.map((c) => {
    if (c.notation === p.notation) return pending() ? null : r;
    if (pick && c.notation === pick.played) return view.line && latest === pick ? parentOf(view.line) : null;
    const src = branchSource(at);
    return src ? (lineCache.get(branchId(src.id, at, c.notation)) ?? null) : null;
  });
  const explored = outcomes.filter(Boolean).length > 1;
  p.candidates.forEach((c, i) => {
    const played = c.notation === p.notation;
    const real = pick !== undefined && c.notation === pick.played;
    const row = document.createElement(canTry ? "button" : "div") as HTMLElement;
    row.className = "opt" + (played ? " chosen" : "") + (canTry ? " opt-try" : "") + (real ? " real" : "");
    row.innerHTML = `<span class="opt-move"></span><span class="opt-bar"><i></i></span><span class="opt-pct"></span>`;
    const note = played ? (pick ? "Your pick" : "Played") : real ? "Real game" : "";
    row.querySelector(".opt-move")!.textContent = c.notation + (played && !pick ? " ✓" : "");
    (row.querySelector(".opt-bar i") as HTMLElement).style.width = `${c.winRate}%`;
    row.querySelector(".opt-pct")!.textContent = `${c.winRate}%`;
    const outcome = outcomes[i];
    const ending = explored && outcome ? outcome.result.winner : undefined;
    const said = ending === undefined ? "" : `${ending === null ? "Draw" : sideWins(r.players[ending].side)} after ${plural(outcome!.moves.length, "move")}`;
    // Why the bot passed this move over: an engine fact, not a guess (see src/core/why-not.ts).
    // On a what-if line the visitor's pick keeps the reason the bot passed it over.
    if (c.why && (!played || pick)) {
      const why = document.createElement("span");
      why.className = "opt-why";
      const above = p.candidates.slice(0, i).reverse().find((x) => x.notation !== p.notation);
      why.textContent = above?.why === c.why ? "Same reason." : c.why;
      row.appendChild(why);
    }
    if (said || (pick && note)) {
      const out = document.createElement("span");
      out.className = "opt-out";
      out.textContent = [pick ? note : "", said].filter(Boolean).join(" · ");
      row.appendChild(out);
    }
    if (canTry) {
      const b = row as HTMLButtonElement;
      b.type = "button";
      if (played) {
        b.disabled = true;
        b.title = pick ? "Your pick, now on the board" : "The move the bot played";
      } else {
        b.title = real ? "Go back to the line this move came from" : `Play ${c.notation} instead and let the bots play on`;
        b.onclick = () => {
          stop();
          void startWhatIf(at, c.notation, true);
        };
      }
    }
    box.appendChild(row);
  });
}

function showThinking(player: number) {
  placeBubble(player);
  $("bubble-body").hidden = true;
  $("thinking").hidden = false;
  renderBots(player);
}

// ---------- stepping ----------

function renderMeter() {
  const r = view.replay;
  const packet = r && view.step > 0 ? r.moves[view.step - 1].packet : null;
  let pcts: number[];
  if (seats.length === 2) {
    const first = packet ? packet.p0WinPct : 50;
    pcts = seats[0] === 0 ? [first, 100 - first] : [100 - first, first];
  } else {
    pcts = seats.map((p) => (packet?.winPcts ? packet.winPcts[p] : Math.round(100 / seats.length)));
  }
  const colors = seats.map((p, i) => (game.seatColor ? game.seatColor(p) : i === 0 ? "#2a2e33" : "var(--ivory-2)"));
  const track = $("meter-track");
  track.innerHTML = seats.map((_, i) => `<i style="width:${pcts[i]}%;background:${colors[i]}"></i>`).join("");
  const labels = $("meter-labels");
  if (seats.length === 2) {
    labels.innerHTML = `<span></span><span></span><span></span>`;
    const [a, b, c] = Array.from(labels.children) as HTMLElement[];
    a.textContent = `${PLAYER_NAMES[seats[0]]} ${pcts[0]}%`;
    b.innerHTML = `<button type="button" class="link-btn meter-how" title="How the bots work out these numbers"></button>`;
    const how = b.firstElementChild as HTMLButtonElement;
    how.textContent = `${game.meterLabel ?? "Bots' estimate"} · how?`;
    how.onclick = () => {
      setDrawer(true, "rules");
      $("bot-note-box").scrollIntoView({ block: "start" });
    };
    c.textContent = `${PLAYER_NAMES[seats[1]]} ${pcts[1]}%`;
  } else {
    labels.innerHTML = seats.map(() => `<span class="legend"><b></b><span></span></span>`).join("");
    seats.forEach((p, i) => {
      const el = labels.children[i] as HTMLElement;
      (el.querySelector("b") as HTMLElement).style.background = colors[i];
      el.querySelector("span")!.textContent = `${PLAYER_NAMES[p]} ${pcts[i]}%`;
    });
  }
}

function renderMoveList() {
  $("movelist").innerHTML = "";
  view.replay?.moves.forEach((_, i) => appendMoveItem(i));
}

function appendMoveItem(i: number) {
  const m = view.replay!.moves[i];
  const li = document.createElement("li");
  li.textContent = `${i + 1}. ${m.packet.notation}` + (m.packet.keyMoment ? " ★" : "");
  li.className = m.packet.player === 0 ? "mv-dark" : "mv-light";
  if (view.line && i >= view.line.tries[0].at) li.classList.add("mv-whatif");
  li.onclick = () => {
    stop();
    show(i + 1, true);
  };
  $("movelist").appendChild(li);
}

function show(step: number, animate = false) {
  view.thinkToken++;
  const max = view.replay ? view.replay.moves.length : 0;
  view.step = Number.isNaN(step) ? 0 : Math.max(0, Math.min(max, step));
  $<HTMLInputElement>("scrub").value = String(view.step);
  renderCount();
  renderBoard(animate);
  renderBots(null);
  renderBubble(animate);
  renderMeter();
  renderKeyButton();
  if (animate && max > 0 && view.step === max) count("finished", "Watched a game to the end");
  const list = $("movelist");
  const items = list.children;
  for (let i = 0; i < items.length; i++) items[i].classList.toggle("current", i === view.step - 1);
  // Scroll only the move list, never the page.
  const cur = items[view.step - 1] as HTMLElement | undefined;
  if (cur && (cur.offsetTop < list.scrollTop || cur.offsetTop > list.scrollTop + list.clientHeight - cur.offsetHeight)) {
    list.scrollTop = cur.offsetTop - list.clientHeight / 2;
  }
  updateHash();
}

/** Step forward one move, letting the mover "think" first. */
function stepForward(thinkMs: number) {
  const r = view.replay;
  if (!r || view.step >= r.moves.length) return;
  if (reducedMotion || thinkMs <= 0) return show(view.step + 1, true);
  const token = ++view.thinkToken;
  showThinking(r.moves[view.step].packet.player);
  window.setTimeout(() => {
    if (token === view.thinkToken) show(view.step + 1, true);
  }, thinkMs);
}

function play() {
  if (view.timer !== null) return stop();
  count("play", "Played a replay");
  if (view.replay && view.step >= view.replay.moves.length && !pending()) show(0);
  startTimer();
  stepForward(700);
}

function startTimer() {
  if (view.timer !== null) window.clearInterval(view.timer);
  $("btn-play").textContent = "⏸ Pause";
  view.timer = window.setInterval(() => {
    const r = view.replay;
    if (r && view.step >= r.moves.length && pending()) {
      // A what-if line is still being played: wait for the next move.
      const p = r.moves[view.step - 1]?.packet.player ?? 0;
      return showThinking(seats[(seats.indexOf(p) + 1) % seats.length]);
    }
    if (!r || view.step >= r.moves.length) return stop();
    stepForward(700);
  }, 2800);
}

function stop() {
  if (view.timer !== null) window.clearInterval(view.timer);
  view.timer = null;
  $("btn-play").textContent = "▶ Play";
}

function nextKeyMoment() {
  stop();
  const r = view.replay;
  if (!r) return;
  count("key-moment", "Jumped to a key moment");
  // With no key moment left, stay put (the button says so) rather than jumping to the end.
  const next = nextKeyStep(r.keyMoments, view.step);
  if (next !== null) show(next, true);
}

/** "12 / 69" beside the slider. */
function renderCount() {
  const max = view.replay ? view.replay.moves.length : 0;
  $("move-count").textContent = `${view.step} / ${max}`;
}

function renderKeyButton() {
  const btn = $<HTMLButtonElement>("btn-key");
  const keys = view.replay ? view.replay.keyMoments : [];
  btn.textContent = keyButtonLabel(keys, view.step);
  btn.disabled = nextKeyStep(keys, view.step) === null;
}

// ---------- rules section ----------

function renderRules() {
  const preset = PRESETS.find((p) => p.id === view.presetId);
  $("rules-title").textContent = preset ? preset.name : "Your house rules";
  const box = $("rules-list");
  box.innerHTML = "";
  for (const rule of game.rules(view.options)) {
    const d = document.createElement("details");
    d.className = "rule-acc";
    d.innerHTML = `<summary></summary><p></p>`;
    d.querySelector("summary")!.textContent = rule.title;
    d.querySelector("p")!.textContent = rule.summary;
    box.appendChild(d);
  }
}

// ---------- wiring ----------

$("btn-first").onclick = () => (stop(), show(0));
$("btn-prev").onclick = () => (stop(), show(view.step - 1));
$("btn-next").onclick = () => (stop(), stepForward(450));
$("btn-last").onclick = () => (stop(), show(Infinity));
$("btn-play").onclick = play;
$("btn-key").onclick = nextKeyMoment;
$("custom-run").onclick = runCustom;
$("bot-note").textContent = BOT_NOTES[game.id] ?? "";
$("bot-note-box").hidden = !BOT_NOTES[game.id];
if (game.recordedOnly) {
  // The in-browser bot cannot match the recorded engine: say so instead of offering weaker games.
  const house = $("switches").closest(".house") as HTMLElement;
  $("switches").hidden = true;
  ($("custom-run").parentElement as HTMLElement).hidden = true;
  (house.querySelector(".drawer-note") as HTMLElement).textContent = game.recordedOnly;
}

// ---------- strategy guide ----------

const guide = game.guide;

/** Links from a move's strategy tags to the guide sections that teach them. */
function renderGuideLinks(labels: string[]) {
  const box = $("guide-links");
  box.innerHTML = "";
  const seen = new Set<string>();
  for (const label of labels) {
    const sec = sectionForTag(guide, label);
    if (!sec || seen.has(sec.id)) continue;
    seen.add(sec.id);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "guide-link";
    b.textContent = `Guide: ${sec.title}`;
    b.onclick = () => {
      count("strategy-link", "Opened strategy from a move");
      openGuideSection(sec.id);
    };
    box.appendChild(b);
  }
}

function renderGuide() {
  if (!guide) return;
  $("guide-intro").textContent = guide.intro;
  const box = $("guide-list");
  box.innerHTML = "";
  for (const sec of guide.sections) box.appendChild(guideItem(sec));
  const list = $("guide-sources");
  list.innerHTML = "";
  for (const src of guide.sources) {
    const li = document.createElement("li");
    li.innerHTML = `<div class="source-head"><span class="source-title"></span><span class="source-use"></span></div><span class="source-by"></span><p></p>`;
    const title = li.querySelector(".source-title")!;
    if (src.url) {
      const a = document.createElement("a");
      a.href = src.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = src.title;
      title.appendChild(a);
    } else title.textContent = src.title;
    const use = li.querySelector(".source-use") as HTMLElement;
    use.textContent = SOURCE_USE_LABEL[src.use];
    use.dataset.use = src.use;
    li.querySelector(".source-by")!.textContent = src.by;
    li.querySelector("p")!.textContent = src.note;
    list.appendChild(li);
  }
}

function guideItem(sec: GuideSection): HTMLElement {
  const d = document.createElement("details");
  d.className = "rule-acc guide-acc";
  d.id = `guide-${sec.id}`;
  d.innerHTML = `<summary><span class="guide-sum"><span class="guide-title"></span><span class="guide-lead"></span></span></summary><ul></ul>`;
  d.querySelector(".guide-title")!.textContent = sec.title;
  const lead = d.querySelector(".guide-lead") as HTMLElement;
  lead.textContent = sec.lead;
  lead.hidden = !sec.lead;
  const ul = d.querySelector("ul")!;
  for (const pt of sec.points) {
    const li = document.createElement("li");
    li.textContent = pt;
    ul.appendChild(li);
  }
  return d;
}

function openGuideSection(id: string) {
  setDrawer(true, "guide");
  const d = document.getElementById(`guide-${id}`) as HTMLDetailsElement | null;
  if (!d) return;
  for (const other of document.querySelectorAll<HTMLDetailsElement>(".guide-acc")) other.open = other === d;
  d.scrollIntoView({ block: "start", behavior: reducedMotion ? "auto" : "smooth" });
  d.querySelector("summary")?.focus({ preventScroll: true });
}

if (!guide) {
  $("guide-btn").hidden = true;
  $("tab-guide").hidden = true;
} else renderGuide();

// ---------- rules drawer ----------

type Tab = "rules" | "guide";
let drawerTab: Tab = "rules";

function countTab(tab: Tab) {
  if (tab === "guide") count("strategy", "Opened strategy");
  else count("rules", "Opened rules");
}

function setTab(tab: Tab) {
  drawerTab = tab;
  for (const t of ["rules", "guide"] as const) {
    const on = t === tab;
    $(`tab-${t}`).classList.toggle("active", on);
    $(`tab-${t}`).setAttribute("aria-selected", String(on));
    $(`pane-${t}`).hidden = !on;
  }
}
$("tab-rules").onclick = () => (setTab("rules"), countTab("rules"));
$("tab-guide").onclick = () => (setTab("guide"), countTab("guide"));

function setDrawer(open: boolean, tab?: Tab) {
  if (tab) setTab(tab);
  if (open) countTab(drawerTab);
  const drawer = $("drawer");
  drawer.classList.toggle("open", open);
  drawer.setAttribute("aria-hidden", String(!open));
  $("backdrop").hidden = !open;
  $("rules-btn").setAttribute("aria-expanded", String(open && drawerTab === "rules"));
  $("guide-btn").setAttribute("aria-expanded", String(open && drawerTab === "guide"));
  if (open) $("drawer-close").focus();
}
const isOpenOn = (tab: Tab) => $("drawer").classList.contains("open") && drawerTab === tab;
$("rules-btn").onclick = () => setDrawer(!isOpenOn("rules"), "rules");
$("guide-btn").onclick = () => setDrawer(!isOpenOn("guide"), "guide");
$("open-rules").onclick = () => setDrawer(true, "rules");
$("drawer-close").onclick = () => setDrawer(false);
$("backdrop").onclick = () => setDrawer(false);
$<HTMLInputElement>("scrub").oninput = (e) => (stop(), show(Number((e.target as HTMLInputElement).value)));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") return setDrawer(false);
  if ($("drawer").classList.contains("open")) return;
  const tag = (e.target as HTMLElement).tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "SUMMARY") return;
  if (e.key === "ArrowRight") (stop(), stepForward(300));
  else if (e.key === "ArrowLeft") (stop(), show(view.step - 1));
  else if (e.key === " ") {
    e.preventDefault();
    play();
  }
});

// Deep links: #preset=english&game=2&move=20
async function start() {
  const link = parseDeepLink(location.hash, PRESETS.map((p) => p.id), PRESETS[0].id);
  await selectPreset(link.presetId);
  if (view.replays[link.game]) {
    $<HTMLSelectElement>("game-select").value = String(link.game);
    selectReplay(view.replays[link.game]);
  }
  for (const t of link.tries) {
    if (!(await startWhatIf(t.at, t.notation, false))) break;
  }
  if (link.move !== null) show(link.move);
}

/** The link this view would have, or "" when it cannot be linked (custom games). */
function currentHash(): string {
  if (view.presetId === "custom" || !view.replay) return "";
  const base = view.line ? view.line.base : view.replay;
  const game = view.replays.indexOf(base) + 1;
  const tries = view.line ? `&try=${formatTries(view.line.tries)}` : "";
  return `#preset=${view.presetId}&game=${game}&move=${view.step}${tries}`;
}

// Safari (and Firefox) stop honouring history.replaceState after about 100
// calls in a few seconds, so dragging the slider or holding an arrow key left a
// stale move in the address bar. Write the link once the moves settle.
let hashTimer: number | null = null;
function updateHash() {
  if (hashTimer !== null) window.clearTimeout(hashTimer);
  hashTimer = window.setTimeout(writeHash, 250);
}
window.addEventListener("pagehide", () => {
  if (hashTimer !== null) writeHash();
});

function writeHash() {
  hashTimer = null;
  try {
    const hash = currentHash();
    // A custom game cannot be linked: drop the old link so it is not copied by mistake.
    history.replaceState(null, "", hash || location.pathname + location.search);
  } catch {
    // Some embedded viewers block history changes; deep links are optional.
  }
}

// Links to another game on this page, typed or edited addresses, and Back or
// Forward between them change only the hash: follow them.
window.addEventListener("hashchange", () => {
  if (location.hash !== currentHash()) {
    stop();
    void start();
  }
});

// Fit the board into the space between the seats on desktop (any aspect ratio),
// then size the board column, the commentary column and the title bar to match,
// so the whole table sits centered as one block.
const frame = document.querySelector<HTMLElement>(".board-frame")!;
const table = document.querySelector<HTMLElement>(".table")!;
const side = document.querySelector<HTMLElement>(".side")!;
const mainEl = document.querySelector<HTMLElement>("main")!;
const oneScreen = window.matchMedia("(min-width: 961px) and (min-height: 480px)");
function fitBoard() {
  if (oneScreen.matches) {
    const gap = parseFloat(getComputedStyle(table).rowGap) || 0;
    const colGap = parseFloat(getComputedStyle(mainEl).columnGap) || 0;
    let other = 0;
    for (const el of Array.from(table.children) as HTMLElement[]) if (el !== frame) other += el.offsetHeight + gap;
    const h = Math.max(200, table.clientHeight - other);
    const pad = parseFloat(getComputedStyle(mainEl).paddingLeft) + parseFloat(getComputedStyle(mainEl).paddingRight);
    const room = mainEl.clientWidth - pad - side.offsetWidth - colGap;
    const w = Math.max(220, Math.min(room, h * game.aspect));
    frame.style.width = `${w}px`;
    frame.style.height = `${w / game.aspect}px`;
    mainEl.style.setProperty("--bw", `${w}px`);
    mainEl.style.setProperty("--cw", `${w + colGap + side.offsetWidth}px`);
  } else {
    frame.style.width = "";
    frame.style.height = "";
    mainEl.style.removeProperty("--cw");
    mainEl.style.setProperty("--bw", `${frame.offsetWidth}px`);
  }
}
const fitter = new ResizeObserver(fitBoard);
fitter.observe(table);
fitter.observe(mainEl);
oneScreen.addEventListener("change", fitBoard);

start();
}
