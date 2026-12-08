import { chessGuide } from "../../../src/games/chess/guide";
import { applyMove, cellName, initialState, kindOf, material, parseCell, PIECE_NAMES, PLAYER_NAMES, sideOf, type ChessState } from "../../../src/games/chess/engine";
import { strategyTags, type ChessPacket } from "../../../src/games/chess/explain";
import { PRESETS, SWITCHES, type ChessOptions } from "../../../src/games/chess/options";
import { chessRules } from "../../../src/games/chess/rules-text";
import type { ChessReplay } from "../../../src/games/chess/simulate";
import type { GameAdapter } from "../viewer/types";

const W = 640;
const PAD = 34;
const SQ = (W - PAD * 2) / 8;
/** Solid piece glyphs from Unicode, coloured per side. */
const GLYPHS = ["", "♟", "♞", "♝", "♜", "♛", "♚"];

export const chess: GameAdapter<ChessOptions, ChessState, ChessReplay> = {
  id: "chess",
  title: "Chess",
  guide: chessGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { standard: "Standard", pawns: "Kings and pawns", nocastling: "No castling" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: chessRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as ChessPacket),
  startText: () => ({
    what: "I play White, so I move first. Press Play or the right arrow key to follow the game.",
    why: "Each side tries to checkmate the other's king: attack it so that no move can save it.",
    ruleIds: ["setup", "check", "win"],
  }),
  aspect: 1,
  piecesLabel(s, p) {
    const n = s.board.filter((v) => v !== 0 && sideOf(v) === p).length;
    return `${n} pieces · ${Math.round(material(s.board, p as 0 | 1))} points`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as ChessPacket | undefined;
    const xy = (c: number) => [PAD + (c & 7) * SQ, PAD + (c >> 3) * SQ] as const;
    let svg = `<svg viewBox="0 0 ${W} ${W}" class="cs-svg" role="img" aria-label="Chess board">`;
    svg += `<rect x="${PAD - 8}" y="${PAD - 8}" width="${SQ * 8 + 16}" height="${SQ * 8 + 16}" rx="8" class="cs-frame"/>`;
    const from = pk ? parseCell(pk.from) : -1;
    const to = pk ? parseCell(pk.to) : -1;
    const king = pk?.kingSq ? parseCell(pk.kingSq) : -1;
    for (let c = 0; c < 64; c++) {
      const [x, y] = xy(c);
      const dark = ((c >> 3) + (c & 7)) % 2 === 1;
      const hl = c === from || c === to ? " cs-hl" : c === king ? " cs-check" : "";
      svg += `<rect x="${x}" y="${y}" width="${SQ}" height="${SQ}" class="cs-sq ${dark ? "cs-dark" : "cs-light"}${hl}"><title>${cellName(c)}</title></rect>`;
    }
    for (let c = 0; c < 64; c++) {
      const val = s.board[c];
      if (!val) continue;
      const [x, y] = xy(c);
      const side = sideOf(val);
      const anim = c === to && v.animate && !v.reducedMotion ? " land" : "";
      svg += `<text x="${x + SQ / 2}" y="${y + SQ * 0.78}" class="cs-piece ${side === 0 ? "cs-white" : "cs-black"}${anim}"><title>${PLAYER_NAMES[side]} ${PIECE_NAMES[kindOf(val)]} on ${cellName(c)}</title>${GLYPHS[kindOf(val)]}</text>`;
    }
    for (let k = 0; k < 8; k++) {
      svg += `<text x="${PAD + k * SQ + SQ / 2}" y="${W - 8}" class="cs-coord">${"abcdefgh"[k]}</text>`;
      svg += `<text x="14" y="${PAD + k * SQ + SQ / 2 + 5}" class="cs-coord">${8 - k}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/chess.ts", import.meta.url), { type: "module" }),
};
