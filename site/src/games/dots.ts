import { dotsGuide } from "../../../src/games/dots/guide";
import { applyMove, boxSides, initialState, lineEnds, PLAYER_NAMES, type DotsState } from "../../../src/games/dots/engine";
import { strategyTags, type DotsPacket } from "../../../src/games/dots/explain";
import { PRESETS, SWITCHES, type DotsOptions } from "../../../src/games/dots/options";
import { dotsRules } from "../../../src/games/dots/rules-text";
import type { DotsReplay } from "../../../src/games/dots/simulate";
import type { GameAdapter } from "../viewer/types";

export const dots: GameAdapter<DotsOptions, DotsState, DotsReplay> = {
  id: "dots",
  title: "Dots and Boxes",
  guide: dotsGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { small: "3x3", large: "5x5", border: "Border drawn" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: dotsRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as DotsPacket),
  startText: () => ({
    what: "I play Dark, so I draw the first line. Press Play or the right arrow key to follow the game.",
    why: "Each line joins two neighbouring dots. Close the fourth side of a box to claim it and draw again.",
    ruleIds: ["setup", "draw", "claim"],
  }),
  aspect: 1,
  piecesLabel: (s, p) => `${s.score[p]} ${s.score[p] === 1 ? "box" : "boxes"}`,
  renderBoard(el, v) {
    const s = v.state;
    const n = s.n;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as DotsPacket | undefined;
    const gifts = new Set(pk?.handsOver ?? []);
    const O = 60;
    const C = 560 / n;
    const X = (c: number) => O + c * C;
    const Y = (r: number) => O + (n - r) * C;
    let svg = `<svg viewBox="0 0 680 680" class="db-svg" role="img" aria-label="Dots and Boxes grid">`;
    svg += `<rect x="0" y="0" width="680" height="680" class="db-paper"/>`;
    boxSides(n).forEach((_, b) => {
      const c = b % n;
      const r = Math.floor(b / n);
      const own = s.owner[b];
      const name = "abcdef"[c] + String(r + 1);
      if (own >= 0) {
        const fresh = pk?.claimed.includes(name) ? " db-fresh" : "";
        svg += `<rect x="${X(c) + 6}" y="${Y(r + 1) + 6}" width="${C - 12}" height="${C - 12}" rx="6" class="db-box ${own === 0 ? "db-dark" : "db-light"}${fresh}"/>`;
        svg += `<circle cx="${X(c) + C / 2}" cy="${Y(r) - C / 2}" r="${C * 0.2}" class="bg-ck ${own === 0 ? "ck-dark" : "ck-light"}"/>`;
      } else if (gifts.has(name)) {
        svg += `<rect x="${X(c) + 6}" y="${Y(r + 1) + 6}" width="${C - 12}" height="${C - 12}" rx="6" class="db-gift"/>`;
      }
    });
    const lastLine = move ? move.line : -1;
    for (let i = 0; i < s.lines.length; i++) {
      const [[c1, r1], [c2, r2]] = lineEnds(n, i);
      const drawn = s.lines[i];
      const cls = i === lastLine ? "db-line db-last" : drawn ? "db-line" : "db-ghost";
      svg += `<line x1="${X(c1)}" y1="${Y(r1)}" x2="${X(c2)}" y2="${Y(r2)}" class="${cls}"/>`;
    }
    for (let c = 0; c <= n; c++) for (let r = 0; r <= n; r++) svg += `<circle cx="${X(c)}" cy="${Y(r)}" r="9" class="db-dot"/>`;
    for (let k = 0; k <= n; k++) {
      svg += `<text x="${X(k)}" y="668" class="db-coord">${"abcdef"[k]}</text>`;
      svg += `<text x="22" y="${Y(k) + 6}" class="db-coord">${k + 1}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/dots.ts", import.meta.url), { type: "module" }),
};
