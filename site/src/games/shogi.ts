import { shogiGuide } from "../../../src/games/shogi/guide";
import { applyMove, cellName, firstMover, initialState, kindOf, parseCell, PIECE_NAMES, PLAYER_NAMES, sideOf, type ShogiState } from "../../../src/games/shogi/engine";
import { strategyTags, type ShogiPacket } from "../../../src/games/shogi/explain";
import { PRESETS, SWITCHES, type ShogiOptions } from "../../../src/games/shogi/options";
import { shogiRules } from "../../../src/games/shogi/rules-text";
import type { ShogiReplay } from "../../../src/games/shogi/simulate";
import type { GameAdapter } from "../viewer/types";

const SQ = 56;
const PADX = 36;
const TOP = 86;
const W = PADX * 2 + SQ * 9;
const H = TOP * 2 + SQ * 9;
/** Traditional piece characters, as printed on real sets. */
const GLYPHS: Record<number, string> = { 1: "歩", 2: "香", 3: "桂", 4: "銀", 5: "金", 6: "角", 7: "飛", 8: "王", 9: "と", 10: "杏", 11: "圭", 12: "全", 14: "馬", 15: "龍" };

function piece(x: number, y: number, k: number, gote: boolean, cls: string, title: string): string {
  const w = SQ * 0.4;
  const h = SQ * 0.44;
  const pts = `${x},${y - h} ${x + w * 0.78},${y - h * 0.55} ${x + w},${y + h} ${x - w},${y + h} ${x - w * 0.78},${y - h * 0.55}`;
  return `<g class="sg-piece${cls}" transform="rotate(${gote ? 180 : 0} ${x} ${y})"><title>${title}</title><polygon points="${pts}" class="sg-wood"/><text x="${x}" y="${y + 10}" class="sg-glyph${k > 8 ? " sg-promoted" : ""}">${GLYPHS[k]}</text></g>`;
}

export const shogi: GameAdapter<ShogiOptions, ShogiState, ShogiReplay> = {
  id: "shogi",
  title: "Shogi",
  guide: shogiGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { standard: "Standard", rook: "Rook handicap", two: "Two-piece handicap" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: shogiRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: (_r, o) => firstMover(o),
  strategyTags: (p) => strategyTags(p as ShogiPacket),
  startText: (_r, o) => ({
    what: `${firstMover(o) === 0 ? "I play Sente, at the bottom, so I move first." : "This is a handicap game, so Gote, at the top, moves first."} Press Play or the right arrow key to follow the game.`,
    why: "Each side tries to checkmate the other's king. Captured pieces join the captor's hand and can be dropped back in. Hover a piece to see its name.",
    ruleIds: ["setup", "move", "drop", "win"],
  }),
  aspect: W / H,
  piecesLabel(s, p) {
    const n = s.board.filter((v) => v !== 0 && sideOf(v) === p).length;
    const inHand = s.hands[p].reduce((a, b) => a + b, 0);
    return `${n} on board · ${inHand} in hand`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as ShogiPacket | undefined;
    const xy = (c: number) => [PADX + (c % 9) * SQ + SQ / 2, TOP + Math.floor(c / 9) * SQ + SQ / 2] as const;
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="sg-svg" role="img" aria-label="Shogi board">`;
    svg += `<rect x="${PADX - 10}" y="${TOP - 10}" width="${SQ * 9 + 20}" height="${SQ * 9 + 20}" rx="6" class="sg-frame"/>`;
    const from = pk?.from ? parseCell(pk.from) : -1;
    const to = pk ? parseCell(pk.to) : -1;
    const king = pk?.kingSq ? parseCell(pk.kingSq) : -1;
    for (let c = 0; c < 81; c++) {
      const [x, y] = xy(c);
      const hl = c === from || c === to ? " sg-hl" : c === king ? " sg-check" : "";
      svg += `<rect x="${x - SQ / 2}" y="${y - SQ / 2}" width="${SQ}" height="${SQ}" class="sg-sq${hl}"><title>${cellName(c)}</title></rect>`;
    }
    for (const [r, c] of [[3, 3], [3, 6], [6, 3], [6, 6]]) svg += `<circle cx="${PADX + c * SQ}" cy="${TOP + r * SQ}" r="3" class="sg-dot"/>`;
    for (let c = 0; c < 81; c++) {
      const val = s.board[c];
      if (!val) continue;
      const [x, y] = xy(c);
      const anim = c === to && v.animate && !v.reducedMotion ? " land" : "";
      svg += piece(x, y, kindOf(val), sideOf(val) === 1, anim, `${PLAYER_NAMES[sideOf(val)]} ${PIECE_NAMES[kindOf(val)]} on ${cellName(c)}`);
    }
    // Pieces in hand: Gote above the board, Sente below.
    for (const seat of [1, 0] as const) {
      const y = seat === 1 ? TOP / 2 - 4 : TOP + SQ * 9 + TOP / 2 + 4;
      let x = PADX + SQ / 2;
      svg += `<text x="${seat === 1 ? W - PADX : W - PADX}" y="${y + 5}" class="sg-handlabel">${PLAYER_NAMES[seat]} in hand</text>`;
      for (let k = 7; k >= 1; k--) {
        const n = s.hands[seat][k];
        if (!n) continue;
        svg += piece(x, y, k, seat === 1, "", `${n} ${PIECE_NAMES[k]}${n > 1 ? "s" : ""} in ${PLAYER_NAMES[seat]}'s hand`);
        if (n > 1) svg += `<text x="${x + SQ * 0.48}" y="${y + SQ * 0.42}" class="sg-count">${n}</text>`;
        x += SQ * 1.05;
      }
    }
    for (let k = 0; k < 9; k++) {
      svg += `<text x="${PADX + k * SQ + SQ / 2}" y="${TOP - 16}" class="sg-coord">${9 - k}</text>`;
      svg += `<text x="${W - 14}" y="${TOP + k * SQ + SQ / 2 + 5}" class="sg-coord">${"abcdefghi"[k]}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/shogi.ts", import.meta.url), { type: "module" }),
};
