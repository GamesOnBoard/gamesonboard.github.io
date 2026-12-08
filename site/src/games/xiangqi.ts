import { xiangqiGuide } from "../../../src/games/xiangqi/guide";
import { applyMove, cellName, initialState, kindOf, parseCell, PIECE_NAMES, PLAYER_NAMES, sideOf, type XiangqiState } from "../../../src/games/xiangqi/engine";
import { strategyTags, type XiangqiPacket } from "../../../src/games/xiangqi/explain";
import { PRESETS, SWITCHES, type XiangqiOptions } from "../../../src/games/xiangqi/options";
import { xiangqiRules } from "../../../src/games/xiangqi/rules-text";
import type { XiangqiReplay } from "../../../src/games/xiangqi/simulate";
import type { GameAdapter } from "../viewer/types";

const PAD = 48;
const STEP = 62;
const W = PAD * 2 + STEP * 8;
const H = PAD * 2 + STEP * 9;
/** Traditional piece characters (Red, Black), as printed on real sets. */
const GLYPHS = [
  ["", "帥", "仕", "相", "傌", "俥", "炮", "兵"],
  ["", "將", "士", "象", "馬", "車", "砲", "卒"],
];

export const xiangqi: GameAdapter<XiangqiOptions, XiangqiState, XiangqiReplay> = {
  id: "xiangqi",
  title: "Xiangqi",
  guide: xiangqiGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { standard: "Standard", nocannons: "No cannons", stalemate: "Stalemate draws" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: xiangqiRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as XiangqiPacket),
  startText: () => ({
    what: "I play Red, so I move first. Press Play or the right arrow key to follow the game.",
    why: "Each side tries to checkmate the other's general, which never leaves its palace. Hover a piece to see its name.",
    ruleIds: ["setup", "general", "win"],
  }),
  aspect: W / H,
  piecesLabel(s, p) {
    const n = s.board.filter((v) => v !== 0 && sideOf(v) === p).length;
    return `${n} pieces`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as XiangqiPacket | undefined;
    const xy = (c: number) => [PAD + (c % 9) * STEP, PAD + Math.floor(c / 9) * STEP] as const;
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="xq-svg" role="img" aria-label="Xiangqi board">`;
    svg += `<rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="10" class="xq-frame"/>`;
    const L = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="xq-line"/>`;
    for (let r = 0; r < 10; r++) svg += L(PAD, PAD + r * STEP, PAD + 8 * STEP, PAD + r * STEP);
    for (let c = 0; c < 9; c++) {
      if (c === 0 || c === 8) svg += L(PAD + c * STEP, PAD, PAD + c * STEP, PAD + 9 * STEP);
      else {
        svg += L(PAD + c * STEP, PAD, PAD + c * STEP, PAD + 4 * STEP);
        svg += L(PAD + c * STEP, PAD + 5 * STEP, PAD + c * STEP, PAD + 9 * STEP);
      }
    }
    for (const top of [0, 7]) {
      svg += L(PAD + 3 * STEP, PAD + top * STEP, PAD + 5 * STEP, PAD + (top + 2) * STEP);
      svg += L(PAD + 5 * STEP, PAD + top * STEP, PAD + 3 * STEP, PAD + (top + 2) * STEP);
    }
    svg += `<text x="${PAD + 2 * STEP}" y="${PAD + 4.5 * STEP + 7}" class="xq-river">River</text>`;
    svg += `<text x="${PAD + 6 * STEP}" y="${PAD + 4.5 * STEP + 7}" class="xq-river">River</text>`;
    if (pk) {
      const [fx, fy] = xy(parseCell(pk.from));
      svg += `<circle cx="${fx}" cy="${fy}" r="${STEP * 0.18}" class="xq-from"/>`;
    }
    const checked = pk?.generalSq ? parseCell(pk.generalSq) : -1;
    for (let c = 0; c < 90; c++) {
      const val = s.board[c];
      if (!val) continue;
      const [x, y] = xy(c);
      const side = sideOf(val);
      const last = pk && pk.to === cellName(c);
      const anim = last && v.animate && !v.reducedMotion ? " land" : "";
      const name = `${PLAYER_NAMES[side]} ${PIECE_NAMES[kindOf(val)]} on ${cellName(c)}`;
      svg += `<g class="xq-piece${anim}"><title>${name}</title><circle cx="${x}" cy="${y}" r="${STEP * 0.42}" class="xq-disc${last ? " xq-last" : ""}${c === checked ? " xq-check" : ""}"/>`;
      svg += `<circle cx="${x}" cy="${y}" r="${STEP * 0.34}" class="xq-ring xq-${side === 0 ? "red" : "black"}"/>`;
      svg += `<text x="${x}" y="${y + 9}" class="xq-glyph xq-${side === 0 ? "red" : "black"}">${GLYPHS[side][kindOf(val)]}</text></g>`;
    }
    for (let k = 0; k < 9; k++) svg += `<text x="${PAD + k * STEP}" y="${H - 7}" class="xq-coord">${"abcdefghi"[k]}</text>`;
    for (let r = 0; r < 10; r++) svg += `<text x="13" y="${PAD + r * STEP + 5}" class="xq-coord">${10 - r}</text>`;
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/xiangqi.ts", import.meta.url), { type: "module" }),
};
