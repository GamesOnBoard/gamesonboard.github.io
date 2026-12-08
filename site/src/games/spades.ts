import { spadesGuide } from "../../../src/games/spades/guide";
import { applyMove, cardName, initialState, PLAYER_NAMES, suitOf, teamOf, TEAM_NAMES, type SpadesState } from "../../../src/games/spades/engine";
import { strategyTags, type SpadesPacket } from "../../../src/games/spades/explain";
import { PRESETS, SWITCHES, type SpadesOptions } from "../../../src/games/spades/options";
import { spadesRules } from "../../../src/games/spades/rules-text";
import type { SpadesReplay } from "../../../src/games/spades/simulate";
import type { GameAdapter } from "../viewer/types";

// Partners share a colour: North and South dark, East and West blue.
const COLORS = ["#2a2e33", "#2f6f8f", "#2a2e33", "#2f6f8f"];
const DEEP = ["#3a4047", "#1e4a60", "#3a4047", "#1e4a60"];
const CW = 40;
const CH = 58;

function card(c: number, x: number, y: number, cls = ""): string {
  const name = cardName(c);
  const red = suitOf(c) === 1 || suitOf(c) === 2 ? " hc-red" : "";
  return `<g class="hc${red}${cls}" transform="translate(${x} ${y})"><rect width="${CW}" height="${CH}" rx="4"/><text x="4" y="17">${name}</text><text x="${CW / 2}" y="44" class="hc-suit">${name.slice(-1)}</text><title>${name}</title></g>`;
}

/** Top-left corner of card k of n in a seat's hand. */
function handSpot(seat: number, k: number, n: number): [number, number] {
  const step = 28;
  const span = (n - 1) * step + CW;
  if (seat === 0) return [340 - span / 2 + k * step, 606];
  if (seat === 2) return [340 - span / 2 + k * step, 16];
  const top = 340 - ((n - 1) * 24 + CH) / 2 + k * 24;
  return [seat === 1 ? 14 : 680 - 14 - CW, top];
}

const TRICK_AT: Array<[number, number]> = [
  [320, 372],
  [252, 311],
  [320, 250],
  [388, 311],
];

export const spades: GameAdapter<SpadesOptions, SpadesState, SpadesReplay> = {
  id: "spades",
  title: "Spades",
  guide: spadesGuide,
  playerNames: PLAYER_NAMES as unknown as readonly [string, string],
  presets: PRESETS,
  presetLabels: { short: "To 250", standard: "To 500", simple: "Simple scoring" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: spadesRules,
  initial: (r, o) => initialState(o, r ? r.seed : 1),
  apply: (s, m) => applyMove(s, m.move),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as SpadesPacket),
  startText: (_r, o) => ({
    what: `I sit South, partnered with North against East and West. Everyone bids first, then we play 13 tricks. Press Play or the right arrow key to follow the game.`,
    why: `All four hands are shown face up so you can follow every decision. First team to ${o.short ? 250 : 500} wins.`,
    ruleIds: ["deal", "bid", "trump", "score"],
  }),
  aspect: 1,
  seats: () => [0, 1, 2, 3],
  seatSide: (p) => (p === 1 || p === 2 ? "top" : "bottom"),
  seatColor: (p) => COLORS[p],
  botLook: (p) => ({ face: COLORS[p], feature: p === 2 ? "#22262b" : "#f6f1e7", ring: DEEP[p] }),
  piecesLabel(s, p) {
    const bid = s.bids[p];
    return `${s.scores[teamOf(p)]} pts · ${bid === null ? "no bid yet" : bid === 0 ? "nil" : `bid ${bid}`} · ${s.won[p]} won`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as SpadesPacket | undefined;
    let svg = `<svg viewBox="0 0 680 680" class="hc-svg" role="img" aria-label="Spades table">`;
    svg += `<rect width="680" height="680" rx="12" class="hc-felt"/>`;
    svg += `<circle cx="340" cy="340" r="120" class="hc-ring"/>`;
    const marked = new Set<number>();
    for (let seat = 0; seat < 4; seat++) {
      const hand = s.hands[seat];
      hand.forEach((c, k) => {
        const [x, y] = handSpot(seat, k, hand.length);
        svg += card(c, x, y, marked.has(c) ? " hc-marked" : "");
      });
      const bid = s.bids[seat];
      const label = `${PLAYER_NAMES[seat]} · ${bid === null ? "–" : bid === 0 ? "nil" : `bid ${bid}`} · won ${s.won[seat]}`;
      const [lx, ly] = seat === 0 ? [340, 596] : seat === 2 ? [340, 98] : seat === 1 ? [34, 120] : [646, 120];
      const anchor = seat === 1 ? ` style="text-anchor:start"` : seat === 3 ? ` style="text-anchor:end"` : "";
      svg += `<text x="${seat === 1 ? 14 : seat === 3 ? 666 : lx}" y="${ly}" class="hc-name"${anchor}>${label}</text>`;
    }
    // The trick on the table: the finished one if this move completed it.
    const lastSeat = pk?.player ?? 0;
    const shown = pk?.trick
      ? pk.trick.cards.map((name, k) => ({ seat: (lastSeat + 1 + k) % 4, name }))
      : s.trick.map((t) => ({ seat: t.seat, name: cardName(t.card) }));
    for (const t of shown) {
      const c = [...Array(52).keys()].find((x) => cardName(x) === t.name)!;
      const [x, y] = TRICK_AT[t.seat];
      const win = pk?.trick && PLAYER_NAMES[t.seat] === pk.trick.winner ? " hc-win" : "";
      const last = move?.move.kind === "play" && t.seat === pk?.player ? " hc-last" : "";
      svg += card(c, x, y, win + last);
    }
    if (pk?.trick) svg += `<text x="340" y="462" class="hc-note">${pk.trick.winner} takes it</text>`;
    else if (s.phase === "bid") svg += `<text x="340" y="346" class="hc-note">Bidding</text>`;
    if (pk?.handEnd) svg += `<text x="340" y="490" class="hc-note">${TEAM_NAMES[0]} ${pk.handEnd.points[0] >= 0 ? "+" : ""}${pk.handEnd.points[0]} · ${TEAM_NAMES[1]} ${pk.handEnd.points[1] >= 0 ? "+" : ""}${pk.handEnd.points[1]}</text>`;
    svg += `<text x="340" y="212" class="hc-name">${TEAM_NAMES[0]} ${s.scores[0]} · ${TEAM_NAMES[1]} ${s.scores[1]}</text>`;
    if (s.spadesBroken && s.toMove !== -1) svg += `<text x="340" y="232" class="hc-broken">♠ broken</text>`;
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/spades.ts", import.meta.url), { type: "module" }),
};
