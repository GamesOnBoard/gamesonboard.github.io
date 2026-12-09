import { checkersGuide } from "../../../src/games/checkers/guide";
import { applyMove, countPieces, initialState, isKing, ownerOf, PLAYER_NAMES, squareName, type CheckersState } from "../../../src/games/checkers/engine";
import { strategyTags } from "../../../src/games/checkers/explain";
import { PRESETS, SWITCHES, type CheckersOptions } from "../../../src/games/checkers/options";
import { checkersRules } from "../../../src/games/checkers/rules-text";
import type { Replay } from "../../../src/games/checkers/simulate";
import type { GameAdapter } from "../viewer/types";

function addCoord(cell: HTMLElement, text: string, kind: string) {
  const t = document.createElement("span");
  t.className = `coord ${kind}`;
  t.textContent = text;
  cell.appendChild(t);
}

export const checkers: GameAdapter<CheckersOptions, CheckersState, Replay> = {
  id: "checkers",
  title: "Checkers",
  guide: checkersGuide,
  // The live AI coach (src/games/checkers/ai.ts) is switched off: on a real
  // laptop it mostly repeated the template text and got about 1 line in 10
  // subtly wrong (2026-12-09). Add `ai: checkersAi` back to turn it on.
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { english: "English", international: "International", casual: "Casual" },
  switches: SWITCHES.map((s) => (s.key === "boardSize" ? { ...s, label: "10x10 board" } : s)),
  switchOn: (o, key) => (key === "boardSize" ? o.boardSize === 10 : Boolean(o[key])),
  withSwitch(o, key, on) {
    const n: CheckersOptions = { ...o };
    if (key === "boardSize") n.boardSize = on ? 10 : 8;
    else (n as unknown as Record<string, boolean>)[key] = on;
    n.firstPlayer = n.boardSize === 10 ? 1 : 0;
    return n;
  },
  rules: checkersRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: (_r, o) => o.firstPlayer,
  strategyTags,
  startText: (r, o) => ({
    what: `I play ${PLAYER_NAMES[o.firstPlayer]}, so I move first. Press Play or the right arrow key to follow the game.`,
    why: "The pieces start on the dark squares of the rows nearest each player.",
    ruleIds: r ? ["setup", "move.man"] : ["setup"],
  }),
  aspect: 1,
  piecesLabel(s, p) {
    const left = countPieces(s, p as 0 | 1);
    const kings = left.kings ? `, ${left.kings} king${left.kings > 1 ? "s" : ""}` : "";
    return `${left.men + left.kings} pieces${kings}`;
  },
  renderBoard(board, v) {
    const s = v.state;
    const n = s.options.boardSize;
    board.className = "board board-grid";
    board.style.setProperty("--n", String(n));
    board.innerHTML = "";
    const move = v.step > 0 && v.replay ? v.replay.moves[v.step - 1] : null;
    const landed = new Set(move ? move.path : []);
    const captured = new Set(move ? move.captures : []);
    const prev = v.prev;
    const end = move ? move.path[move.path.length - 1] : -1;
    for (let sq = 0; sq < n * n; sq++) {
      const r = Math.floor(sq / n);
      const c = sq % n;
      const cell = document.createElement("div");
      const dark = (r + c) % 2 === 1;
      cell.className = "sq " + (dark ? "dark" : "light");
      if (move && sq === move.from) cell.classList.add("from");
      if (landed.has(sq)) cell.classList.add(sq === end ? "to" : "via");
      if (dark) cell.title = squareName(sq, n);
      const piece = s.board[sq];
      if (piece !== 0) {
        const p = document.createElement("div");
        p.className = `piece ${ownerOf(piece) === 0 ? "p-dark" : "p-light"}${isKing(piece) ? " king" : ""}`;
        if (v.animate && sq === end && !v.reducedMotion) p.classList.add("land");
        if (isKing(piece)) p.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18 L5 8 L9.5 12 L12 5 L14.5 12 L19 8 L21 18 Z"/></svg>`;
        cell.appendChild(p);
      } else if (captured.has(sq) && prev) {
        const ghost = document.createElement("div");
        ghost.className = `piece ghost ${ownerOf(prev.board[sq]) === 0 ? "p-dark" : "p-light"}`;
        ghost.textContent = "✕";
        cell.appendChild(ghost);
      }
      if (c === 0) addCoord(cell, String(n - r), "rank");
      if (r === n - 1) addCoord(cell, "abcdefghij"[c], "file");
      board.appendChild(cell);
    }
  },
  makeWorker: () => new Worker(new URL("../workers/checkers.ts", import.meta.url), { type: "module" }),
};
