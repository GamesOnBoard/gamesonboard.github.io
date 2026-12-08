import { ginGuide } from "../../../src/games/gin/guide";
import { applyMove, bestMelds, cardName, initialState, PLAYER_NAMES, suitOf, target, type GinState } from "../../../src/games/gin/engine";
import { strategyTags, type GinPacket } from "../../../src/games/gin/explain";
import { PRESETS, SWITCHES, type GinOptions } from "../../../src/games/gin/options";
import { ginRules } from "../../../src/games/gin/rules-text";
import type { GinReplay } from "../../../src/games/gin/simulate";
import type { GameAdapter } from "../viewer/types";

const W = 720;
const H = 600;
const CW = 44;
const CH = 64;

function card(c: number, x: number, y: number, cls = ""): string {
  const name = cardName(c);
  const red = suitOf(c) === 1 || suitOf(c) === 2 ? " hc-red" : "";
  return `<g class="hc${red}${cls}" transform="translate(${x} ${y})"><rect width="${CW}" height="${CH}" rx="4"/><text x="4" y="17">${name}</text><text x="${CW / 2}" y="48" class="hc-suit">${name.slice(-1)}</text><title>${name}</title></g>`;
}

/** A hand laid out meld by meld, with deadwood last and dimmed. */
function hand(melds: number[][], loose: number[], y: number, mark: Set<number>): string {
  const groups = [...melds, loose].filter((g) => g.length);
  const n = groups.reduce((a, g) => a + g.length, 0);
  const gapGroup = 14;
  const step = Math.min(CW + 2, (W - 60 - gapGroup * (groups.length - 1) - CW) / Math.max(1, n - 1));
  const span = (n - 1) * step + CW + gapGroup * (groups.length - 1);
  let x = W / 2 - span / 2;
  let out = "";
  groups.forEach((g, gi) => {
    const isLoose = gi === groups.length - 1 && loose.length > 0;
    for (const c of g) {
      out += card(c, x, y, (isLoose ? " gn-loose" : "") + (mark.has(c) ? " hc-last" : ""));
      x += step;
    }
    x += gapGroup;
  });
  return out;
}

export const gin: GameAdapter<GinOptions, GinState, GinReplay> = {
  id: "gin",
  title: "Gin Rummy",
  guide: ginGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { short: "To 50", standard: "To 100", ginonly: "Gin only" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: ginRules,
  initial: (r, o) => initialState(o, r ? r.seed : 1),
  apply: (s, m) => applyMove(s, m.move),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as GinPacket),
  startText: (_r, o) => ({
    what: "I sit South and play first. Each turn: take a card, then throw one. Press Play or the right arrow key to follow the match.",
    why: `Both hands are shown face up, sorted into melds with loose cards (deadwood) dimmed on the right; the bots cannot see each other's cards. First to ${target(o)} wins.`,
    ruleIds: ["deal", "melds", "draw", "knock"],
  }),
  aspect: W / H,
  seatSide: (p) => (p === 1 ? "top" : "bottom"),
  piecesLabel(s, p) {
    return `${s.scores[p]} pts`;
  },
  renderBoard(el, v) {
    let s = v.state;
    const scores = v.state.scores;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as GinPacket | undefined;
    const end = pk?.handEnd && v.prev ? s.lastHand : null;
    if (end && v.prev) {
      // Show the hands as they were laid down, not the next deal.
      const m = move!.move;
      const prev = v.prev;
      s = m.kind === "discard" ? { ...prev, hands: prev.hands.map((h, i) => (i === pk!.player ? h.filter((c) => c !== m.card) : h)), discard: [...prev.discard, m.card] } : prev;
    }
    const mark = new Set<number>();
    if (move?.move.kind === "draw" && pk?.player !== undefined && v.prev) {
      const before = v.prev.hands[pk.player];
      for (const c of s.hands[pk.player]) if (!before.includes(c)) mark.add(c);
    }
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="ce-svg" role="img" aria-label="Gin Rummy table">`;
    svg += `<rect width="${W}" height="${H}" rx="12" class="hc-felt"/>`;
    const layoffs = new Set(end?.layoffs ?? []);
    for (const p of [1, 0]) {
      const b = bestMelds(s.hands[p]);
      let melds = b.melds;
      let loose = b.loose;
      if (end) {
        melds = end.melds[p];
        const inMeld = new Set(melds.flat());
        loose = s.hands[p].filter((c) => !inMeld.has(c) && !layoffs.has(c));
        const laid = s.hands[p].filter((c) => layoffs.has(c));
        if (laid.length) melds = [...melds, laid];
      }
      const y = p === 1 ? 34 : H - 96;
      const label = `${PLAYER_NAMES[p]} · ${scores[p]} pts · deadwood ${end ? end.deadwood[p] : b.deadwood}`;
      svg += `<text x="${W / 2}" y="${p === 1 ? 22 : H - 12}" class="hc-name">${label}</text>`;
      svg += hand(melds, loose, y, mark);
    }
    const cx = W / 2;
    const cy = H / 2 - CH / 2;
    svg += `<g transform="translate(${cx - 70} ${cy})"><rect width="${CW}" height="${CH}" rx="4" class="ce-back"/><text x="${CW / 2}" y="${CH + 18}" class="hc-name">${s.stock.length} left</text></g>`;
    const up = s.discard[s.discard.length - 1];
    if (up !== undefined) svg += card(up, cx + 26, cy, move?.move.kind === "discard" ? " hc-last" : "");
    svg += `<text x="${cx + 48}" y="${cy + CH + 18}" class="hc-name">discard</text>`;
    if (end && pk?.handEnd) {
      const h = pk.handEnd;
      const msg = h.dead ? "Dead hand · no score" : `${h.winner} ${h.gin ? "goes gin" : h.undercut ? "undercuts" : "wins the knock"} · +${h.points}`;
      svg += `<rect x="${W / 2 - 170}" y="${H / 2 + 56}" width="340" height="40" rx="10" class="dm-banner"/><text x="${W / 2}" y="${H / 2 + 82}" class="hc-note">${msg}</text>`;
    } else if (pk) {
      const act = pk.draw === "stock" ? "draws from the stock" : pk.draw === "discard" ? `takes the ${pk.card}` : pk.knock ? (pk.gin ? "goes gin" : "knocks") : null;
      if (act) svg += `<text x="${W / 2}" y="${pk.player === 0 ? H - 112 : 120}" class="dm-act">${PLAYER_NAMES[pk.player]} ${act}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/gin.ts", import.meta.url), { type: "module" }),
};
