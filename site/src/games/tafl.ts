import { taflGuide } from "../../../src/games/tafl/guide";
import { applyMove, cellName, corners, initialState, KING, parseCell, PLAYER_NAMES, throne, type TaflState } from "../../../src/games/tafl/engine";
import { strategyTags, type TaflPacket } from "../../../src/games/tafl/explain";
import { PRESETS, SWITCHES, type TaflOptions } from "../../../src/games/tafl/options";
import { taflRules } from "../../../src/games/tafl/rules-text";
import type { TaflReplay } from "../../../src/games/tafl/simulate";
import type { GameAdapter } from "../viewer/types";

const W = 640;

export const tafl: GameAdapter<TaflOptions, TaflState, TaflReplay> = {
  id: "tafl",
  title: "Tafl",
  guide: taflGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { brandubh: "Brandubh 7x7", tablut: "Tablut 9x9", strong: "Strong king" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: taflRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as TaflPacket),
  startText: (_r, o) => ({
    what: `I command the attackers, so I move first. ${o.edgeEscape ? "The king wins by reaching any edge square." : "The king wins by reaching a corner."} Press Play or the right arrow key to follow the game.`,
    why: "The dark attackers try to trap the king. The light defenders try to get him out.",
    ruleIds: ["setup", "move", "win"],
  }),
  aspect: 1,
  piecesLabel(s, p) {
    const k = s.cells.filter((v) => (p === 0 ? v === 1 : v === 2)).length;
    return p === 0 ? `${k} attackers` : `${k} defenders${s.cells.includes(KING) ? " + king" : ""}`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const n = s.n;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as TaflPacket | undefined;
    const pad = 34;
    const C = (W - pad * 2) / n;
    const xy = (c: number) => [pad + (c % n) * C + C / 2, pad + Math.floor(c / n) * C + C / 2] as const;
    let svg = `<svg viewBox="0 0 ${W} ${W}" class="tf-svg" role="img" aria-label="Tafl board">`;
    svg += `<rect x="${pad - 8}" y="${pad - 8}" width="${C * n + 16}" height="${C * n + 16}" rx="8" class="tf-frame"/>`;
    const special = new Set([throne(n), ...(s.options.edgeEscape ? [] : corners(n))]);
    const routes = new Set((pk?.routes ?? []).map((x) => parseCell(n, x)));
    for (let c = 0; c < n * n; c++) {
      const [x, y] = xy(c);
      const cls = special.has(c) ? " tf-special" : s.options.edgeEscape && (c % n === 0 || c % n === n - 1 || c < n || c >= n * (n - 1)) ? " tf-edge" : "";
      svg += `<rect x="${x - C / 2}" y="${y - C / 2}" width="${C}" height="${C}" class="tf-sq${cls}${routes.has(c) ? " tf-route" : ""}"><title>${cellName(n, c)}</title></rect>`;
      if (special.has(c)) svg += `<path d="M${x - C * 0.28} ${y - C * 0.28} L${x + C * 0.28} ${y + C * 0.28} M${x + C * 0.28} ${y - C * 0.28} L${x - C * 0.28} ${y + C * 0.28}" class="tf-mark"/>`;
    }
    if (pk) {
      const f = parseCell(n, pk.from);
      const t = parseCell(n, pk.to);
      const [fx, fy] = xy(f);
      const [tx, ty] = xy(t);
      svg += `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" class="tf-trail"/><circle cx="${fx}" cy="${fy}" r="${C * 0.16}" class="tf-from"/>`;
      for (const cap of pk.captured) {
        const [cx, cy] = xy(parseCell(n, cap));
        svg += `<text x="${cx}" y="${cy + 9}" class="tf-x">✕</text>`;
      }
    }
    for (let c = 0; c < n * n; c++) {
      const val = s.cells[c];
      if (!val) continue;
      const [x, y] = xy(c);
      const last = pk && pk.to === cellName(n, c);
      const anim = last && v.animate && !v.reducedMotion ? " land" : "";
      const cls = val === 1 ? "ck-dark" : "ck-light";
      svg += `<circle cx="${x}" cy="${y}" r="${C * 0.36}" class="bg-ck ${cls}${last ? " ck-ring" : ""}${anim}"/>`;
      if (val === KING) svg += `<path d="M${x - C * 0.17} ${y + C * 0.1} L${x - C * 0.17} ${y - C * 0.1} L${x - C * 0.08} ${y} L${x} ${y - C * 0.14} L${x + C * 0.08} ${y} L${x + C * 0.17} ${y - C * 0.1} L${x + C * 0.17} ${y + C * 0.1} Z" class="tf-crown"/>`;
    }
    for (let k = 0; k < n; k++) {
      svg += `<text x="${pad + k * C + C / 2}" y="${W - 8}" class="tf-coord">${"abcdefghi"[k]}</text>`;
      svg += `<text x="14" y="${pad + k * C + C / 2 + 5}" class="tf-coord">${n - k}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/tafl.ts", import.meta.url), { type: "module" }),
};
