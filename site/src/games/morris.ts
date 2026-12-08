import { morrisGuide } from "../../../src/games/morris/guide";
import {
  applyMove,
  initialState,
  lines,
  onBoard,
  parsePoint,
  PLAYER_NAMES,
  pointName,
  pointXY,
  type MorrisState,
} from "../../../src/games/morris/engine";
import { strategyTags, type MorrisPacket } from "../../../src/games/morris/explain";
import { PRESETS, SWITCHES, type MorrisOptions } from "../../../src/games/morris/options";
import { morrisRules } from "../../../src/games/morris/rules-text";
import type { MorrisReplay } from "../../../src/games/morris/simulate";
import type { GameAdapter } from "../viewer/types";

const S = 96; // grid step in SVG units
const O = 62; // margin
const at = (i: number) => {
  const [c, r] = pointXY(i);
  return [O + c * S, O + r * S] as const;
};

export const morris: GameAdapter<MorrisOptions, MorrisState, MorrisReplay> = {
  id: "morris",
  title: "Nine Men's Morris",
  guide: morrisGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { nine: "Nine men's", twelve: "Twelve men's", strict: "No flying" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: morrisRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as MorrisPacket),
  startText: (_r, o) => ({
    what: "I play Dark, so I place the first piece. Press Play or the right arrow key to follow the game.",
    why: `The board starts empty. Each side has ${o.twelve ? 12 : 9} pieces to place before anything can move.`,
    ruleIds: ["setup", "place", "mill"],
  }),
  aspect: 1,
  piecesLabel(s, p) {
    const hand = s.inHand[p];
    return `${onBoard(s, p as 0 | 1)} on board${hand ? ` · ${hand} in hand` : ""}`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const p = move?.packet as MorrisPacket | undefined;
    let svg = `<svg viewBox="0 0 700 700" class="mm-svg" role="img" aria-label="Morris board">`;
    svg += `<rect x="8" y="8" width="684" height="684" rx="8" class="mm-surface"/>`;
    for (const ln of lines(s.options)) {
      const [x1, y1] = at(ln[0]);
      const [x2, y2] = at(ln[2]);
      svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="mm-line"/>`;
    }
    if (p) {
      for (const mill of p.mills) {
        const a = at(parsePoint(mill[0]));
        const b = at(parsePoint(mill[2]));
        svg += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="mm-mill"/>`;
      }
    }
    for (let i = 0; i < 24; i++) {
      const [x, y] = at(i);
      svg += `<circle cx="${x}" cy="${y}" r="9" class="mm-dot"/>`;
      if (move && move.from === i) svg += `<circle cx="${x}" cy="${y}" r="30" class="mm-from"/>`;
      const c = s.board[i];
      if (c !== 0) {
        const ring = move && move.to === i ? " ck-ring" : "";
        const land = v.animate && move && move.to === i && !v.reducedMotion ? " land" : "";
        svg += `<circle cx="${x}" cy="${y}" r="31" class="bg-ck ${c === 1 ? "ck-dark" : "ck-light"}${ring}${land}"><title>${pointName(i)}</title></circle>`;
      } else if (move && move.remove === i && v.prev) {
        svg += `<circle cx="${x}" cy="${y}" r="31" class="bg-ck ${v.prev.board[i] === 1 ? "ck-dark" : "ck-light"} ghost-ck"/><text x="${x}" y="${y + 9}" class="mm-x">✕</text>`;
      }
    }
    // Coordinates along the left and bottom edges.
    for (let k = 0; k < 7; k++) {
      svg += `<text x="${O + k * S}" y="690" class="mm-coord">${"abcdefg"[k]}</text>`;
      svg += `<text x="20" y="${O + k * S + 6}" class="mm-coord">${7 - k}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/morris.ts", import.meta.url), { type: "module" }),
};
