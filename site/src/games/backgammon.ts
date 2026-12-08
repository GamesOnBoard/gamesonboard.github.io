import { backgammonGuide } from "../../../src/games/backgammon/guide";
import {
  applyMove,
  initialState,
  pipCount,
  PLAYER_NAMES,
  type BackgammonState,
} from "../../../src/games/backgammon/engine";
import { strategyTags, type BackgammonPacket } from "../../../src/games/backgammon/explain";
import { PRESETS, SWITCHES, type BackgammonOptions } from "../../../src/games/backgammon/options";
import { backgammonRules } from "../../../src/games/backgammon/rules-text";
import type { BackgammonReplay } from "../../../src/games/backgammon/simulate";
import type { GameAdapter } from "../viewer/types";

// Board geometry (SVG units). Dark sits at the bottom with its home board bottom-right.
const W = 1300;
const H = 1000;
const EDGE = 44;
const TRAY = 86;
const BAR_W = 78;
const PLAY_W = W - EDGE * 2 - TRAY - 12;
const HALF = (PLAY_W - BAR_W) / 2;
const PT = HALF / 6;
const PT_H = 400;
const R = PT * 0.45;

/** Left x of absolute point i (1..24). */
function pointX(i: number): number {
  // Bottom row: 12..1 from left to right. Top row: 13..24 from left to right.
  const col = i <= 12 ? 12 - i : i - 13; // 0..11 from the left
  return EDGE + col * PT + (col >= 6 ? BAR_W : 0);
}
const isTop = (i: number) => i >= 13;
const BAR_X = EDGE + HALF;
const TRAY_X = W - EDGE - TRAY + 6;

function checker(cx: number, cy: number, player: 0 | 1, extra = ""): string {
  return `<circle cx="${cx}" cy="${cy}" r="${R}" class="bg-ck ${player === 0 ? "ck-dark" : "ck-light"} ${extra}"/>`;
}

function stack(cx: number, top: boolean, count: number, player: 0 | 1, ring: boolean): string {
  let out = "";
  const shown = Math.min(count, 5);
  for (let k = 0; k < shown; k++) {
    const cy = top ? EDGE + R + k * R * 2 : H - EDGE - R - k * R * 2;
    out += checker(cx, cy, player, ring && k === shown - 1 ? "ck-ring" : "");
    if (k === shown - 1 && count > 5) {
      out += `<text x="${cx}" y="${cy + 9}" class="bg-count ${player === 0 ? "on-dark" : "on-light"}">${count}</text>`;
    }
  }
  return out;
}

function die(x: number, y: number, n: number, used: boolean): string {
  const s = 64;
  const pips: Record<number, Array<[number, number]>> = {
    1: [[0.5, 0.5]],
    2: [[0.27, 0.27], [0.73, 0.73]],
    3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
    4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
    5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
    6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
  };
  return `<g class="die${used ? " used" : ""}"><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="12"/>${pips[n]
    .map(([a, b]) => `<circle cx="${x + a * s}" cy="${y + b * s}" r="6.5"/>`)
    .join("")}</g>`;
}

export const backgammon: GameAdapter<BackgammonOptions, BackgammonState, BackgammonReplay> = {
  id: "backgammon",
  title: "Backgammon",
  guide: backgammonGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { standard: "Standard", short: "Short game", casual: "Casual" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: backgammonRules,
  initial(r, o) {
    if (!r || r.moves.length === 0) return initialState(o, 0, null);
    return initialState(o, r.moves[0].packet.player as 0 | 1, r.moves[0].dice);
  },
  apply(s, m, i, r) {
    const next = applyMove({ ...s, dice: m.dice }, { dice: m.dice, steps: m.steps });
    return { ...next, dice: r.moves[i + 1]?.dice ?? null };
  },
  firstMover: (r) => (r && r.moves.length ? r.moves[0].packet.player : 0),
  strategyTags: (p) => strategyTags(p as BackgammonPacket),
  startText(r) {
    const first = r && r.moves.length ? r.moves[0].packet.player : 0;
    const d = r && r.moves.length ? r.moves[0].dice : null;
    return {
      what: d
        ? `Opening roll: ${PLAYER_NAMES[first]} rolled ${Math.max(...d)} and ${PLAYER_NAMES[1 - first]} rolled ${Math.min(...d)}, so I play ${PLAYER_NAMES[first]} and move first with ${Math.max(...d)}-${Math.min(...d)}. Press Play to follow the game.`
        : "Each side rolls one die; the higher roll moves first.",
      why: "Dark moves counter-clockwise toward the home board at the bottom right; Light moves the other way, toward the top right. Point numbers on the board are shown from the side of the player moving.",
      ruleIds: ["setup", "goal", "opening"],
    };
  },
  aspect: W / H,
  meterLabel: "Bots' estimate",
  piecesLabel(s, p) {
    return `${pipCount(s, p as 0 | 1)} pips to go · ${s.off[p]} off`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const r = v.replay;
    const move = r && v.step > 0 ? r.moves[v.step - 1] : null;
    const mover = (move ? move.packet.player : r && r.moves.length ? r.moves[0].packet.player : 0) as 0 | 1;
    const dice = move ? move.dice : r && r.moves.length ? r.moves[0].dice : null;
    // Points the last move touched, in absolute numbers.
    const absOf = (k: number) => (mover === 0 ? k : 25 - k);
    const fromPts = new Set<number>();
    const toPts = new Set<number>();
    let hitPts = new Set<number>();
    if (move) {
      for (const st of move.steps) {
        if (st.from >= 1 && st.from <= 24) fromPts.add(absOf(st.from));
        if (st.to >= 1 && st.to <= 24) toPts.add(absOf(st.to));
      }
      hitPts = new Set(move.steps.filter((x) => x.hit).map((x) => absOf(x.to)));
    }
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="bg-svg" role="img" aria-label="Backgammon board">`;
    svg += `<rect x="${EDGE - 6}" y="${EDGE - 6}" width="${PLAY_W + 12}" height="${H - 2 * EDGE + 12}" class="bg-felt" rx="6"/>`;
    svg += `<rect x="${BAR_X}" y="${EDGE - 6}" width="${BAR_W}" height="${H - 2 * EDGE + 12}" class="bg-bar"/>`;
    svg += `<rect x="${TRAY_X}" y="${EDGE - 6}" width="${TRAY - 6}" height="${H - 2 * EDGE + 12}" class="bg-tray" rx="6"/>`;
    for (let i = 1; i <= 24; i++) {
      const x = pointX(i);
      const top = isTop(i);
      const tipY = top ? EDGE + PT_H : H - EDGE - PT_H;
      const baseY = top ? EDGE : H - EDGE;
      const cls = `bg-pt ${i % 2 === 0 ? "pt-a" : "pt-b"}${fromPts.has(i) ? " pt-from" : ""}${toPts.has(i) ? " pt-to" : ""}`;
      svg += `<polygon points="${x + 3},${baseY} ${x + PT - 3},${baseY} ${x + PT / 2},${tipY}" class="${cls}"/>`;
      const label = mover === 0 ? i : 25 - i;
      svg += `<text x="${x + PT / 2}" y="${top ? EDGE - 14 : H - EDGE + 32}" class="bg-num">${label}</text>`;
      const v0 = s.points[i];
      if (v0 !== 0) svg += stack(x + PT / 2, top, Math.abs(v0), v0 > 0 ? 0 : 1, toPts.has(i));
      if (hitPts.has(i) && v.prev) {
        svg += `<text x="${x + PT / 2}" y="${top ? EDGE + PT_H + 40 : H - EDGE - PT_H - 18}" class="bg-hit">hit</text>`;
      }
    }
    // Bar: Dark's hit checkers wait in the top half, Light's in the bottom half.
    const bx = BAR_X + BAR_W / 2;
    for (const p of [0, 1] as const) {
      for (let k = 0; k < Math.min(s.bar[p], 4); k++) {
        const cy = p === 0 ? H / 2 - 70 - k * R * 2 : H / 2 + 70 + k * R * 2;
        svg += checker(bx, cy, p, "ck-ring");
      }
      if (s.bar[p] > 4) svg += `<text x="${bx}" y="${p === 0 ? H / 2 - 50 : H / 2 + 100}" class="bg-count on-felt">${s.bar[p]}</text>`;
    }
    // Borne-off checkers: thin slabs in the tray (Dark bottom, Light top).
    const slab = 17;
    for (const p of [0, 1] as const) {
      for (let k = 0; k < s.off[p]; k++) {
        const y = p === 0 ? H - EDGE - (k + 1) * (slab + 2) : EDGE + k * (slab + 2);
        svg += `<rect x="${TRAY_X + 8}" y="${y}" width="${TRAY - 22}" height="${slab}" rx="4" class="${p === 0 ? "ck-dark" : "ck-light"} slab"/>`;
      }
    }
    svg += `<text x="${TRAY_X + (TRAY - 6) / 2}" y="${H / 2 + 8}" class="bg-tray-label">off</text>`;
    // Dice in the mover's half of the middle band.
    if (dice) {
      const used = Boolean(move && move.steps.length === 0);
      const cx = mover === 0 ? BAR_X + BAR_W + HALF / 2 : EDGE + HALF / 2;
      svg += die(cx - 72, H / 2 - 32, dice[0], used) + die(cx + 8, H / 2 - 32, dice[1], used);
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/backgammon.ts", import.meta.url), { type: "module" }),
};
