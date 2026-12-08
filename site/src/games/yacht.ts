import { yachtGuide } from "../../../src/games/yacht/guide";
import { applyMove, BONUS, BONUS_AT, BOX_NAMES, boxesOf, initialState, PLAYER_NAMES, total, upperTotal, type YachtState } from "../../../src/games/yacht/engine";
import { strategyTags, type YachtPacket } from "../../../src/games/yacht/explain";
import { PRESETS, SWITCHES, type YachtOptions } from "../../../src/games/yacht/options";
import { yachtRules } from "../../../src/games/yacht/rules-text";
import type { YachtReplay } from "../../../src/games/yacht/simulate";
import type { GameAdapter } from "../viewer/types";

const W = 720;
const H = 600;
const PIPS: Record<number, Array<[number, number]>> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
};

function die(x: number, y: number, n: number, s: number, cls: string): string {
  return `<g class="yc-die${cls}"><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * 0.18}"/>${PIPS[n]
    .map(([a, b]) => `<circle cx="${x + a * s}" cy="${y + b * s}" r="${s * 0.09}"/>`)
    .join("")}</g>`;
}

export const yacht: GameAdapter<YachtOptions, YachtState, YachtReplay> = {
  id: "yacht",
  title: "Yacht",
  guide: yachtGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { classic: "Classic", bonus: "Number bonus", extended: "Extended" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: yachtRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m.move),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as YachtPacket),
  startText: () => ({
    what: "I play Dark, so I roll first. Press Play or the right arrow key to follow the game.",
    why: "Each turn: roll five dice, roll any of them again up to twice, then fill one box on the score sheet.",
    ruleIds: ["turn", "reroll", "score"],
  }),
  aspect: W / H,
  piecesLabel(s, p) {
    return `${total(s, p)} points`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as YachtPacket | undefined;
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="yc-svg" role="img" aria-label="Yacht table">`;
    svg += `<rect width="${W}" height="${H}" rx="12" class="hc-felt"/>`;
    // Dice tray: after a roll show the new dice (kept ones marked); after scoring show the scored dice.
    const shown = pk ? (pk.kind === "roll" ? pk.diceAfter! : pk.diceBefore!) : null;
    svg += `<rect x="24" y="24" width="300" height="160" rx="14" class="yc-tray"/>`;
    if (shown) {
      const kept = pk!.kind === "roll" ? pk!.keep.slice() : [];
      shown.forEach((d, i) => {
        const k = kept.indexOf(d);
        const isKept = k >= 0;
        if (isKept) kept.splice(k, 1);
        const x = 40 + i * 56;
        svg += die(x, 70, d, 46, isKept ? " yc-kept" : pk!.kind === "score" ? " yc-scored" : "");
      });
      const label = pk!.kind === "roll" ? `${PLAYER_NAMES[pk!.player]} · roll ${pk!.rollNo} of 3` : `${PLAYER_NAMES[pk!.player]} scores ${pk!.points} in ${BOX_NAMES[pk!.box!]}`;
      svg += `<text x="174" y="56" class="yc-note">${label}</text>`;
      if (pk!.kind === "roll" && pk!.keep.length) svg += `<text x="174" y="150" class="yc-sub">Gold edge: kept from the last roll</text>`;
    } else svg += `<text x="174" y="110" class="yc-note">Dice ready</text>`;
    // Score sheets
    const boxes = boxesOf(s.options);
    const x0 = 360;
    const rowH = Math.min(30, (H - 120) / (boxes.length + 3));
    svg += `<rect x="${x0 - 10}" y="24" width="${W - x0 - 14}" height="${rowH * (boxes.length + 3) + 30}" rx="10" class="yc-sheet"/>`;
    svg += `<text x="${x0 + 150}" y="50" class="yc-head">Dark</text><text x="${x0 + 240}" y="50" class="yc-head">Light</text>`;
    boxes.forEach((b, i) => {
      const y = 50 + rowH * (i + 1);
      const hot = pk?.kind === "score" && pk.box === b;
      svg += `<text x="${x0 + 6}" y="${y}" class="yc-row">${BOX_NAMES[b]}</text>`;
      for (const q of [0, 1]) {
        const val = s.sheets[q][b];
        const mark = hot && pk!.player === q ? " yc-hot" : "";
        svg += `<text x="${x0 + 150 + q * 90}" y="${y}" class="yc-val${mark}">${val === undefined ? "·" : val}</text>`;
      }
      if (i === 5) svg += `<line x1="${x0}" y1="${y + 9}" x2="${W - 34}" y2="${y + 9}" class="yc-line"/>`;
    });
    const yb = 50 + rowH * (boxes.length + 1);
    if (s.options.upperBonus) {
      svg += `<text x="${x0 + 6}" y="${yb}" class="yc-row">Bonus (${BONUS_AT}+)</text>`;
      for (const q of [0, 1]) {
        const u = upperTotal(s.sheets[q]);
        svg += `<text x="${x0 + 150 + q * 90}" y="${yb}" class="yc-val">${u >= BONUS_AT ? BONUS : `${u}/${BONUS_AT}`}</text>`;
      }
    }
    const yt = yb + rowH;
    svg += `<text x="${x0 + 6}" y="${yt}" class="yc-row yc-total">Total</text>`;
    for (const q of [0, 1]) svg += `<text x="${x0 + 150 + q * 90}" y="${yt}" class="yc-val yc-total">${total(s, q)}</text>`;
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/yacht.ts", import.meta.url), { type: "module" }),
};
