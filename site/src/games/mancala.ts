import { mancalaGuide } from "../../../src/games/mancala/guide";
import { applyMove, initialState, pitName, PLAYER_NAMES, sideSeeds, STORE, type MancalaState } from "../../../src/games/mancala/engine";
import { strategyTags, type MancalaPacket } from "../../../src/games/mancala/explain";
import { PRESETS, SWITCHES, type MancalaOptions } from "../../../src/games/mancala/options";
import { mancalaRules } from "../../../src/games/mancala/rules-text";
import type { MancalaReplay } from "../../../src/games/mancala/simulate";
import type { GameAdapter } from "../viewer/types";

const W = 1000;
const H = 400;
const PIT = 100;
const GAP = 14;
const X0 = 165;

/** Centre of each place on the board: Dark's row at the bottom, stores at the ends. */
function placeXY(i: number): [number, number] {
  if (i === 6) return [W - 80, H / 2];
  if (i === 13) return [80, H / 2];
  if (i < 6) return [X0 + i * (PIT + GAP) + PIT / 2, 280];
  return [X0 + (12 - i) * (PIT + GAP) + PIT / 2, 120];
}

/** Seeds laid out in a small spiral so the count reads at a glance. */
function seedDots(cx: number, cy: number, k: number, radius: number): string {
  let out = "";
  const shown = Math.min(k, 24);
  for (let j = 0; j < shown; j++) {
    const a = j * 2.4;
    const r = Math.min(radius, 7 + 5.2 * Math.sqrt(j));
    out += `<circle cx="${(cx + r * Math.cos(a)).toFixed(1)}" cy="${(cy + r * Math.sin(a)).toFixed(1)}" r="7" class="mc-seed s${j % 3}"/>`;
  }
  return out;
}

export const mancala: GameAdapter<MancalaOptions, MancalaState, MancalaReplay> = {
  id: "mancala",
  title: "Mancala",
  guide: mancalaGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { kalah: "Kalah", oware: "Oware", quick: "Quick Kalah" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: mancalaRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as MancalaPacket),
  startText: (_r, o) => ({
    what: "I play Dark, the bottom row, so I sow first. Press Play or the right arrow key to follow the game.",
    why: `Every pit starts with ${o.seeds} seeds. Seeds travel counter-clockwise: along my row to the right, then back along the top.`,
    ruleIds: ["setup", "sow"],
  }),
  aspect: W / H,
  piecesLabel: (s, p) => `${s.pits[STORE[p]]} in store · ${sideSeeds(s, p as 0 | 1)} on side`,
  renderBoard(el, v) {
    const s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as MancalaPacket | undefined;
    const captured = new Set(pk?.capturedFrom ?? []);
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="mc-svg" role="img" aria-label="Mancala board">`;
    svg += `<rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="60" class="mc-wood"/>`;
    for (let i = 0; i < 14; i++) {
      const [x, y] = placeXY(i);
      const name = pitName(i);
      const isStore = i === 6 || i === 13;
      const cls = move && move.pit === i ? " mc-from" : pk && pk.last === name ? " mc-last" : captured.has(name) ? " mc-taken" : "";
      if (isStore) svg += `<rect x="${x - 50}" y="${y - 130}" width="100" height="260" rx="50" class="mc-pit mc-store${cls}"/>`;
      else svg += `<circle cx="${x}" cy="${y}" r="${PIT / 2}" class="mc-pit${cls}"/>`;
      svg += seedDots(x, y, s.pits[i], isStore ? 38 : 36);
      const labelY = isStore ? 372 : i < 6 ? y + PIT / 2 + 30 : y - PIT / 2 - 14;
      svg += `<text x="${x}" y="${labelY}" class="mc-count">${s.pits[i]}</text>`;
      if (!isStore) svg += `<text x="${x}" y="${i < 6 ? 224 : 188}" class="mc-name">${name}</text>`;
    }
    svg += `<text x="80" y="52" class="mc-label">Light</text><text x="${W - 80}" y="52" class="mc-label">Dark</text>`;
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/mancala.ts", import.meta.url), { type: "module" }),
};
