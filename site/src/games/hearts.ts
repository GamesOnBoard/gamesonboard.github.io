import { heartsGuide } from "../../../src/games/hearts/guide";
import { applyMove, cardName, initialState, PLAYER_NAMES, suitOf, type HeartsState } from "../../../src/games/hearts/engine";
import { strategyTags, type HeartsPacket } from "../../../src/games/hearts/explain";
import { PRESETS, SWITCHES, type HeartsOptions } from "../../../src/games/hearts/options";
import { heartsRules } from "../../../src/games/hearts/rules-text";
import type { HeartsReplay } from "../../../src/games/hearts/simulate";
import type { GameAdapter } from "../viewer/types";

const COLORS = ["#2a2e33", "#9a4a32", "#d8ccb4", "#2f6f8f"];
const DEEP = ["#3a4047", "#6b2f1e", "#a89a7d", "#1e4a60"];
const CW = 40;
const CH = 58;

function card(c: number, x: number, y: number, cls = ""): string {
  const name = cardName(c);
  const red = suitOf(c) === 1 || suitOf(c) === 3 ? " hc-red" : "";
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

export const hearts: GameAdapter<HeartsOptions, HeartsState, HeartsReplay> = {
  id: "hearts",
  title: "Hearts",
  guide: heartsGuide,
  playerNames: PLAYER_NAMES as unknown as readonly [string, string],
  presets: PRESETS,
  presetLabels: { quick: "Short match", classic: "Classic", jack: "Jack of diamonds" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: heartsRules,
  initial: (r, o) => initialState(o, r ? r.seed : 1),
  apply: (s, m) => applyMove(s, m.move),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as HeartsPacket),
  startText: (_r, o) => ({
    what: `I sit South. ${o.passing ? "First we each pass three cards, then whoever holds the 2♣ leads." : "Whoever holds the 2♣ leads the first trick."} Press Play or the right arrow key to follow the game.`,
    why: "All four hands are shown face up so you can follow every decision. Low score wins.",
    ruleIds: ["deal", "pass", "first", "score"],
  }),
  aspect: 1,
  seats: () => [0, 1, 2, 3],
  seatSide: (p) => (p === 1 || p === 2 ? "top" : "bottom"),
  seatColor: (p) => COLORS[p],
  botLook: (p) => ({ face: COLORS[p], feature: p === 2 ? "#22262b" : "#f6f1e7", ring: DEEP[p] }),
  piecesLabel(s, p) {
    const now = s.taken[p].reduce((a, c) => a + (suitOf(c) === 3 ? 1 : c === 36 ? 13 : 0), 0);
    return `${s.scores[p]} pts${now ? ` · ${now} this hand` : ""}`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as HeartsPacket | undefined;
    let svg = `<svg viewBox="0 0 680 680" class="hc-svg" role="img" aria-label="Hearts table">`;
    svg += `<rect width="680" height="680" rx="12" class="hc-felt"/>`;
    svg += `<circle cx="340" cy="340" r="120" class="hc-ring"/>`;
    const marked = new Set<number>();
    if (s.phase === "pass") s.passing.forEach((p) => p?.forEach((c) => marked.add(c)));
    else if (s.tricks.length === 0 && s.trick.length === 0) s.received.forEach((r) => r.forEach((c) => marked.add(c)));
    for (let seat = 0; seat < 4; seat++) {
      const hand = s.hands[seat];
      hand.forEach((c, k) => {
        const [x, y] = handSpot(seat, k, hand.length);
        svg += card(c, x, y, marked.has(c) ? " hc-marked" : "");
      });
      const label = `${PLAYER_NAMES[seat]} · ${s.scores[seat]}`;
      const [lx, ly] = seat === 0 ? [340, 596] : seat === 2 ? [340, 98] : seat === 1 ? [34, 120] : [646, 120];
      svg += `<text x="${lx}" y="${ly}" class="hc-name">${label}</text>`;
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
    if (pk?.trick) svg += `<text x="340" y="462" class="hc-note">${pk.trick.winner} takes it${pk.trick.points ? ` · ${pk.trick.points} pt${pk.trick.points === 1 ? "" : "s"}` : ""}</text>`;
    else if (s.phase === "pass") svg += `<text x="340" y="346" class="hc-note">Passing</text>`;
    if (s.heartsBroken && s.toMove !== -1) svg += `<text x="340" y="230" class="hc-broken">♥ broken</text>`;
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/hearts.ts", import.meta.url), { type: "module" }),
};
