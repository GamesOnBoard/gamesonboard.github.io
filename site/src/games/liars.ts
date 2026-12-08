import { liarsGuide } from "../../../src/games/liars/guide";
import { applyMove, bidText, initialState, PLAYER_NAMES, rollDice, startDice, type LiarsState } from "../../../src/games/liars/engine";
import { strategyTags, type LiarsPacket } from "../../../src/games/liars/explain";
import { PRESETS, SWITCHES, type LiarsOptions } from "../../../src/games/liars/options";
import { liarsRules } from "../../../src/games/liars/rules-text";
import type { LiarsReplay } from "../../../src/games/liars/simulate";
import { mulberry32 } from "../../../src/core/rng";
import type { GameAdapter } from "../viewer/types";

const W = 720;
const H = 560;
const PIPS: Record<number, Array<[number, number]>> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
};

function die(x: number, y: number, n: number, s: number, cls: string): string {
  return `<g class="yc-die${cls}"><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * 0.18}"/>${PIPS[n]
    .map(([a, b]) => `<circle cx="${x + a * s}" cy="${y + b * s}" r="${s * 0.09}"/>`)
    .join("")}</g>`;
}

const fallbackDice = (o: LiarsOptions) => {
  const rng = mulberry32(1);
  return [rollDice(rng, startDice(o)), rollDice(rng, startDice(o))];
};

export const liars: GameAdapter<LiarsOptions, LiarsState, LiarsReplay> = {
  id: "liars",
  title: "Liar's Dice",
  guide: liarsGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { standard: "Ones wild", plain: "No wilds", spot: "Spot on" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: liarsRules,
  initial: (r, o) => initialState(o, r ? r.startDice : fallbackDice(o)),
  apply: (s, m) => applyMove(s, m.move),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as LiarsPacket),
  startText: () => ({
    what: "I play Dark and make the first bid. Press Play or the right arrow key to follow the game.",
    why: "Both cups are shown open here so you can follow the bluffs; each bot sees only its own dice.",
    ruleIds: ["setup", "open", "raise"],
  }),
  aspect: W / H,
  piecesLabel(s, p) {
    const k = s.dice[p].length;
    return `${k} ${k === 1 ? "die" : "dice"}`;
  },
  renderBoard(el, v) {
    let s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as LiarsPacket | undefined;
    // On a challenge, show the dice that were lifted, not the new round's.
    const reveal = pk && pk.kind !== "bid" && v.prev ? v.prev : null;
    if (reveal) s = { ...s, dice: reveal.dice };
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="lq-svg" role="img" aria-label="Liar's Dice table">`;
    svg += `<rect width="${W}" height="${H}" rx="12" class="hc-felt"/>`;
    const face = reveal ? reveal.bid!.f : null;
    const counts = (d: number) => face !== null && (d === face || (s.options.wildOnes && d === 1 && face !== 1));
    for (const seat of [1, 0]) {
      const y = seat === 1 ? 40 : H - 130;
      svg += `<rect x="150" y="${y - 14}" width="420" height="104" rx="16" class="lq-cup"/>`;
      svg += `<text x="166" y="${y + 6}" class="lq-name">${PLAYER_NAMES[seat]}'s cup</text>`;
      s.dice[seat].forEach((d, i) => {
        svg += die(170 + i * 76, y + 18, d, 56, counts(d) ? " yc-kept" : reveal ? " lq-dim" : "");
      });
    }
    // Bids this round, newest last.
    const bids = reveal ? reveal.bids : s.bids;
    const shown = bids.slice(-5);
    svg += `<text x="${W / 2}" y="${H / 2 - 64}" class="lq-head">${bids.length ? "Bids this round" : "New round"}</text>`;
    shown.forEach((b, i) => {
      const last = i === shown.length - 1;
      svg += `<text x="${W / 2}" y="${H / 2 - 34 + i * 26}" class="lq-bid${last ? " lq-last" : ""}">${PLAYER_NAMES[b.by]}: ${bidText(b)}</text>`;
    });
    if (reveal && pk) {
      const msg = `${pk.kind === "liar" ? "Liar!" : "Spot on!"} ${pk.actual} counted · ${PLAYER_NAMES[pk.loser!]} loses a die`;
      svg += `<rect x="${W / 2 - 200}" y="${H / 2 + 68}" width="400" height="40" rx="10" class="dm-banner"/><text x="${W / 2}" y="${H / 2 + 94}" class="hc-note">${msg}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/liars.ts", import.meta.url), { type: "module" }),
};
