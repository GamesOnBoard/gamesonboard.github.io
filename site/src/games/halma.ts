import { halmaGuide } from "../../../src/games/halma/guide";
import { applyMove, CELLS, home, initialState, inTarget, NAMES, PLAYER_NAMES, type HalmaState } from "../../../src/games/halma/engine";
import { strategyTags, type HalmaPacket } from "../../../src/games/halma/explain";
import { PRESETS, SWITCHES, type HalmaOptions } from "../../../src/games/halma/options";
import { halmaRules } from "../../../src/games/halma/rules-text";
import type { HalmaReplay } from "../../../src/games/halma/simulate";
import type { GameAdapter } from "../viewer/types";

const W = 38; // horizontal spacing between neighbouring holes
const H = W * 0.866;
const pos = (i: number) => [340 + (CELLS[i].q + CELLS[i].r / 2) * W, 340 + CELLS[i].r * H] as const;
const STAR = (() => {
  // Outline of the star: the two big triangles.
  const tri = (pts: Array<[number, number]>) => pts.map(([q, r]) => `${340 + (q + r / 2) * W},${340 + r * H}`).join(" ");
  return [tri([[4, -8], [4, 4], [-8, 4]]), tri([[-4, 8], [-4, -4], [8, -4]])];
})();

export const halma: GameAdapter<HalmaOptions, HalmaState, HalmaReplay> = {
  id: "halma",
  title: "Chinese Checkers",
  guide: halmaGuide,
  playerNames: PLAYER_NAMES,
  presets: PRESETS,
  presetLabels: { standard: "10 pegs", quick: "6 pegs", long: "Long hops" },
  switches: SWITCHES,
  switchOn: (o, key) => Boolean(o[key]),
  withSwitch: (o, key, on) => ({ ...o, [key]: on }),
  rules: halmaRules,
  initial: (_r, o) => initialState(o),
  apply: (s, m) => applyMove(s, m),
  firstMover: () => 0,
  strategyTags: (p) => strategyTags(p as HalmaPacket),
  startText: (_r, o) => ({
    what: "I play Dark, starting at the bottom point, so I move first. Press Play or the right arrow key to follow the game.",
    why: `Each side has ${o.small ? 6 : 10} pegs. The race is to fill the opposite point first.`,
    ruleIds: ["setup", "step", "hop"],
  }),
  aspect: 0.95,
  piecesLabel: (s, p) => `${inTarget(s, p as 0 | 1)} of ${home(0, s.options).length} home`,
  renderBoard(el, v) {
    const s = v.state;
    const move = v.replay && v.step > 0 ? v.replay.moves[v.step - 1] : null;
    const dark = new Set(home(0, s.options));
    const light = new Set(home(1, s.options));
    let svg = `<svg viewBox="0 18 680 644" class="cc-svg" role="img" aria-label="Chinese Checkers star board">`;
    svg += `<rect x="0" y="0" width="680" height="680" class="cc-felt"/>`;
    for (const t of STAR) svg += `<polygon points="${t}" class="cc-star"/>`;
    if (move && move.path.length) {
      const pts = [move.from, ...move.path].map((i) => pos(i).join(",")).join(" ");
      svg += `<polyline points="${pts}" class="cc-path"/>`;
    } else if (move) {
      const [a, b] = [pos(move.from), pos(move.to)];
      svg += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="cc-path"/>`;
    }
    for (let i = 0; i < CELLS.length; i++) {
      const [x, y] = pos(i);
      const zone = dark.has(i) ? " cc-home-d" : light.has(i) ? " cc-home-l" : "";
      svg += `<circle cx="${x}" cy="${y}" r="7" class="cc-hole${zone}"><title>${NAMES[i]}</title></circle>`;
      if (move && move.from === i) svg += `<circle cx="${x}" cy="${y}" r="14" class="mm-from"/>`;
      const c = s.board[i];
      if (!c) continue;
      const last = move && move.to === i;
      const anim = v.animate && !v.reducedMotion && last ? " land" : "";
      svg += `<circle cx="${x}" cy="${y}" r="14" class="bg-ck ${c === 1 ? "ck-dark" : "ck-light"}${last ? " ck-ring" : ""}${anim}"><title>${NAMES[i]}</title></circle>`;
    }
    svg += `</svg>`;
    el.className = "board board-svg";
    el.innerHTML = svg;
  },
  makeWorker: () => new Worker(new URL("../workers/halma.ts", import.meta.url), { type: "module" }),
};
