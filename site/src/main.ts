import { applyMove, initialState, isKing, ownerOf, squareName, type CheckersState } from "../../src/games/checkers/engine";
import { PRESETS, SWITCHES, type CheckersOptions } from "../../src/games/checkers/options";
import { checkersRules } from "../../src/games/checkers/rules-text";
import type { Replay } from "../../src/games/checkers/simulate";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

interface View {
  presetId: string;
  options: CheckersOptions;
  replays: Replay[];
  replay: Replay | null;
  positions: CheckersState[];
  step: number; // number of moves applied, 0..moves.length
  timer: number | null;
}

const view: View = {
  presetId: PRESETS[0].id,
  options: PRESETS[0].options,
  replays: [],
  replay: null,
  positions: [],
  step: 0,
  timer: null,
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
    b.textContent = p.name;
    b.className = p.id === view.presetId ? "active" : "";
    b.setAttribute("aria-selected", String(p.id === view.presetId));
    b.onclick = () => selectPreset(p.id);
    box.appendChild(b);
  }
  const preset = PRESETS.find((p) => p.id === view.presetId);
  $("preset-desc").textContent = preset ? preset.description : "Custom rules: your own mix of switches.";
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
    const label = s.key === "boardSize" ? "10x10 board" : s.label;
    row.innerHTML = `<span class="switch-name"></span><span class="switch-note muted"></span>`;
    row.prepend(input);
    row.querySelector(".switch-name")!.textContent = label;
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
  status.textContent = "Bots are playing…";
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent) => {
    const msg = e.data as { type: "progress"; ply: number } | { type: "done"; replay: Replay };
    if (msg.type === "progress") {
      status.textContent = `Bots are playing… move ${msg.ply}`;
      return;
    }
    worker.terminate();
    button.disabled = false;
    status.textContent = "Done.";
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
    opt.textContent = `Game ${i + 1}: ${r.players[0].bot.name} (Dark) vs ${r.players[1].bot.name} (Light)`;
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
    $("label-top").textContent = `Light: ${r.players[1].bot.name}`;
    $("label-bottom").textContent = `Dark: ${r.players[0].bot.name}`;
  } else {
    view.positions = [initialState(view.options)];
    $("game-meta").textContent = "";
    $("label-top").textContent = "";
    $("label-bottom").textContent = "";
  }
  renderMoveList();
  const scrub = $<HTMLInputElement>("scrub");
  scrub.max = String(r ? r.moves.length : 0);
  show(0);
}

// ---------- board and explanation ----------

function renderBoard() {
  const s = view.positions[view.step];
  const n = s.options.boardSize;
  const board = $("board");
  board.style.setProperty("--n", String(n));
  board.innerHTML = "";
  const move = view.step > 0 && view.replay ? view.replay.moves[view.step - 1] : null;
  const landed = new Set(move ? move.path : []);
  const captured = new Set(move ? move.captures : []);
  const prev = view.step > 0 ? view.positions[view.step - 1] : null;
  for (let sq = 0; sq < n * n; sq++) {
    const r = Math.floor(sq / n);
    const c = sq % n;
    const cell = document.createElement("div");
    const dark = (r + c) % 2 === 1;
    cell.className = "sq " + (dark ? "dark" : "light");
    if (move && sq === move.from) cell.classList.add("from");
    if (landed.has(sq)) cell.classList.add(sq === move!.path[move!.path.length - 1] ? "to" : "via");
    if (dark) cell.title = squareName(sq, n);
    const piece = s.board[sq];
    if (piece !== 0) {
      const p = document.createElement("div");
      p.className = `piece ${ownerOf(piece) === 0 ? "p-dark" : "p-light"}${isKing(piece) ? " king" : ""}`;
      if (isKing(piece)) p.textContent = "♔";
      cell.appendChild(p);
    } else if (captured.has(sq) && prev) {
      const ghost = document.createElement("div");
      const was = prev.board[sq];
      ghost.className = `piece ghost ${ownerOf(was) === 0 ? "p-dark" : "p-light"}`;
      ghost.textContent = "✕";
      cell.appendChild(ghost);
    }
    if (c === 0) addCoord(cell, String(n - r), "rank");
    if (r === n - 1) addCoord(cell, "abcdefghij"[c], "file");
    board.appendChild(cell);
  }
}

function addCoord(cell: HTMLElement, text: string, kind: string) {
  const t = document.createElement("span");
  t.className = `coord ${kind}`;
  t.textContent = text;
  cell.appendChild(t);
}

function renderExplanation() {
  const r = view.replay;
  const whyBox = $<HTMLDetailsElement>("why-box");
  const smartBox = $("smart-box");
  if (!r || view.step === 0) {
    $("move-head").textContent = r ? "Start position" : "";
    const first = (r?.options ?? view.options).firstPlayer === 0 ? "Dark" : "Light";
    $("what").textContent = r
      ? `The pieces are set up on the dark squares. ${first} moves first. Press ▶ or the right arrow key to step through the game.`
      : "No game loaded. Try the Advanced panel to simulate one.";
    whyBox.hidden = true;
    smartBox.hidden = true;
    setWinbar(50);
    return;
  }
  const m = r.moves[view.step - 1];
  const p = m.packet;
  $("move-head").textContent = `Move ${view.step} of ${r.moves.length} · ${p.notation}${p.keyMoment ? " · ★ key moment" : ""}`;
  $("what").textContent = m.text.what + (view.step === r.moves.length ? ` Game over. ${describeResult(r)}.` : "");
  whyBox.hidden = false;
  $("why").textContent = m.text.why;
  const rules = checkersRules(r.options);
  const ruleBox = $("why-rules");
  ruleBox.innerHTML = "";
  for (const id of p.ruleIds) {
    const rule = rules.find((x) => x.id === id);
    if (!rule) continue;
    const div = document.createElement("div");
    div.className = "rule-card";
    div.innerHTML = `<strong></strong><p></p>`;
    div.querySelector("strong")!.textContent = rule.title;
    div.querySelector("p")!.textContent = rule.summary;
    ruleBox.appendChild(div);
  }
  if (m.text.smart) {
    smartBox.hidden = false;
    smartBox.classList.toggle("key", p.keyMoment);
    $("smart").textContent = m.text.smart;
  } else {
    smartBox.hidden = true;
  }
  setWinbar(p.darkWinPct);
}

function setWinbar(darkPct: number) {
  $("winbar-dark").style.width = `${darkPct}%`;
  $("winbar-text").textContent = `Bot estimate: Dark ${darkPct}% · Light ${100 - darkPct}%`;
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
      show(i + 1);
    };
    ol.appendChild(li);
  });
}

function show(step: number) {
  const max = view.replay ? view.replay.moves.length : 0;
  view.step = Math.max(0, Math.min(max, step));
  $<HTMLInputElement>("scrub").value = String(view.step);
  renderBoard();
  renderExplanation();
  const items = $("movelist").children;
  for (let i = 0; i < items.length; i++) items[i].classList.toggle("current", i === view.step - 1);
  // Scroll only the move list, never the page.
  const cur = items[view.step - 1] as HTMLElement | undefined;
  const list = $("movelist");
  if (cur && (cur.offsetTop < list.scrollTop || cur.offsetTop > list.scrollTop + list.clientHeight - cur.offsetHeight)) {
    list.scrollTop = cur.offsetTop - list.clientHeight / 2;
  }
  updateHash();
}

function play() {
  if (view.timer !== null) return stop();
  if (view.replay && view.step >= view.replay.moves.length) show(0);
  $("btn-play").textContent = "⏸ Pause";
  view.timer = window.setInterval(() => {
    if (!view.replay || view.step >= view.replay.moves.length) return stop();
    show(view.step + 1);
  }, 1400);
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
  show(next === undefined ? r.moves.length : next + 1);
}

// ---------- rules section ----------

function renderRules() {
  const preset = PRESETS.find((p) => p.id === view.presetId);
  $("rules-title").textContent = `The rules: ${preset ? preset.name : "custom switches"}`;
  const box = $("rules-list");
  box.innerHTML = "";
  for (const rule of checkersRules(view.options)) {
    const div = document.createElement("div");
    div.className = "rule-card";
    div.innerHTML = `<h3></h3><p></p>`;
    div.querySelector("h3")!.textContent = rule.title;
    div.querySelector("p")!.textContent = rule.summary;
    box.appendChild(div);
  }
}

// ---------- wiring ----------

$("btn-first").onclick = () => (stop(), show(0));
$("btn-prev").onclick = () => (stop(), show(view.step - 1));
$("btn-next").onclick = () => (stop(), show(view.step + 1));
$("btn-last").onclick = () => (stop(), show(Infinity));
$("btn-play").onclick = play;
$("btn-key").onclick = nextKeyMoment;
$("custom-run").onclick = runCustom;
$<HTMLInputElement>("scrub").oninput = (e) => (stop(), show(Number((e.target as HTMLInputElement).value)));
document.addEventListener("keydown", (e) => {
  if ((e.target as HTMLElement).tagName === "INPUT" || (e.target as HTMLElement).tagName === "SELECT") return;
  if (e.key === "ArrowRight") (stop(), show(view.step + 1));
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

start();
