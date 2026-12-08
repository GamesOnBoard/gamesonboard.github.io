import { fourrowGuide } from "../../../src/games/fourrow/guide";
import { applyMove, cellName, initialState, PLAYER_NAMES, parseCell, type FourRowState } from "../../../src/games/fourrow/engine";
import { strategyTags, type FourRowPacket } from "../../../src/games/fourrow/explain";
import { PRESETS, SWITCHES, type FourRowOptions } from "../../../src/games/fourrow/options";
import { fourRowRules } from "../../../src/games/fourrow/rules-text";
import type { FourRowReplay } from "../../../src/games/fourrow/simulate";
import type { GameAdapter } from "../viewer/types";

export const fourrow: GameAdapter<FourRowOptions, FourRowState, FourRowReplay> = {
  id: "fourrow",
  title: "Four in a Row",
  guide: fourrowGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { standard: "Standard", large: "9x7 grid", pop: "Pull out" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: fourRowRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as FourRowPacket),
  startText: () => ({
    what: "I play Dark, so I drop the first disc. Press Play or the right arrow key to follow the game.",
    why: "The grid starts empty. Discs fall to the lowest free space of the column they are dropped in.",
    ruleIds: ["setup", "drop", "win"],
  }),
  aspect: 1.2,
  piecesLabel(s, p) {
    const m = p === 0 ? 1 : 2;
    const k = s.grid.filter((x) => x === m).length;
    return `${k} ${k === 1 ? "disc" : "discs"} in the grid`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as FourRowPacket | undefined;
    const W = 720;
    const H = 600;
    const C = Math.min((W - 60) / s.cols, (H - 70) / s.rows);
    const ox = (W - C * s.cols) / 2;
    const oy = 18;
    const xy = (cell: number) => [ox + Math.floor(cell / s.rows) * C + C / 2, oy + (s.rows - 1 - (cell % s.rows)) * C + C / 2] as const;
    const win = new Set((pk?.won ?? []).flat().map((x) => parseCell(s.rows, x)));
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="fr-svg" role="img" aria-label="Four in a Row grid">`;
    svg += `<rect x="${ox - 10}" y="${oy - 10}" width="${C * s.cols + 20}" height="${C * s.rows + 20}" rx="10" class="fr-rack"/>`;
    for (let cell = 0; cell < s.cols * s.rows; cell++) {
      const [x, y] = xy(cell);
      const c = s.grid[cell];
      svg += `<circle cx="${x}" cy="${y}" r="${C * 0.4}" class="fr-hole"/>`;
      if (!c) continue;
      const last = move && !move.pop && pk?.cell === cellName(s.rows, cell);
      const anim = v.animate && !v.reducedMotion && last ? " fr-drop" : "";
      svg += `<circle cx="${x}" cy="${y}" r="${C * 0.37}" class="bg-ck ${c === 1 ? "ck-dark" : "ck-light"}${last ? " ck-ring" : ""}${anim}"><title>${cellName(s.rows, cell)}</title></circle>`;
    }
    if (win.size) {
      const ln = [...win];
      const pts = ln.map(xy).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const [a, b] = [pts[0], pts[pts.length - 1]];
      svg += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="fr-win"/>`;
    }
    if (move?.pop) {
      const [x] = xy(move.col * s.rows);
      svg += `<path d="M${x - 14} ${oy + C * s.rows + 14} l14 14 l14 -14" class="fr-pull"/>`;
    }
    for (let c = 0; c < s.cols; c++) {
      const hot = move && move.col === c ? " fr-col-hot" : "";
      svg += `<text x="${ox + c * C + C / 2}" y="${H - 14}" class="fr-coord${hot}">${"abcdefghi"[c]}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/fourrow.ts", import.meta.url), { type: "module" }),
};
