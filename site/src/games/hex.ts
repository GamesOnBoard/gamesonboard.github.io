import { hexGuide } from "../../../src/games/hex/guide";
import { applyMove, cellName, initialState, PLAYER_NAMES, parseCell, type HexState } from "../../../src/games/hex/engine";
import { strategyTags, type HexPacket } from "../../../src/games/hex/explain";
import { PRESETS, SWITCHES, type HexOptions } from "../../../src/games/hex/options";
import { hexRules } from "../../../src/games/hex/rules-text";
import type { HexReplay } from "../../../src/games/hex/simulate";
import type { GameAdapter } from "../viewer/types";

const COLORS = ["#b8423f", "#2f6f8f"];
const DEEP = ["#7d2a28", "#1e4a60"];
const W = 760;
const H = 470;

function geometry(n: number) {
  const R = Math.min((W - 60) / (Math.sqrt(3) * (n + (n - 1) / 2)), (H - 60) / (1.5 * (n - 1) + 2));
  const w = Math.sqrt(3) * R;
  const ox = (W - w * (n - 1 + (n - 1) / 2)) / 2;
  const oy = (H - 1.5 * R * (n - 1)) / 2;
  const at = (r: number, c: number) => [ox + (c + r / 2) * w, oy + r * 1.5 * R] as const;
  return { R, at };
}

function hexPath(x: number, y: number, R: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    pts.push(`${(x + R * Math.cos(a)).toFixed(1)},${(y + R * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

export const hex: GameAdapter<HexOptions, HexState, HexReplay> = {
  id: "hex",
  title: "Hex",
  guide: hexGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { standard: "11x11", small: "9x9", noswap: "No swap" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: hexRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as HexPacket),
  startText: (_r, o) => ({
    what: `I play Red, joining top and bottom, and I place the first stone.${o.swap ? " Blue may then swap and take it over." : ""} Press Play or the right arrow key to follow the game.`,
    why: "Red owns the top and bottom edges, Blue the left and right. The first chain between a player's own edges wins.",
    ruleIds: ["setup", "place", "win"],
  }),
  aspect: W / H,
  seatColor: (p) => COLORS[p],
  botLook: (p) => ({ face: COLORS[p], feature: "#f6f1e7", ring: DEEP[p] }),
  piecesLabel(s, p) {
    const k = s.cells.filter((x) => x === p + 1).length;
    return `${k} ${k === 1 ? "stone" : "stones"}`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const n = s.n;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as HexPacket | undefined;
    const { R, at } = geometry(n);
    const chain = new Set((pk?.chain ?? []).map((x) => parseCell(n, x)));
    const threat = new Set([...(pk?.winCells ?? []), ...(pk?.foeWinCells ?? [])].map((x) => parseCell(n, x)));
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="hx-svg" role="img" aria-label="Hex board">`;
    // Edge colours: a rhombus split into four triangles behind the cells.
    const k = 1.15;
    const [cx, cy] = at((n - 1) / 2, (n - 1) / 2);
    const corner = (r: number, c: number) => {
      const [x, y] = at(r, c);
      return `${(cx + (x - cx) * (1 + k / n * 2)).toFixed(1)},${(cy + (y - cy) * (1 + k / n * 2)).toFixed(1)}`;
    };
    const TL = corner(0, 0);
    const TR = corner(0, n - 1);
    const BR = corner(n - 1, n - 1);
    const BL = corner(n - 1, 0);
    const C = `${cx},${cy}`;
    svg += `<polygon points="${TL} ${TR} ${C}" fill="${COLORS[0]}"/><polygon points="${BR} ${BL} ${C}" fill="${COLORS[0]}"/>`;
    svg += `<polygon points="${TR} ${BR} ${C}" fill="${COLORS[1]}"/><polygon points="${BL} ${TL} ${C}" fill="${COLORS[1]}"/>`;
    for (let cell = 0; cell < n * n; cell++) {
      const r = Math.floor(cell / n);
      const c = cell % n;
      const [x, y] = at(r, c);
      svg += `<polygon points="${hexPath(x, y, R)}" class="hx-cell${threat.has(cell) ? " hx-threat" : ""}"><title>${cellName(n, cell)}</title></polygon>`;
    }
    if (pk?.swap && pk.swappedFrom) {
      const f = parseCell(n, pk.swappedFrom);
      const [x, y] = at(Math.floor(f / n), f % n);
      svg += `<circle cx="${x}" cy="${y}" r="${R * 0.55}" class="hx-ghost"/>`;
    }
    for (let cell = 0; cell < n * n; cell++) {
      const v0 = s.cells[cell];
      if (!v0) continue;
      const [x, y] = at(Math.floor(cell / n), cell % n);
      const last = pk && pk.cell === cellName(n, cell);
      const anim = v.animate && !v.reducedMotion && last ? " land" : "";
      svg += `<circle cx="${x}" cy="${y}" r="${R * 0.66}" fill="${COLORS[v0 - 1]}" class="hx-stone${chain.has(cell) ? " hx-chain" : ""}${last ? " hx-last" : ""}${anim}"/>`;
    }
    for (let c = 0; c < n; c++) {
      const [x, y] = at(-1, c);
      svg += `<text x="${x}" y="${y + R * 0.6}" class="hx-coord">${"abcdefghijk"[c]}</text>`;
    }
    for (let r = 0; r < n; r++) {
      const [x, y] = at(r, -1);
      svg += `<text x="${x + R * 0.35}" y="${y + 5}" class="hx-coord">${r + 1}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/hex.ts", import.meta.url), { type: "module" }),
};
