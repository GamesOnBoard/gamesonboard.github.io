import { foxGeeseGuide } from "../../../src/games/foxgeese/guide";
import { applyMove, cellName, dirsFrom, geeseLeft, initialState, parseCell, PLAYER_NAMES, POINTS, type FoxGeeseState } from "../../../src/games/foxgeese/engine";
import { strategyTags, type FoxGeesePacket } from "../../../src/games/foxgeese/explain";
import { PRESETS, SWITCHES, type FoxGeeseOptions } from "../../../src/games/foxgeese/options";
import { foxGeeseRules } from "../../../src/games/foxgeese/rules-text";
import type { FoxGeeseReplay } from "../../../src/games/foxgeese/simulate";
import type { GameAdapter } from "../viewer/types";

const W = 640;
const PAD = 60;
const STEP = (W - PAD * 2) / 6;

export const foxgeese: GameAdapter<FoxGeeseOptions, FoxGeeseState, FoxGeeseReplay> = {
  id: "foxgeese",
  title: "Fox and Geese",
  guide: foxGeeseGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { classic: "13 geese", seventeen: "17 geese", straight: "Straight lines" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: foxGeeseRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as FoxGeesePacket),
  startText: () => ({
    what: "I play the geese, so I move first. Press Play or the right arrow key to follow the game.",
    why: "The geese try to trap the fox. The fox tries to jump enough geese that they can no longer trap it.",
    ruleIds: ["setup", "geese", "fox", "win"],
  }),
  aspect: 1,
  piecesLabel(s, p) {
    return p === 0 ? `${geeseLeft(s)} geese` : "1 fox";
  },
  renderBoard(el, v) {
    const s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as FoxGeesePacket | undefined;
    const xy = (c: number) => [PAD + (c % 7) * STEP, PAD + Math.floor(c / 7) * STEP] as const;
    let svg = `<svg viewBox="0 0 ${W} ${W}" class="fg-svg" role="img" aria-label="Fox and Geese board">`;
    svg += `<rect x="10" y="10" width="${W - 20}" height="${W - 20}" rx="14" class="fg-frame"/>`;
    for (const c of POINTS)
      for (const [dr, dc] of dirsFrom(s.options, c)) {
        if (dr < 0 || (dr === 0 && dc < 0)) continue;
        const t = c + dr * 7 + dc;
        const [x1, y1] = xy(c);
        const [x2, y2] = xy(t);
        svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="fg-line"/>`;
      }
    for (const c of POINTS) {
      const [x, y] = xy(c);
      svg += `<circle cx="${x}" cy="${y}" r="6" class="fg-pt"><title>${cellName(c)}</title></circle>`;
    }
    if (pk) {
      const pts = pk.path.map((n) => xy(parseCell(n)));
      svg += `<polyline points="${pts.map(([x, y]) => `${x},${y}`).join(" ")}" class="fg-trail"/>`;
      svg += `<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="${STEP * 0.18}" class="fg-from"/>`;
      for (const t of pk.taken) {
        const [x, y] = xy(parseCell(t));
        svg += `<text x="${x}" y="${y + 9}" class="fg-x">✕</text>`;
      }
    }
    for (const c of POINTS) {
      const val = s.cells[c];
      if (!val) continue;
      const [x, y] = xy(c);
      const last = pk && pk.path[pk.path.length - 1] === cellName(c);
      const anim = last && v.animate && !v.reducedMotion ? " land" : "";
      if (val === 1) svg += `<circle cx="${x}" cy="${y}" r="${STEP * 0.33}" class="fg-goose${last ? " fg-last" : ""}${anim}"><title>Goose on ${cellName(c)}</title></circle>`;
      else
        svg += `<g class="${anim.trim()}"><title>Fox on ${cellName(c)}</title><circle cx="${x}" cy="${y}" r="${STEP * 0.36}" class="fg-fox${last ? " fg-last" : ""}"/><path d="M${x - 13} ${y - 4} L${x - 9} ${y - 17} L${x - 3} ${y - 8} L${x + 3} ${y - 8} L${x + 9} ${y - 17} L${x + 13} ${y - 4} L${x} ${y + 13} Z" class="fg-face"/></g>`;
    }
    for (let k = 0; k < 7; k++) {
      svg += `<text x="${PAD + k * STEP}" y="${W - 18}" class="fg-coord">${"abcdefg"[k]}</text>`;
      svg += `<text x="26" y="${PAD + k * STEP + 5}" class="fg-coord">${7 - k}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/foxgeese.ts", import.meta.url), { type: "module" }),
};
