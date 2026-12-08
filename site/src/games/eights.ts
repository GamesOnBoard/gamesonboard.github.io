import { eightsGuide } from "../../../src/games/eights/guide";
import { applyMove, cardName, handValue, initialState, PLAYER_NAMES, suitOf, SUITS, top, type EightsState } from "../../../src/games/eights/engine";
import { strategyTags, type EightsPacket } from "../../../src/games/eights/explain";
import { PRESETS, SWITCHES, type EightsOptions } from "../../../src/games/eights/options";
import { eightsRules } from "../../../src/games/eights/rules-text";
import type { EightsReplay } from "../../../src/games/eights/simulate";
import type { GameAdapter } from "../viewer/types";

const W = 720;
const H = 600;
const CW = 44;
const CH = 64;

function card(c: number, x: number, y: number, cls = ""): string {
  const name = cardName(c);
  const red = suitOf(c) === 1 || suitOf(c) === 3 ? " hc-red" : "";
  return `<g class="hc${red}${cls}" transform="translate(${x} ${y})"><rect width="${CW}" height="${CH}" rx="4"/><text x="4" y="17">${name}</text><text x="${CW / 2}" y="48" class="hc-suit">${name.slice(-1)}</text><title>${name}</title></g>`;
}

function hand(cards: number[], y: number): string {
  const gap = Math.min(CW + 4, (W - 80) / Math.max(1, cards.length));
  const span = (cards.length - 1) * gap + CW;
  return cards.map((c, i) => card(c, W / 2 - span / 2 + i * gap, y)).join("");
}

export const eights: GameAdapter<EightsOptions, EightsState, EightsReplay> = {
  id: "eights",
  title: "Crazy Eights",
  guide: eightsGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { standard: "To 100", drawone: "Draw one", short: "To 50" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: eightsRules,
  initial: (r, o) => initialState(o, r ? r.seed : 1),
  apply: (s, m) => applyMove(s, m.move),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as EightsPacket),
  startText: () => ({
    what: "I sit South and play first. Press Play or the right arrow key to follow the match.",
    why: "Both hands are shown face up so you can follow every decision; the bots cannot see each other's cards.",
    ruleIds: ["deal", "play", "eights"],
  }),
  aspect: W / H,
  seatSide: (p) => (p === 1 ? "top" : "bottom"),
  piecesLabel(s, p) {
    const k = s.hands[p].length;
    return `${s.scores[p]} pts · ${k} ${k === 1 ? "card" : "cards"}`;
  },
  renderBoard(el, v) {
    let s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as EightsPacket | undefined;
    if (pk?.handEnd && v.prev) {
      const prev = v.prev;
      const m = move!.move;
      s = m.kind === "play" ? { ...prev, hands: prev.hands.map((h, i) => (i === pk.player ? h.filter((c) => c !== m.card) : h)), pile: [...prev.pile, m.card], suit: m.suit } : prev;
    }
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="ce-svg" role="img" aria-label="Crazy Eights table">`;
    svg += `<rect width="${W}" height="${H}" rx="12" class="hc-felt"/>`;
    svg += `<text x="${W / 2}" y="22" class="hc-name">North · ${s.scores[1]} pts · hand worth ${handValue(s.hands[1])}</text>`;
    svg += hand(s.hands[1], 34);
    svg += `<text x="${W / 2}" y="${H - 12}" class="hc-name">South · ${s.scores[0]} pts · hand worth ${handValue(s.hands[0])}</text>`;
    svg += hand(s.hands[0], H - 96);
    // Stock and pile
    const cx = W / 2;
    const cy = H / 2 - CH / 2;
    svg += `<g transform="translate(${cx - 90} ${cy})"><rect width="${CW}" height="${CH}" rx="4" class="ce-back"/><text x="${CW / 2}" y="${CH + 18}" class="hc-name">${s.stock.length}</text></g>`;
    const t = top(s);
    const last = move?.move.kind === "play";
    svg += card(t, cx + 20, cy, last ? " hc-last" : "");
    const suitRed = s.suit === 1 || s.suit === 3;
    svg += `<text x="${cx + 110}" y="${cy + 30}" class="ce-suit${suitRed ? " ce-red" : ""}">${SUITS[s.suit]}</text><text x="${cx + 110}" y="${cy + 52}" class="hc-name">to follow</text>`;
    if (pk?.handEnd) {
      const h = pk.handEnd;
      const msg = h.winner === null ? "Blocked · no score" : `${PLAYER_NAMES[h.winner]} ${h.blocked ? "wins the blocked hand" : "goes out"} · +${h.points}`;
      svg += `<rect x="${W / 2 - 170}" y="${H / 2 + 56}" width="340" height="40" rx="10" class="dm-banner"/><text x="${W / 2}" y="${H / 2 + 82}" class="hc-note">${msg}</text>`;
    } else if (pk && pk.kind !== "play") {
      svg += `<text x="${W / 2}" y="${pk.player === 0 ? H - 112 : 120}" class="dm-act">${PLAYER_NAMES[pk.player]} ${pk.kind === "draw" ? "draws" : "passes"}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/eights.ts", import.meta.url), { type: "module" }),
};
