/**
 * Board motion for every game, without touching the game adapters.
 *
 * Adapters redraw the whole board for each step. Before a redraw we note where
 * every piece, card, tile and die sits; after it we compare:
 *  - a piece that left one place and the same kind of piece that turned up in another
 *    glides from the old place to the new one (moves, card plays, sowing seeds);
 *  - a piece that disappeared fades and shrinks away (captures, tricks taken);
 *  - a piece that turned up where another one left flips over (Reversi);
 *  - any other new piece drops in (placements), and a die that changed rolls.
 * Everything uses the Web Animations API and is skipped for reduced motion.
 */

/** Pieces, cards, tiles and dice across all games. Capture markers (ghosts) are left alone. */
const PIECES = [
  ".piece:not(.ghost)", ".bg-ck:not(.ghost-ck)", ".cs-piece", ".sg-piece", ".xq-piece", ".fg-goose", "g:has(> .fg-fox)",
  ".hx-stone", ".ld-token", ".mc-seed", ".hc", ".dm-tile", ".die", ".yc-die", ".ur-die", ".db-box",
].join(",");
const DICE = ".die, .yc-die, .ur-die";
/** Classes that mark a highlight or a state, not what the piece is. */
const STATE = /(^|-)(land|last|moved|ring|win|marked|kept|scored|hot|check|hl|chain|threat|taken|from|king|promoted|special|route|edge|hand|used)$/;

type Seen = { key: string; x: number; y: number; w: number; h: number; el: Element; svg: SVGSVGElement | null };

export type Snapshot = { pieces: Seen[]; box: DOMRect };

function keyOf(el: Element): string {
  const cls = [...el.classList].filter((c) => !STATE.test(c)).sort().join(".");
  let text = "";
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.parentElement?.closest("title") === null) text += n.textContent;
  return `${el.tagName}|${cls}|${el.getAttribute("fill") ?? ""}|${text.trim()}|${el.matches(DICE) ? el.childElementCount : ""}`;
}

function collect(board: HTMLElement): Seen[] {
  const out: Seen[] = [];
  for (const el of board.querySelectorAll(PIECES)) {
    // A piece inside another piece (a die's pips, a card's suit) moves with its parent.
    if (el.parentElement?.closest(PIECES) && board.contains(el.parentElement.closest(PIECES))) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    out.push({ key: keyOf(el), x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, el, svg: el instanceof SVGElement ? el.ownerSVGElement : null });
  }
  return out;
}

export function snapshot(board: HTMLElement): Snapshot {
  return { pieces: collect(board), box: board.getBoundingClientRect() };
}

const EASE = "cubic-bezier(0.22, 0.7, 0.2, 1)";

/** Pixels on screen per SVG user unit, so a glide in screen pixels can be written in the SVG's own units. */
function svgScale(svg: SVGSVGElement | null): number {
  const m = svg?.getScreenCTM();
  return m ? Math.hypot(m.a, m.b) || 1 : 1;
}

/**
 * Wrap an SVG element in a fresh <g> and animate that instead: many pieces carry their
 * position in a transform attribute, which a CSS transform on the element would replace.
 */
function mover(el: Element): Element {
  if (!(el instanceof SVGElement) || el instanceof SVGSVGElement) return el;
  const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
  el.parentNode!.insertBefore(g, el);
  g.appendChild(el);
  return g;
}

function setOrigin(el: Element) {
  if (el instanceof SVGElement) {
    (el as SVGElement).style.transformBox = "fill-box";
    (el as SVGElement).style.transformOrigin = "center";
  }
}

/** Animate the board from the snapshot to what is drawn now. */
export function animateBoard(board: HTMLElement, before: Snapshot, opts: { speed?: number } = {}): void {
  const speed = opts.speed ?? 1;
  const now = collect(board);
  // Dots and Boxes: draw the new line from end to end.
  for (const line of board.querySelectorAll<SVGLineElement>("line.db-last")) {
    const len = line.getTotalLength();
    line.animate([{ strokeDasharray: `${len}`, strokeDashoffset: `${len}` }, { strokeDasharray: `${len}`, strokeDashoffset: "0" }], {
      duration: 260 / speed, easing: EASE,
    });
  }
  const box = board.getBoundingClientRect();
  // The board may have been resized between the two drawings (rare): give up quietly.
  if (Math.abs(box.width - before.box.width) > 2 || Math.abs(box.height - before.box.height) > 2) return;
  const near = (a: Seen, b: Seen, d = 2) => Math.abs(a.x - b.x) <= d && Math.abs(a.y - b.y) <= d;

  // 1. Unchanged pieces: the same kind of piece in the same place.
  const gone = [...before.pieces];
  const fresh: Seen[] = [];
  for (const p of now) {
    const i = gone.findIndex((o) => o.key === p.key && near(o, p));
    if (i >= 0) gone.splice(i, 1);
    else fresh.push(p);
  }
  if (gone.length === 0 && fresh.length === 0) return;
  // A whole new deal or a different game: too much changed to be one move.
  if (fresh.length > 40 && fresh.length > now.length * 0.6) return;

  // 2. Moves: pair each new piece with the nearest piece of the same kind that left.
  const pairs: Array<[Seen, Seen]> = [];
  const all: Array<[number, Seen, Seen]> = [];
  for (const p of fresh) for (const o of gone) if (o.key === p.key) all.push([Math.hypot(o.x - p.x, o.y - p.y), o, p]);
  all.sort((a, b) => a[0] - b[0]);
  const usedOld = new Set<Seen>();
  const usedNew = new Set<Seen>();
  for (const [, o, p] of all) {
    if (usedOld.has(o) || usedNew.has(p)) continue;
    usedOld.add(o);
    usedNew.add(p);
    pairs.push([o, p]);
  }
  const vanished = gone.filter((o) => !usedOld.has(o));
  const appeared = fresh.filter((p) => !usedNew.has(p));

  // The longest glide sets the pace of everything that follows it.
  let lead = 0;
  for (const [o, p] of pairs) {
    const dist = Math.hypot(o.x - p.x, o.y - p.y);
    if (dist < 1) continue;
    const ms = Math.min(520, 200 + dist * 0.55) / speed;
    lead = Math.max(lead, ms);
    const s = svgScale(p.svg);
    const dx = (o.x - p.x) / s;
    const dy = (o.y - p.y) / s;
    const el = mover(p.el);
    const big = dist > 40;
    if (el instanceof SVGElement) {
      // Draw the moving piece above the others on its way.
      if (big) el.parentNode!.appendChild(el);
    } else {
      const h = el as HTMLElement;
      h.style.position = "relative";
      h.style.zIndex = "2";
    }
    el.animate(
      big
        ? [
            { transform: `translate(${dx}px, ${dy}px)`, filter: "drop-shadow(0 6px 6px rgba(0,0,0,0.35))" },
            { transform: "translate(0, 0)", filter: "drop-shadow(0 0 0 rgba(0,0,0,0))" },
          ]
        : [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }],
      { duration: ms, easing: EASE },
    );
    // A glide replaces the old "land" bump on the same piece.
    p.el.classList.remove("land");
  }

  // 3. Captures and pieces taken off: shrink and fade where they stood.
  for (const o of vanished) {
    if (appeared.some((p) => near(o, p, 4))) continue; // flipped in place: handled below
    ghostOut(board, o, lead, speed);
  }

  // 4. New pieces: flip over where another piece was, roll a die, or drop in.
  const origin = pairs.length ? pairs[0][1] : appeared[0];
  for (const p of appeared) {
    const el = mover(p.el);
    setOrigin(el);
    p.el.classList.remove("land");
    const delayBase = p.el.matches(DICE) ? 0 : lead * 0.6;
    if (p.el.matches(DICE)) {
      el.animate(
        [
          { transform: "rotate(-140deg) scale(0.55)", opacity: 0.2 },
          { transform: "rotate(12deg) scale(1.06)", opacity: 1, offset: 0.7 },
          { transform: "rotate(0) scale(1)", opacity: 1 },
        ],
        { duration: 420 / speed, easing: "ease-out" },
      );
    } else if (vanished.some((o) => near(o, p, 4))) {
      const d = origin ? Math.hypot(origin.x - p.x, origin.y - p.y) : 0;
      el.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
        duration: 260 / speed, delay: (delayBase + d * 0.6) / speed, easing: EASE, fill: "backwards",
      });
    } else {
      el.animate(
        [
          { transform: "translateY(-10%) scale(1.18)", opacity: 0 },
          { transform: "translateY(0) scale(1)", opacity: 1 },
        ],
        { duration: 260 / speed, delay: delayBase / speed, easing: EASE, fill: "backwards" },
      );
    }
  }
}

/** A short-lived copy of a piece that shrinks and fades where it stood. */
function ghostOut(board: HTMLElement, o: Seen, delay: number, speed: number) {
  let copy: Element;
  if (o.svg) {
    const svg = board.querySelector("svg");
    if (!svg) return;
    copy = o.el.cloneNode(true) as Element;
    copy.classList.remove("land");
    // Above everything else in the drawing.
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("pointer-events", "none");
    g.appendChild(copy);
    svg.appendChild(g);
    copy = g;
    setOrigin(copy);
  } else {
    const box = board.getBoundingClientRect();
    const c = o.el.cloneNode(true) as HTMLElement;
    c.classList.remove("land");
    Object.assign(c.style, {
      position: "absolute", left: `${o.x - o.w / 2 - box.left}px`, top: `${o.y - o.h / 2 - box.top}px`,
      width: `${o.w}px`, height: `${o.h}px`, margin: "0", pointerEvents: "none", zIndex: "1",
    });
    board.style.position ||= "relative";
    board.appendChild(c);
    copy = c;
  }
  const a = copy.animate(
    [
      { opacity: 1, transform: "scale(1)" },
      { opacity: 0, transform: "scale(0.6)" },
    ],
    { duration: 280 / speed, delay: delay * 0.7, easing: "ease-in", fill: "both" },
  );
  a.onfinish = a.oncancel = () => copy.remove();
}

/** A quick settle for jumps (slider, key moments, move list): the new position fades up. */
export function settleBoard(board: HTMLElement): void {
  board.animate([{ opacity: 0.55, filter: "saturate(0.7)" }, { opacity: 1, filter: "saturate(1)" }], { duration: 220, easing: "ease-out" });
}
