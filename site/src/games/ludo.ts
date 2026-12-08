import { ludoGuide } from "../../../src/games/ludo/guide";
import { applyMove, HOME, initialState, LAST_TRACK, PLAYER_NAMES, seatsOf, START, trackIndex, YARD, type LudoState } from "../../../src/games/ludo/engine";
import { strategyTags, type LudoPacket } from "../../../src/games/ludo/explain";
import { PRESETS, SWITCHES, type LudoOptions } from "../../../src/games/ludo/options";
import { ludoRules } from "../../../src/games/ludo/rules-text";
import type { LudoReplay } from "../../../src/games/ludo/simulate";
import type { GameAdapter } from "../viewer/types";

const COLORS = ["#b8423f", "#3d7a52", "#c9a23a", "#2f6f8f"];
const DEEP = ["#7d2a28", "#27523a", "#8a6d22", "#1e4a60"];
const C = 40; // cell size in SVG units; the board is 15 x 15 cells

/** Grid cell (column, row) of every track square, clockwise from index 0. */
const TRACK: Array<[number, number]> = (() => {
  const t: Array<[number, number]> = [];
  for (let c = 0; c <= 5; c++) t.push([c, 6]);
  for (let r = 5; r >= 0; r--) t.push([6, r]);
  t.push([7, 0]);
  for (let r = 0; r <= 5; r++) t.push([8, r]);
  for (let c = 9; c <= 14; c++) t.push([c, 6]);
  t.push([14, 7]);
  for (let c = 14; c >= 9; c--) t.push([c, 8]);
  for (let r = 9; r <= 14; r++) t.push([8, r]);
  t.push([7, 14]);
  for (let r = 14; r >= 9; r--) t.push([6, r]);
  for (let c = 5; c >= 0; c--) t.push([c, 8]);
  t.push([0, 7]);
  return t;
})();

/** Home column cells per seat, progress 51..55. */
const COLUMN: Array<Array<[number, number]>> = [
  [13, 12, 11, 10, 9].map((r) => [7, r] as [number, number]),
  [1, 2, 3, 4, 5].map((c) => [c, 7] as [number, number]),
  [1, 2, 3, 4, 5].map((r) => [7, r] as [number, number]),
  [13, 12, 11, 10, 9].map((c) => [c, 7] as [number, number]),
];
/** Top-left cell of each seat's yard. */
const YARD_AT: Array<[number, number]> = [
  [0, 9],
  [0, 0],
  [9, 0],
  [9, 9],
];
/** Where finished tokens gather in the centre. */
const HOME_AT: Array<[number, number]> = [
  [7.5, 8.3],
  [6.7, 7.5],
  [7.5, 6.7],
  [8.3, 7.5],
];

function cellOf(seat: number, p: number, token: number): [number, number] {
  if (p === YARD) {
    const [x, y] = YARD_AT[seat];
    const spots: Array<[number, number]> = [
      [1.9, 1.9],
      [4.1, 1.9],
      [1.9, 4.1],
      [4.1, 4.1],
    ];
    return [(x + spots[token][0]) * C, (y + spots[token][1]) * C];
  }
  if (p === HOME) return [HOME_AT[seat][0] * C, HOME_AT[seat][1] * C];
  const [c, r] = p <= LAST_TRACK ? TRACK[trackIndex(seat, p)] : COLUMN[seat][p - LAST_TRACK - 1];
  return [(c + 0.5) * C, (r + 0.5) * C];
}

const STAR = (cx: number, cy: number) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? 6 : 14;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(" ")}" class="ld-star"/>`;
};

function die(x: number, y: number, n: number): string {
  const s = 46;
  const pips: Record<number, Array<[number, number]>> = {
    1: [[0.5, 0.5]],
    2: [[0.27, 0.27], [0.73, 0.73]],
    3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
    4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
    5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
    6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
  };
  return `<g class="die"><rect x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" rx="9"/>${pips[n]
    .map(([a, b]) => `<circle cx="${x - s / 2 + a * s}" cy="${y - s / 2 + b * s}" r="4.6"/>`)
    .join("")}</g>`;
}

export const ludo: GameAdapter<LudoOptions, LudoState, LudoReplay> = {
  id: "ludo",
  title: "Ludo",
  guide: ludoGuide,
  playerNames: PLAYER_NAMES as unknown as readonly [string, string],
  presets: PRESETS,
  presetLabels: { classic: "Classic", duel: "Two players", blocks: "Blocks" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: ludoRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove({ ...s, die: m.die }, { die: m.die, token: m.token }),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as LudoPacket),
  startText: (_r, o) => ({
    what: `I play Red, so I roll first. ${o.fourPlayers ? "Green, Yellow and Blue follow, clockwise." : "Yellow plays the opposite corner."} Press Play or the right arrow key to follow the game.`,
    why: "Every token starts in its yard and needs a 6 to come out.",
    ruleIds: ["setup", "goal", "enter"],
  }),
  aspect: 1,
  seats: (o) => seatsOf(o),
  seatSide: (p) => (p === 1 || p === 2 ? "top" : "bottom"),
  seatColor: (p) => COLORS[p],
  botLook: (p) => ({ face: COLORS[p], feature: "#f6f1e7", ring: DEEP[p] }),
  meterLabel: "Bots' estimate",
  piecesLabel(s, p) {
    const t = s.tokens[p];
    const home = t.filter((x) => x === HOME).length;
    const out = t.filter((x) => x !== HOME && x !== YARD).length;
    return `${home} home · ${out} out`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const r = v.replay;
    const move = r && v.step > 0 ? r.moves[v.step - 1] : null;
    const p = move?.packet as LudoPacket | undefined;
    const seats = seatsOf(s.options);
    const W = 15 * C;
    let svg = `<svg viewBox="0 0 ${W} ${W}" class="ld-svg" role="img" aria-label="Ludo board">`;
    svg += `<rect width="${W}" height="${W}" class="ld-surface"/>`;
    // Yards
    for (let q = 0; q < 4; q++) {
      const [x, y] = YARD_AT[q];
      const on = seats.includes(q);
      svg += `<rect x="${x * C}" y="${y * C}" width="${6 * C}" height="${6 * C}" fill="${COLORS[q]}" opacity="${on ? 1 : 0.35}"/>`;
      svg += `<rect x="${(x + 0.8) * C}" y="${(y + 0.8) * C}" width="${4.4 * C}" height="${4.4 * C}" rx="14" class="ld-yard-in"/>`;
      for (let t = 0; t < 4; t++) {
        const [cx, cy] = cellOf(q, YARD, t);
        svg += `<circle cx="${cx}" cy="${cy}" r="17" fill="${COLORS[q]}" opacity="${on ? 0.25 : 0.12}"/>`;
      }
    }
    // Track squares
    TRACK.forEach(([c, rr], idx) => {
      const startOf = START.indexOf(idx);
      const fill = startOf >= 0 ? COLORS[startOf] : "none";
      svg += `<rect x="${c * C}" y="${rr * C}" width="${C}" height="${C}" class="ld-cell" fill="${fill}"${startOf >= 0 ? ' fill-opacity="0.85"' : ""}/>`;
      if (START.some((st) => (st + 8) % 52 === idx)) svg += STAR((c + 0.5) * C, (rr + 0.5) * C);
    });
    for (let q = 0; q < 4; q++) {
      for (const [c, rr] of COLUMN[q]) svg += `<rect x="${c * C}" y="${rr * C}" width="${C}" height="${C}" class="ld-cell" fill="${COLORS[q]}" fill-opacity="0.75"/>`;
    }
    // Centre triangles
    const m = 7.5 * C;
    const a = 6 * C;
    const b = 9 * C;
    svg += `<polygon points="${a},${b} ${b},${b} ${m},${m}" fill="${COLORS[0]}"/>`;
    svg += `<polygon points="${a},${a} ${a},${b} ${m},${m}" fill="${COLORS[1]}"/>`;
    svg += `<polygon points="${a},${a} ${b},${a} ${m},${m}" fill="${COLORS[2]}"/>`;
    svg += `<polygon points="${b},${a} ${b},${b} ${m},${m}" fill="${COLORS[3]}"/>`;
    // Last move: where the token came from
    if (move && p && move.token >= 0 && v.prev) {
      const [fx, fy] = cellOf(p.player, p.from, move.token);
      svg += `<circle cx="${fx}" cy="${fy}" r="16" class="ld-from"/>`;
    }
    // Tokens, offset when several share a spot
    const groups = new Map<string, Array<{ q: number; t: number }>>();
    for (const q of seats) {
      s.tokens[q].forEach((pos, t) => {
        const [x, y] = cellOf(q, pos, t);
        const k = `${Math.round(x)},${Math.round(y)}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k)!.push({ q, t });
      });
    }
    for (const [k, list] of groups) {
      const [x, y] = k.split(",").map(Number);
      list.forEach(({ q, t }, i) => {
        const n = list.length;
        const off = n > 1 ? (i - (n - 1) / 2) * (n > 2 ? 7 : 9) : 0;
        const moved = move && p && p.player === q && move.token === t;
        const land = moved && v.animate && !v.reducedMotion ? " land" : "";
        const rad = n > 2 ? 11 : 13;
        svg += `<circle cx="${x + off}" cy="${y - off * 0.4}" r="${rad + 2.5}" class="ld-under"/>`;
        svg += `<circle cx="${x + off}" cy="${y - off * 0.4}" r="${rad}" fill="${COLORS[q]}" class="ld-token${moved ? " ld-moved" : ""}${land}"/>`;
      });
    }
    // Captured tokens: a faint mark where they were taken
    if (p && p.captured.length && move) {
      const [x, y] = cellOf(p.player, p.to, move.token);
      svg += `<text x="${x + 15}" y="${y - 10}" class="ld-x">✕</text>`;
    }
    // The die, in the mover's yard
    const mover = p ? p.player : 0;
    const dieVal = move ? move.die : null;
    if (dieVal) {
      const [x, y] = YARD_AT[mover];
      svg += die((x + 3) * C, (y + 3) * C, dieVal);
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/ludo.ts", import.meta.url), { type: "module" }),
};
