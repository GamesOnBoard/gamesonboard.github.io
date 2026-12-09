import { botSvg, type Mood } from "../bots";
import { mountShell } from "./shell";
import { track } from "../analytics";
import { keyButtonLabel, nextKeyStep, parseDeepLink, plural, sideWins } from "./links";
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
};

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

function selectReplay(r: Replay | null) {
  stop();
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
    $("game-meta").textContent = `${plural(r.moves.length, "move")} · ${describeResult(r)} · ${plural(r.keyMoments.length, "key moment")}`;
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
  show(0);
}

// ---------- the table: board and bots ----------

function renderBoard(animate: boolean) {
  const s = view.positions[view.step];
  game.renderBoard($("board"), {
    state: s,
    prev: view.step > 0 ? view.positions[view.step - 1] : null,
    replay: view.replay,
    step: view.step,
    animate,
    reducedMotion,
  });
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
  if (r && view.step === r.moves.length && r.moves.length > 0) {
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
    $("what").textContent = r ? start.what : "No game loaded. Open House rules to start one.";
    $("why").textContent = start.why;
    for (const id of start.ruleIds) addRule(id);
    $("smart").textContent = "";
    $("guide-links").innerHTML = "";
    $("part-strategy").hidden = true;
    aiCard?.show(null, r ? [1, 2].map((i) => aiMove(r, i)).filter((x) => x !== null) : [], "");
    return;
  }

  const m = r.moves[view.step - 1];
  const p = m.packet;
  const last = view.step === r.moves.length;
  $("bubble-who").textContent = `${r.players[p.player].bot.name} (${PLAYER_NAMES[p.player]}) · move ${view.step} of ${r.moves.length}`;
  const suffix = last ? ` Game over: ${describeResult(r)}.` : "";
  $("what").textContent = m.text.what + suffix;
  if (aiCard) {
    const ahead: AiMove<Packet>[] = [];
    for (let i = 1; i <= AI_LOOKAHEAD; i++) {
      const next = aiMove(r, view.step + i);
      if (next) ahead.push(next);
    }
    aiCard.show(aiMove(r, view.step), ahead, suffix);
  }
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
  if (p.legalMoveCount > 1 && p.candidates.length > 1) {
    const h = document.createElement("div");
    h.className = "options-title";
    h.textContent = "Moves considered, with estimated chance to win";
    optBox.appendChild(h);
    for (const c of p.candidates) {
      const row = document.createElement("div");
      row.className = "opt" + (c.notation === p.notation ? " chosen" : "");
      row.innerHTML = `<span class="opt-move"></span><span class="opt-bar"><i></i></span><span class="opt-pct"></span>`;
      row.querySelector(".opt-move")!.textContent = c.notation + (c.notation === p.notation ? " ✓" : "");
      (row.querySelector(".opt-bar i") as HTMLElement).style.width = `${c.winRate}%`;
      row.querySelector(".opt-pct")!.textContent = `${c.winRate}%`;
      optBox.appendChild(row);
    }
  }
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
    b.textContent = game.meterLabel ?? "Bots' estimate";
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
  const ol = $("movelist");
  ol.innerHTML = "";
  view.replay?.moves.forEach((m, i) => {
    const li = document.createElement("li");
    li.textContent = `${i + 1}. ${m.packet.notation}` + (m.packet.keyMoment ? " ★" : "");
    li.className = m.packet.player === 0 ? "mv-dark" : "mv-light";
    li.onclick = () => {
      stop();
      show(i + 1, true);
    };
    ol.appendChild(li);
  });
}

function show(step: number, animate = false) {
  view.thinkToken++;
  const max = view.replay ? view.replay.moves.length : 0;
  view.step = Number.isNaN(step) ? 0 : Math.max(0, Math.min(max, step));
  $<HTMLInputElement>("scrub").value = String(view.step);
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
  if (view.replay && view.step >= view.replay.moves.length) show(0);
  $("btn-play").textContent = "⏸ Pause";
  stepForward(700);
  view.timer = window.setInterval(() => {
    if (!view.replay || view.step >= view.replay.moves.length) return stop();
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
  if (link.move !== null) show(link.move);
}

/** The link this view would have, or "" when it cannot be linked (custom games). */
function currentHash(): string {
  if (view.presetId === "custom" || !view.replay) return "";
  const game = view.replays.indexOf(view.replay) + 1;
  return `#preset=${view.presetId}&game=${game}&move=${view.step}`;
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
// then match the players' seats and slider to the board's width.
const frame = document.querySelector<HTMLElement>(".board-frame")!;
const table = document.querySelector<HTMLElement>(".table")!;
const oneScreen = window.matchMedia("(min-width: 961px) and (min-height: 640px)");
function fitBoard() {
  if (oneScreen.matches) {
    const gap = parseFloat(getComputedStyle(table).rowGap) || 0;
    let other = 0;
    for (const el of Array.from(table.children) as HTMLElement[]) if (el !== frame) other += el.offsetHeight + gap;
    const h = Math.max(200, table.clientHeight - other);
    const w = Math.min(table.clientWidth, h * game.aspect);
    frame.style.width = `${w}px`;
    frame.style.height = `${w / game.aspect}px`;
  } else {
    frame.style.width = "";
    frame.style.height = "";
  }
  table.style.setProperty("--bw", `${frame.offsetWidth}px`);
}
new ResizeObserver(fitBoard).observe(table);
oneScreen.addEventListener("change", fitBoard);

start();
}
