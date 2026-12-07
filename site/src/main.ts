import {
  applyMove,
  countPieces,
  initialState,
  isKing,
  ownerOf,
  PLAYER_NAMES,
  squareName,
  type CheckersState,
} from "../../src/games/checkers/engine";
import { strategyTags } from "../../src/games/checkers/explain";
import { PRESETS, SWITCHES, type CheckersOptions } from "../../src/games/checkers/options";
import { checkersRules } from "../../src/games/checkers/rules-text";
import type { Replay } from "../../src/games/checkers/simulate";
import { botSvg, type Mood } from "./bots";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface View {
  presetId: string;
  options: CheckersOptions;
  replays: Replay[];
  replay: Replay | null;
  positions: CheckersState[];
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

async function loadBundle(presetId: string): Promise<Replay[]> {
  if (bundleCache.has(presetId)) return bundleCache.get(presetId)!;
  try {
    const res = await fetch(`./replays/checkers/${presetId}.json`);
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
    b.role = "tab";
    b.textContent = p.name.split(" ")[0].replace("Casual", "Casual");
    b.title = p.name;
    b.className = p.id === view.presetId ? "active" : "";
    b.setAttribute("aria-selected", String(p.id === view.presetId));
    b.onclick = () => selectPreset(p.id);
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
    input.checked = s.key === "boardSize" ? view.options.boardSize === 10 : Boolean(view.options[s.key]);
    row.innerHTML = `<span class="toggle" aria-hidden="true"></span><span class="switch-name"></span><span class="switch-note"></span>`;
    row.prepend(input);
    row.querySelector(".switch-name")!.textContent = s.key === "boardSize" ? "10x10 board" : s.label;
    row.querySelector(".switch-note")!.textContent = s.changes;
    box.appendChild(row);
  }
}

function optionsFromSwitches(): CheckersOptions {
  const o: CheckersOptions = { ...view.options };
  for (const input of $("switches").querySelectorAll<HTMLInputElement>("input")) {
    const key = input.dataset.key as keyof CheckersOptions;
    if (key === "boardSize") o.boardSize = input.checked ? 10 : 8;
    else (o as unknown as Record<string, boolean>)[key] = input.checked;
  }
  o.firstPlayer = o.boardSize === 10 ? 1 : 0;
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
  status.textContent = "The bots are playing…";
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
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
  return `${r.players[r.result.winner].side} wins: ${r.result.reason}`;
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
    opt.textContent = `Game ${i + 1}: ${r.players[0].bot.name} vs ${r.players[1].bot.name}`;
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
    let s = initialState(r.options);
    view.positions.push(s);
    for (const m of r.moves) {
      s = applyMove(s, m);
      view.positions.push(s);
    }
    $("game-meta").textContent = `${r.moves.length} moves · ${describeResult(r)} · ${r.keyMoments.length} key moments`;
  } else {
    view.positions = [initialState(view.options)];
    $("game-meta").textContent = "";
  }
  for (const p of [0, 1] as const) {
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
  const n = s.options.boardSize;
  const board = $("board");
  board.style.setProperty("--n", String(n));
  board.innerHTML = "";
  const move = view.step > 0 && view.replay ? view.replay.moves[view.step - 1] : null;
  const landed = new Set(move ? move.path : []);
  const captured = new Set(move ? move.captures : []);
  const prev = view.step > 0 ? view.positions[view.step - 1] : null;
  const end = move ? move.path[move.path.length - 1] : -1;
  for (let sq = 0; sq < n * n; sq++) {
    const r = Math.floor(sq / n);
    const c = sq % n;
    const cell = document.createElement("div");
    const dark = (r + c) % 2 === 1;
    cell.className = "sq " + (dark ? "dark" : "light");
    if (move && sq === move.from) cell.classList.add("from");
    if (landed.has(sq)) cell.classList.add(sq === end ? "to" : "via");
    if (dark) cell.title = squareName(sq, n);
    const piece = s.board[sq];
    if (piece !== 0) {
      const p = document.createElement("div");
      p.className = `piece ${ownerOf(piece) === 0 ? "p-dark" : "p-light"}${isKing(piece) ? " king" : ""}`;
      if (animate && sq === end && !reducedMotion) p.classList.add("land");
      if (isKing(piece)) p.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18 L5 8 L9.5 12 L12 5 L14.5 12 L19 8 L21 18 Z"/></svg>`;
      cell.appendChild(p);
    } else if (captured.has(sq) && prev) {
      const ghost = document.createElement("div");
      ghost.className = `piece ghost ${ownerOf(prev.board[sq]) === 0 ? "p-dark" : "p-light"}`;
      ghost.textContent = "✕";
      cell.appendChild(ghost);
    }
    if (c === 0) addCoord(cell, String(n - r), "rank");
    if (r === n - 1) addCoord(cell, "abcdefghij"[c], "file");
    board.appendChild(cell);
  }
  for (const p of [0, 1] as const) {
    const left = countPieces(s, p);
    const kings = left.kings ? `, ${left.kings} king${left.kings > 1 ? "s" : ""}` : "";
    $(`left-${p}`).textContent = `${left.men + left.kings} pieces${kings}`;
  }
}

function addCoord(cell: HTMLElement, text: string, kind: string) {
  const t = document.createElement("span");
  t.className = `coord ${kind}`;
  t.textContent = text;
  cell.appendChild(t);
}

/** Each bot's latest estimate of its own chance to win, up to the current step. */
function ownEstimate(player: 0 | 1): number {
  const r = view.replay;
  if (!r) return 50;
  for (let i = view.step - 1; i >= 0; i--) {
    const p = r.moves[i].packet;
    if (p.player === player) return p.winPct;
  }
  return 50;
}

function moodFor(player: 0 | 1): Mood {
  const r = view.replay;
  if (r && view.step === r.moves.length && r.moves.length > 0) {
    if (r.result.winner === null) return "neutral";
    return r.result.winner === player ? "win" : "sad";
  }
  const est = ownEstimate(player);
  if (est >= 65) return "happy";
  if (est <= 35) return "worried";
  return "neutral";
}

/** The player whose move is shown (or who moves first at the start). */
function currentMover(): 0 | 1 {
  const r = view.replay;
  if (!r || view.step === 0) return (r?.options ?? view.options).firstPlayer;
  return r.moves[view.step - 1].packet.player;
}

function renderBots(thinker: 0 | 1 | null) {
  const speaker = thinker ?? currentMover();
  for (const p of [0, 1] as const) {
    $(`bot-${p}`).innerHTML = botSvg(p, thinker === p ? "neutral" : moodFor(p), thinker === p);
    $(`seat-${p}`).classList.toggle("active", speaker === p);
  }
}

// ---------- the thought bubble ----------

function placeBubble(player: 0 | 1) {
  const bubble = $("bubble");
  bubble.classList.toggle("from-top", player === 1);
  bubble.classList.toggle("from-bottom", player === 0);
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
  const rules = checkersRules(r?.options ?? view.options);
  const ruleBox = $("why-rules");
  const tagBox = $("tags");
  const optBox = $("options");
  ruleBox.innerHTML = "";
  tagBox.innerHTML = "";
  optBox.innerHTML = "";
  $("bubble-key").hidden = true;

  let ruleCount = 0;
  const addRule = (id: string) => {
    const rule = rules.find((x) => x.id === id);
    if (!rule) return;
    const d = document.createElement("div");
    d.className = "rule-item";
    d.innerHTML = `<strong></strong><p></p>`;
    d.querySelector("strong")!.textContent = rule.title;
    d.querySelector("p")!.textContent = rule.summary;
    ruleBox.appendChild(d);
    $("rules-count").textContent = String(++ruleCount);
  };

  if (!r || view.step === 0) {
    $("bubble-who").textContent = r ? `${r.players[mover].bot.name} · ${PLAYER_NAMES[mover]}` : "";
    $("what").textContent = r
      ? `I play ${PLAYER_NAMES[mover]}, so I move first. Press Play or the right arrow key to follow the game.`
      : "No game loaded. Open House rules to start one.";
    $("why").textContent = "The pieces start on the dark squares of the rows nearest each player.";
    addRule("setup");
    addRule("move.man");
    $("smart").textContent = "";
    $("part-strategy").hidden = true;
    return;
  }

  const m = r.moves[view.step - 1];
  const p = m.packet;
  const last = view.step === r.moves.length;
  $("bubble-who").textContent = `${r.players[p.player].bot.name} (${PLAYER_NAMES[p.player]}) · move ${view.step} of ${r.moves.length}`;
  $("what").textContent = m.text.what + (last ? ` Game over: ${describeResult(r)}.` : "");
  $("bubble-key").hidden = !p.keyMoment;
  $("why").textContent = m.text.why;
  for (const id of p.ruleIds) addRule(id);
  if (last) addRule(r.result.ruleId);

  $("part-strategy").hidden = false;
  for (const t of strategyTags(p)) {
    const span = document.createElement("span");
    span.className = `tag tag-${t.id}`;
    span.innerHTML = `<b></b><span></span>`;
    span.querySelector("b")!.textContent = t.label;
    span.querySelector("span")!.textContent = t.detail;
    tagBox.appendChild(span);
  }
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

function showThinking(player: 0 | 1) {
  placeBubble(player);
  $("bubble-body").hidden = true;
  $("thinking").hidden = false;
  renderBots(player);
}

// ---------- stepping ----------

function renderMeter() {
  const r = view.replay;
  const dark = r && view.step > 0 ? r.moves[view.step - 1].packet.darkWinPct : 50;
  $("meter-fill").style.width = `${dark}%`;
  $("meter-0").textContent = `${PLAYER_NAMES[0]} ${dark}%`;
  $("meter-1").textContent = `${PLAYER_NAMES[1]} ${100 - dark}%`;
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
  view.step = Math.max(0, Math.min(max, step));
  $<HTMLInputElement>("scrub").value = String(view.step);
  renderBoard(animate);
  renderBots(null);
  renderBubble(animate);
  renderMeter();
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
  const next = r.keyMoments.find((ply) => ply + 1 > view.step);
  show(next === undefined ? r.moves.length : next + 1, true);
}

// ---------- rules section ----------

function renderRules() {
  const preset = PRESETS.find((p) => p.id === view.presetId);
  $("rules-title").textContent = preset ? preset.name : "Your house rules";
  const box = $("rules-list");
  box.innerHTML = "";
  for (const rule of checkersRules(view.options)) {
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

// ---------- rules drawer ----------

function setDrawer(open: boolean) {
  const drawer = $("drawer");
  drawer.classList.toggle("open", open);
  drawer.setAttribute("aria-hidden", String(!open));
  $("backdrop").hidden = !open;
  $("rules-btn").setAttribute("aria-expanded", String(open));
  if (open) $("drawer-close").focus();
}
$("rules-btn").onclick = () => setDrawer(!$("drawer").classList.contains("open"));
$("open-rules").onclick = () => setDrawer(true);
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
  const params = new URLSearchParams(location.hash.slice(1));
  const presetId = PRESETS.some((p) => p.id === params.get("preset")) ? params.get("preset")! : view.presetId;
  await selectPreset(presetId);
  const game = Number(params.get("game") ?? 1) - 1;
  if (view.replays[game]) {
    $<HTMLSelectElement>("game-select").value = String(game);
    selectReplay(view.replays[game]);
  }
  if (params.has("move")) show(Number(params.get("move")));
}

function updateHash() {
  if (view.presetId === "custom" || !view.replay) return;
  const game = view.replays.indexOf(view.replay) + 1;
  try {
    history.replaceState(null, "", `#preset=${view.presetId}&game=${game}&move=${view.step}`);
  } catch {
    // Some embedded viewers block history changes; deep links are optional.
  }
}

// Match the players' seats and controls to the board's rendered width.
const frame = document.querySelector<HTMLElement>(".board-frame")!;
new ResizeObserver(() => {
  document.querySelector<HTMLElement>(".table")!.style.setProperty("--bw", `${frame.offsetWidth}px`);
}).observe(frame);

start();
