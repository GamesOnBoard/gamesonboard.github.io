import { dominoGuide } from "../../../src/games/dominoes/guide";
import { applyMove, handPips, initialState, isDouble, placeOnLine, PLAYER_NAMES, TILES, type DominoState, type Placed } from "../../../src/games/dominoes/engine";
import { strategyTags, type DominoPacket } from "../../../src/games/dominoes/explain";
import { PRESETS, SWITCHES, type DominoOptions } from "../../../src/games/dominoes/options";
import { dominoRules } from "../../../src/games/dominoes/rules-text";
import type { DominoReplay } from "../../../src/games/dominoes/simulate";
import type { GameAdapter } from "../viewer/types";

const W = 760;
const H = 620;
const U = 30; // half a tile

const PIP_SPOTS: Record<number, Array<[number, number]>> = {
  0: [],
  1: [[0.5, 0.5]],
  2: [[0.25, 0.25], [0.75, 0.75]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]],
  5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.25, 0.22], [0.75, 0.22], [0.25, 0.5], [0.75, 0.5], [0.25, 0.78], [0.75, 0.78]],
};

function half(x: number, y: number, size: number, n: number, rot: boolean): string {
  return PIP_SPOTS[n]
    .map(([a, b]) => {
      const [px, py] = rot ? [b, a] : [a, b];
      return `<circle cx="${(x + px * size).toFixed(1)}" cy="${(y + py * size).toFixed(1)}" r="${(size * 0.085).toFixed(1)}" class="dm-pip"/>`;
    })
    .join("");
}

/** A tile with `a` on the left/top half and `b` on the right/bottom half. */
function tile(x: number, y: number, a: number, b: number, vertical: boolean, size: number, cls = ""): string {
  const w = vertical ? size : size * 2;
  const h = vertical ? size * 2 : size;
  let out = `<g class="dm-tile${cls}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${size * 0.14}"/>`;
  out += vertical
    ? `<line x1="${x + 4}" y1="${y + size}" x2="${x + size - 4}" y2="${y + size}" class="dm-bar"/>` + half(x, y, size, a, false) + half(x, y + size, size, b, false)
    : `<line x1="${x + size}" y1="${y + 4}" x2="${x + size}" y2="${y + size - 4}" class="dm-bar"/>` + half(x, y, size, a, true) + half(x + size, y, size, b, true);
  return out + `<title>${Math.max(a, b)}-${Math.min(a, b)}</title></g>`;
}

/** Lay the line of play out in rows that snake back and forth. */
function drawLine(line: Placed[], lastTile: number | null, top: number, bottom: number): string {
  const maxW = W - 60;
  const rows: Placed[][] = [[]];
  let width = 0;
  for (const p of line) {
    const w = (isDouble(p.tile) ? U : U * 2) + 4;
    if (width + w > maxW && rows[rows.length - 1].length) {
      rows.push([]);
      width = 0;
    }
    rows[rows.length - 1].push(p);
    width += w;
  }
  const rowH = U * 2 + 14;
  const y0 = (top + bottom) / 2 - (rows.length * rowH) / 2;
  let out = "";
  rows.forEach((row, ri) => {
    const rw = row.reduce((a, p) => a + (isDouble(p.tile) ? U : U * 2) + 4, -4);
    const back = ri % 2 === 1;
    let x = back ? W / 2 + rw / 2 : W / 2 - rw / 2;
    const cy = y0 + ri * rowH + rowH / 2;
    for (const p of row) {
      const dbl = isDouble(p.tile);
      const w = dbl ? U : U * 2;
      const left = back ? x - w : x;
      const cls = p.tile === lastTile ? " dm-last" : "";
      // Going back, the line runs right to left, so the left pip shows on the right.
      if (dbl) out += tile(left, cy - U, p.left, p.right, true, U, cls);
      else out += back ? tile(left, cy - U / 2, p.right, p.left, false, U, cls) : tile(left, cy - U / 2, p.left, p.right, false, U, cls);
      x = back ? x - w - 4 : x + w + 4;
    }
  });
  return out;
}

function drawHand(hand: number[], y: number, vertical = true): string {
  const size = 24;
  const gap = Math.min(size + 8, (W - 80) / Math.max(1, hand.length));
  const span = (hand.length - 1) * gap + size;
  let out = "";
  hand.forEach((t, i) => {
    out += tile(W / 2 - span / 2 + i * gap, y, TILES[t][1], TILES[t][0], vertical, size, " dm-hand");
  });
  return out;
}

export const dominoes: GameAdapter<DominoOptions, DominoState, DominoReplay> = {
  id: "dominoes",
  title: "Dominoes",
  guide: dominoGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { block: "Block", draw: "Draw", long: "To 100" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: dominoRules,
  initial: (r, o) => initialState(o, r ? r.seed : 1),
  apply: (s, m) => applyMove(s, m.move),
  firstMover: (r, o) => initialState(o, r ? r.seed : 1).toMove,
  strategyTags: (p) => strategyTags(p as DominoPacket),
  startText: (r, o) => {
    const first = initialState(o, r ? r.seed : 1).toMove;
    return {
      what: `I sit South. ${PLAYER_NAMES[first]} holds the highest double, so ${first === 0 ? "I lead" : "North leads"}. Press Play or the right arrow key to follow the match.`,
      why: "Both hands are shown face up so you can follow every decision; the bots cannot see each other's tiles.",
      ruleIds: ["deal", "play", "scoring"],
    };
  },
  aspect: W / H,
  seatSide: (p) => (p === 1 ? "top" : "bottom"),
  piecesLabel(s, p) {
    const k = s.hands[p].length;
    return `${s.scores[p]} pts · ${k} ${k === 1 ? "tile" : "tiles"}`;
  },
  renderBoard(el, v) {
    let s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as DominoPacket | undefined;
    // When a move ended the hand, show the finished hand before the new deal.
    let line = s.line;
    let hands = s.hands;
    if (pk?.handEnd && v.prev) {
      const prev = v.prev;
      line = move!.move.kind === "play" ? placeOnLine(prev, move!.move) : prev.line;
      hands = prev.hands.map((h, i) => (move!.move.kind === "play" && i === pk.player ? h.filter((t) => t !== (move!.move as { tile: number }).tile) : h));
      s = { ...prev, line, hands };
    }
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="dm-svg" role="img" aria-label="Dominoes table">`;
    svg += `<rect width="${W}" height="${H}" rx="12" class="hc-felt"/>`;
    svg += `<text x="${W / 2}" y="22" class="hc-name">North · ${s.scores[1]} pts · ${handPips(hands[1])} pips in hand</text>`;
    svg += drawHand(hands[1], 32);
    svg += `<text x="${W / 2}" y="${H - 12}" class="hc-name">South · ${s.scores[0]} pts · ${handPips(hands[0])} pips in hand</text>`;
    svg += drawHand(hands[0], H - 82);
    const last = move?.move.kind === "play" ? move.move.tile : null;
    svg += drawLine(line, last, 100, H - 100);
    const stockLabel = s.options.draw ? `Boneyard: ${s.stock.length}` : `Out of play: ${s.stock.length}`;
    svg += `<text x="22" y="26" class="dm-stock">${stockLabel}</text>`;
    svg += `<text x="${W - 22}" y="26" class="dm-stock dm-right">Hand ${s.hand + 1}</text>`;
    if (pk?.handEnd) {
      const h = pk.handEnd;
      const msg = h.winner === null ? "Blocked: tied, no score" : `${PLAYER_NAMES[h.winner]} ${h.blocked ? "wins the blocked hand" : "goes out"} · +${h.points}`;
      svg += `<rect x="${W / 2 - 170}" y="${H / 2 - 22}" width="340" height="44" rx="10" class="dm-banner"/><text x="${W / 2}" y="${H / 2 + 6}" class="hc-note">${msg}</text>`;
    } else if (pk && pk.kind !== "play") {
      const y = pk.player === 0 ? H - 100 : 118;
      svg += `<text x="${W / 2}" y="${y}" class="dm-act">${PLAYER_NAMES[pk.player]} ${pk.kind === "draw" ? "draws" : "passes"}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/dominoes.ts", import.meta.url), { type: "module" }),
};
