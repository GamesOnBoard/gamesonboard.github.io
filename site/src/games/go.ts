import { goGuide } from "../../../src/games/go/guide";
import { applyMove, initialState, komi, LETTERS, parsePoint, PLAYER_NAMES, pointName, regions, type GoState } from "../../../src/games/go/engine";
import { strategyTags, type GoPacket } from "../../../src/games/go/explain";
import { PRESETS, SWITCHES, type GoOptions } from "../../../src/games/go/options";
import { goRules } from "../../../src/games/go/rules-text";
import type { GoReplay } from "../../../src/games/go/simulate";
import type { GameAdapter } from "../viewer/types";

export const go: GameAdapter<GoOptions, GoState, GoReplay> = {
  id: "go",
  title: "Go",
  guide: goGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { nine: "9x9", seven: "7x7" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: goRules,
  meterLabel: "KataGo's estimate",
  recordedOnly:
    "Every game here was played by KataGo, a strong open-source Go program, and recorded ahead of time. It is far too big to run in a web page, so this page has no house-rule games or what-if lines: a browser bot would play much worse than the games you see.",
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as GoPacket),
  startText: (_r, o) => ({
    what: "Black places the first stone. Press Play or the right arrow key to follow the game.",
    why: `The board starts empty. White gets ${komi(o)} points of komi for moving second. Both sides are played by KataGo, a strong open-source Go program; under each move you'll see its estimate of the final score and of each side's chance to win.`,
    ruleIds: ["setup", "place", "capture"],
  }),
  aspect: 1,
  piecesLabel(s, p) {
    const k = s.board.filter((x) => x === (p === 0 ? 1 : 2)).length;
    return `${k} on board · ${s.prisoners[p]} captured`;
  },
  renderBoard(el, v) {
    const s = v.state;
    const n = s.n;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const pk = move?.packet as GoPacket | undefined;
    const O = 60;
    const C = (680 - 2 * O) / (n - 1);
    const xy = (pt: number) => [O + (pt % n) * C, O + Math.floor(pt / n) * C] as const;
    const end = v.replay && v.step === v.replay.moves.length;
    let svg = `<svg viewBox="0 0 680 680" class="go-svg" role="img" aria-label="Go board">`;
    svg += `<rect width="680" height="680" class="go-wood"/>`;
    for (let k = 0; k < n; k++) {
      svg += `<line x1="${O}" y1="${O + k * C}" x2="${O + (n - 1) * C}" y2="${O + k * C}" class="go-grid"/>`;
      svg += `<line x1="${O + k * C}" y1="${O}" x2="${O + k * C}" y2="${O + (n - 1) * C}" class="go-grid"/>`;
    }
    const stars = n === 9 ? [[2, 2], [2, 6], [6, 2], [6, 6], [4, 4]] : [[3, 3]];
    for (const [r, c] of stars) svg += `<circle cx="${O + c * C}" cy="${O + r * C}" r="5" class="go-star"/>`;
    if (end) {
      const own = regions(s).owner;
      for (let i = 0; i < n * n; i++) {
        if (s.board[i] || !own[i]) continue;
        const [x, y] = xy(i);
        svg += `<rect x="${x - C * 0.16}" y="${y - C * 0.16}" width="${C * 0.32}" height="${C * 0.32}" class="${own[i] === 1 ? "go-terr-d" : "go-terr-l"}"/>`;
      }
    }
    for (let i = 0; i < n * n; i++) {
      const c = s.board[i];
      const [x, y] = xy(i);
      if (!c) {
        if (pk?.captured.includes(pointName(n, i)) && v.prev) svg += `<circle cx="${x}" cy="${y}" r="${C * 0.46}" class="bg-ck ${v.prev.board[i] === 1 ? "ck-dark" : "ck-light"} ghost-ck"/>`;
        continue;
      }
      const last = move && move.pt === i;
      const anim = v.animate && !v.reducedMotion && last ? " land" : "";
      svg += `<circle cx="${x}" cy="${y}" r="${C * 0.46}" class="bg-ck ${c === 1 ? "ck-dark" : "ck-light"}${anim}"><title>${pointName(n, i)}</title></circle>`;
      if (last) svg += `<circle cx="${x}" cy="${y}" r="${C * 0.14}" class="go-last"/>`;
    }
    for (const g of pk?.atari ?? []) for (const name of g) {
      const [x, y] = xy(parsePoint(n, name));
      svg += `<circle cx="${x}" cy="${y}" r="${C * 0.5}" class="go-atari"/>`;
    }
    for (let k = 0; k < n; k++) {
      svg += `<text x="${O + k * C}" y="668" class="go-coord">${LETTERS[k]}</text>`;
      svg += `<text x="20" y="${O + k * C + 5}" class="go-coord">${n - k}</text>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/go.ts", import.meta.url), { type: "module" }),
};
