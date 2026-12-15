import { reversiGuide } from "../../../src/games/reversi/guide";
import { applyMove, count, initialState, PLAYER_NAMES, parseSquare, squareName, type ReversiState } from "../../../src/games/reversi/engine";
import { strategyTags, type ReversiPacket } from "../../../src/games/reversi/explain";
import { PRESETS, SWITCHES, type ReversiOptions } from "../../../src/games/reversi/options";
import { reversiRules } from "../../../src/games/reversi/rules-text";
import type { ReversiReplay } from "../../../src/games/reversi/simulate";
import type { GameAdapter } from "../viewer/types";

export const reversi: GameAdapter<ReversiOptions, ReversiState, ReversiReplay> = {
  id: "reversi",
  title: "Reversi",
  guide: reversiGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { standard: "Standard", small: "6x6", original: "Empty centre" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: reversiRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as ReversiPacket),
  startText: (_r, o) => ({
    what: "I play Black, so I place the first disc. Press Play or the right arrow key to follow the game.",
    why: o.emptyStart
      ? "The board starts empty. The first four discs go in the centre squares."
      : "Two discs of each colour start crossed in the centre. Every move must flip at least one disc.",
    ruleIds: o.emptyStart ? ["setup", "opening"] : ["setup", "place", "flip"],
  }),
  aspect: 1,
  piecesLabel(s, p) {
    const k = count(s, p as 0 | 1);
    return `${k} ${k === 1 ? "disc" : "discs"}`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const n = s.n;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as ReversiPacket | undefined;
    const flipped = new Set((pk?.flipped ?? []).map((x) => parseSquare(n, x)));
    const C = 600 / n;
    const O = 40;
    let svg = `<svg viewBox="0 0 680 680" class="rv-svg" role="img" aria-label="Reversi board">`;
    svg += `<rect x="0" y="0" width="680" height="680" class="rv-felt"/>`;
    for (let k = 0; k <= n; k++) {
      svg += `<line x1="${O + k * C}" y1="${O}" x2="${O + k * C}" y2="${O + 600}" class="rv-grid"/>`;
      svg += `<line x1="${O}" y1="${O + k * C}" x2="${O + 600}" y2="${O + k * C}" class="rv-grid"/>`;
    }
    if (n === 8) for (const [x, y] of [[2, 2], [6, 2], [2, 6], [6, 6]]) svg += `<circle cx="${O + x * C}" cy="${O + y * C}" r="5" class="rv-star"/>`;
    for (let i = 0; i < n * n; i++) {
      const cx = O + (i % n) * C + C / 2;
      const cy = O + Math.floor(i / n) * C + C / 2;
      const c = s.board[i];
      if (!c) continue;
      const last = move && move.sq === i;
      const anim = v.animate && !v.reducedMotion && (last || flipped.has(i)) ? " land" : "";
      svg += `<circle cx="${cx}" cy="${cy}" r="${C * 0.4}" class="bg-ck ${c === 1 ? "ck-dark" : "ck-light"}${last ? " ck-ring" : ""}${anim}"><title>${squareName(n, i)}</title></circle>`;
      if (flipped.has(i)) svg += `<circle cx="${cx}" cy="${cy}" r="${C * 0.08}" class="rv-flip"/>`;
    }
    for (let k = 0; k < n; k++) {
      svg += `<text x="${O + k * C + C / 2}" y="672" class="rv-coord">${"abcdefgh"[k]}</text>`;
      svg += `<text x="20" y="${O + k * C + C / 2 + 6}" class="rv-coord">${n - k}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/reversi.ts", import.meta.url), { type: "module" }),
};
