import { urGuide } from "../../../src/games/ur/guide";
import { applyMove, initialState, isRosette, OFF, PLAYER_NAMES, type UrState } from "../../../src/games/ur/engine";
import { strategyTags, type UrPacket } from "../../../src/games/ur/explain";
import { PRESETS, SWITCHES, type UrOptions } from "../../../src/games/ur/options";
import { urRules } from "../../../src/games/ur/rules-text";
import type { UrReplay } from "../../../src/games/ur/simulate";
import type { GameAdapter } from "../viewer/types";

const C = 84;
const OX = 30;
const OY = 54;
const W = OX * 2 + 8 * C + 150;
const H = OY * 2 + 3 * C;

/** Grid column and row of a seat's progress square (1..14). Dark (0) plays the bottom row. */
function spot(seat: number, p: number): [number, number] {
  const own = seat === 0 ? 2 : 0;
  if (p <= 4) return [4 - p, own];
  if (p <= 12) return [p - 5, 1];
  return [20 - p, own];
}

function rosette(x: number, y: number): string {
  let petals = "";
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    petals += `<ellipse cx="${(x + Math.cos(a) * 15).toFixed(1)}" cy="${(y + Math.sin(a) * 15).toFixed(1)}" rx="11" ry="6" transform="rotate(${i * 45} ${(x + Math.cos(a) * 15).toFixed(1)} ${(y + Math.sin(a) * 15).toFixed(1)})" class="ur-petal"/>`;
  }
  return `<g>${petals}<circle cx="${x}" cy="${y}" r="8" class="ur-eye"/></g>`;
}

/** Four pyramid dice; `marked` of them show a white tip. */
function dice(x: number, y: number, roll: number): string {
  let out = "";
  for (let i = 0; i < 4; i++) {
    const cx = x + (i % 2) * 58;
    const cy = y + Math.floor(i / 2) * 58;
    out += `<polygon points="${cx},${cy - 22} ${cx + 24},${cy + 18} ${cx - 24},${cy + 18}" class="ur-die"/>`;
    out += `<line x1="${cx}" y1="${cy - 22}" x2="${cx}" y2="${cy + 18}" class="ur-die-edge"/>`;
    if (i < roll) out += `<circle cx="${cx}" cy="${cy - 14}" r="5.5" class="ur-tip"/>`;
  }
  return out + `<text x="${x + 29}" y="${y + 104}" class="ur-roll">${roll}</text>`;
}

export const ur: GameAdapter<UrOptions, UrState, UrReplay> = {
  id: "ur",
  title: "Royal Game of Ur",
  guide: urGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { standard: "Standard", quick: "5 pieces", open: "No safe square" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: urRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove({ ...s, roll: m.roll }, { roll: m.roll, from: m.from }),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as UrPacket),
  startText: () => ({
    what: "I play Dark, along the bottom row, and I roll first. Press Play or the right arrow key to follow the game.",
    why: "Every piece starts off the board. It enters on your own row, runs the shared middle row, and leaves from your own row again.",
    ruleIds: ["setup", "route", "roll"],
  }),
  aspect: W / H,
  piecesLabel(s, p) {
    const off = s.pieces[p].filter((x) => x === OFF).length;
    const wait = s.pieces[p].filter((x) => x === 0).length;
    return `${off} home · ${wait} waiting`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as UrPacket | undefined;
    const xy = (col: number, row: number) => [OX + col * C + C / 2, OY + row * C + C / 2] as const;
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="ur-svg" role="img" aria-label="Royal Game of Ur board">`;
    svg += `<rect x="${OX - 10}" y="${OY - 10}" width="${4 * C + 20}" height="${3 * C + 20}" rx="10" class="ur-frame"/>`;
    svg += `<rect x="${OX + 4 * C - 10}" y="${OY + C - 10}" width="${2 * C + 20}" height="${C + 20}" class="ur-frame"/>`;
    svg += `<rect x="${OX + 6 * C - 10}" y="${OY - 10}" width="${2 * C + 20}" height="${3 * C + 20}" rx="10" class="ur-frame"/>`;
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 8; col++) {
        if (row !== 1 && (col === 4 || col === 5)) continue;
        const [x, y] = xy(col, row);
        svg += `<rect x="${x - C / 2 + 3}" y="${y - C / 2 + 3}" width="${C - 6}" height="${C - 6}" rx="6" class="ur-sq"/>`;
      }
    // Rosettes: squares 4 and 14 on both own rows, square 8 in the middle.
    const marks = new Set<string>();
    for (const seat of [0, 1]) for (const p of [4, 8, 14]) marks.add(spot(seat, p).join(","));
    for (const k of marks) {
      const [c, r] = k.split(",").map(Number);
      const [x, y] = xy(c, r);
      svg += rosette(x, y);
    }
    // Square numbers along each own row and the middle row (small, in a corner).
    for (const seat of [0, 1])
      for (let p = 1; p <= 14; p++) {
        if (p >= 5 && p <= 12 && seat === 1) continue;
        const [c, r] = spot(seat, p);
        const [x, y] = xy(c, r);
        svg += `<text x="${x - C / 2 + 10}" y="${y - C / 2 + 18}" class="ur-num">${p}</text>`;
      }
    // Where the last move started.
    if (pk && pk.from > 0) {
      const [c, r] = spot(pk.player, pk.from);
      const [x, y] = xy(c, r);
      svg += `<circle cx="${x}" cy="${y}" r="26" class="ur-from"/>`;
    }
    // Pieces on the board.
    for (const seat of [0, 1]) {
      for (const p of new Set(s.pieces[seat])) {
        if (p === 0 || p === OFF) continue;
        const [c, r] = spot(seat, p);
        const [x, y] = xy(c, r);
        const last = pk && pk.player === seat && pk.to === p;
        const anim = last && v.animate && !v.reducedMotion ? " land" : "";
        svg += `<circle cx="${x}" cy="${y}" r="27" class="bg-ck ${seat === 0 ? "ck-dark" : "ck-light"}${last ? " ck-ring" : ""}${anim}"/>`;
        if (isRosette(p)) svg += `<circle cx="${x}" cy="${y}" r="9" class="ur-pip"/>`;
      }
    }
    // Waiting and finished pieces, in the gap beside each own row.
    for (const seat of [0, 1]) {
      const row = seat === 0 ? 2 : 0;
      const wait = s.pieces[seat].filter((x) => x === 0).length;
      const off = s.pieces[seat].filter((x) => x === OFF).length;
      const cls = seat === 0 ? "ck-dark" : "ck-light";
      const [wx, wy] = xy(4, row);
      const [fx, fy] = xy(5, row);
      for (let i = 0; i < wait; i++) svg += `<circle cx="${wx - 22 + (i % 4) * 14}" cy="${wy - 8 + Math.floor(i / 4) * 16}" r="9" class="bg-ck ${cls} ur-small"/>`;
      for (let i = 0; i < off; i++) svg += `<circle cx="${fx - 22 + (i % 4) * 14}" cy="${fy - 8 + Math.floor(i / 4) * 16}" r="9" class="bg-ck ${cls} ur-small"/>`;
      const ly = row === 0 ? wy - 30 : wy + 40;
      svg += `<text x="${wx}" y="${ly}" class="ur-label">Start</text><text x="${fx}" y="${ly}" class="ur-label">Home</text>`;
    }
    if (pk?.captured) {
      const [c, r] = spot(pk.player, pk.to);
      const [x, y] = xy(c, r);
      svg += `<text x="${x + 20}" y="${y - 20}" class="ld-x">✕</text>`;
    }
    if (move) svg += dice(OX + 8 * C + 46, OY + 36, move.roll);
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/ur.ts", import.meta.url), { type: "module" }),
};
