import { gomokuGuide } from "../../../src/games/gomoku/guide";
import { applyMove, initialState, LETTERS, parsePoint, PLAYER_NAMES, pointName, type GomokuState } from "../../../src/games/gomoku/engine";
import { strategyTags, type GomokuPacket } from "../../../src/games/gomoku/explain";
import { PRESETS, SWITCHES, type GomokuOptions } from "../../../src/games/gomoku/options";
import { gomokuRules } from "../../../src/games/gomoku/rules-text";
import type { GomokuReplay } from "../../../src/games/gomoku/simulate";
import type { GameAdapter } from "../viewer/types";

export const gomoku: GameAdapter<GomokuOptions, GomokuState, GomokuReplay> = {
  id: "gomoku",
  title: "Gomoku",
  guide: gomokuGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { freestyle: "Freestyle", exact: "Exactly five", big: "19x19" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: gomokuRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as GomokuPacket),
  startText: () => ({
    what: "I play Black, so I place the first stone. Press Play or the right arrow key to follow the game.",
    why: "The board starts empty. Five stones in an unbroken line wins.",
    ruleIds: ["setup", "place", "win"],
  }),
  aspect: 1,
  piecesLabel(s, p) {
    const k = s.board.filter((x) => x === (p === 0 ? 1 : 2)).length;
    return `${k} ${k === 1 ? "stone" : "stones"}`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const n = s.n;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as GomokuPacket | undefined;
    const O = 44;
    const C = (680 - 2 * O) / (n - 1);
    const xy = (pt: number) => [O + (pt % n) * C, O + Math.floor(pt / n) * C] as const;
    let svg = `<svg viewBox="0 0 680 680" class="go-svg" role="img" aria-label="Gomoku board">`;
    svg += `<rect width="680" height="680" class="go-wood"/>`;
    for (let k = 0; k < n; k++) {
      svg += `<line x1="${O}" y1="${O + k * C}" x2="${O + (n - 1) * C}" y2="${O + k * C}" class="go-grid"/>`;
      svg += `<line x1="${O + k * C}" y1="${O}" x2="${O + k * C}" y2="${O + (n - 1) * C}" class="go-grid"/>`;
    }
    const stars = n === 15 ? [3, 7, 11] : [3, 9, 15];
    for (const r of stars) for (const c of stars) svg += `<circle cx="${O + c * C}" cy="${O + r * C}" r="4" class="go-star"/>`;
    for (let i = 0; i < n * n; i++) {
      const c = s.board[i];
      if (!c) continue;
      const [x, y] = xy(i);
      const last = move && move.pt === i;
      const anim = v.animate && !v.reducedMotion && last ? " land" : "";
      svg += `<circle cx="${x}" cy="${y}" r="${C * 0.46}" class="bg-ck ${c === 1 ? "ck-dark" : "ck-light"}${anim}"><title>${pointName(n, i)}</title></circle>`;
      if (last) svg += `<circle cx="${x}" cy="${y}" r="${C * 0.14}" class="go-last"/>`;
    }
    if (pk?.won.length) {
      const a = xy(parsePoint(n, pk.won[0]));
      const b = xy(parsePoint(n, pk.won[pk.won.length - 1]));
      svg += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="fr-win"/>`;
    }
    for (const t of pk?.fours ?? []) {
      const [x, y] = xy(parsePoint(n, t));
      svg += `<circle cx="${x}" cy="${y}" r="${C * 0.3}" class="go-threat"/>`;
    }
    for (let k = 0; k < n; k++) {
      svg += `<text x="${O + k * C}" y="674" class="go-coord">${LETTERS[k]}</text>`;
      svg += `<text x="14" y="${O + k * C + 5}" class="go-coord">${n - k}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/gomoku.ts", import.meta.url), { type: "module" }),
};
