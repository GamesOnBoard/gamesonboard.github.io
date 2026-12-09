import { privacyNote } from "./analytics";
// Old links to the Checkers viewer pointed at the home page (#preset=...&game=...).
// Send them on to the Checkers page so they keep working.
if (/(^|[#&])preset=/.test(location.hash)) {
  location.replace(`./checkers.html${location.hash}`);
}

// One walnut plank under each row of boxes, lined up with the bottom of that row.
const shelf = document.querySelector<HTMLElement>(".shelf")!;
const allBoxes = [...document.querySelectorAll<HTMLElement>(".box")];
let boxes = allBoxes;
const grid = document.querySelector<HTMLElement>(".boxes")!;
// Center a short last row (e.g. one box under a full row of six, or five dice games on a shelf of six).
// Layout offsets, not screen rectangles, so boxes that are still fading in do not skew the rows.
function centerLastRow() {
  const items = boxes.map((b) => (b.closest("li") ?? b) as HTMLElement);
  for (const li of allBoxes.map((b) => (b.closest("li") ?? b) as HTMLElement)) li.style.translate = "";
  if (items.length === 0) return;
  const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length;
  const left = items.length % cols;
  if (cols < 2 || left === 0) return;
  const step = (grid.clientWidth + parseFloat(getComputedStyle(grid).columnGap || "0")) / cols;
  const shift = ((cols - left) / 2) * step;
  for (const li of items.slice(-left)) li.style.translate = `${shift}px 0`;
}
function placePlanks() {
  centerLastRow();
  for (const p of shelf.querySelectorAll(".plank")) p.remove();
  const rows = new Map<number, number>();
  for (const b of boxes) {
    // The li sits in the grid; a translated li becomes its box's offset parent, so measure the li.
    const li = (b.closest("li") ?? b) as HTMLElement;
    const top = grid.offsetTop + li.offsetTop;
    rows.set(top, Math.max(rows.get(top) ?? 0, top + b.offsetHeight));
  }
  for (const bottom of rows.values()) {
    const plank = document.createElement("div");
    plank.className = "plank";
    plank.setAttribute("aria-hidden", "true");
    plank.style.top = `${bottom - 4}px`;
    shelf.appendChild(plank);
  }
}
new ResizeObserver(placePlanks).observe(shelf);
placePlanks();

// ---------- search and filters ----------
// Kinds of game for the filter buttons, by page id. Everything else is a board game.
const KINDS: Record<string, string[]> = {
  backgammon: ["board", "dice"], ludo: ["board", "dice", "four"], ur: ["board", "dice"],
  yacht: ["dice"], liars: ["dice"],
  hearts: ["cards", "four"], spades: ["cards", "four"], eights: ["cards"], gin: ["cards"], dominoes: ["cards"],
};
// Other names people search for (generic names only, never another maker's brand).
const ALIASES: Record<string, string> = {
  checkers: "draughts", morris: "mill merels", mancala: "kalah oware sowing", dots: "pencil paper",
  gomoku: "five in a row", go: "weiqi baduk", halma: "star", tafl: "hnefatafl tablut brandubh viking",
  xiangqi: "chinese chess", shogi: "japanese chess", gin: "rummy", eights: "cards shedding",
  liars: "bluff dice", yacht: "dice poker", foxgeese: "hunt", ur: "royal game race", hex: "connection",
};
type Entry = { li: HTMLElement; box: HTMLElement; text: string; kinds: string[] };
const entries: Entry[] = allBoxes.map((box) => {
  const li = (box.closest("li") ?? box) as HTMLElement;
  const id = (box.getAttribute("href") ?? "").replace(/^.*\//, "").replace(/\.html$/, "");
  const kinds = KINDS[id] ?? ["board"];
  const text = `${li.textContent ?? ""} ${ALIASES[id] ?? ""} ${kinds.join(" ")}`;
  return { li, box, text: fold(text), kinds };
});
function fold(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "").replace(/\s+/g, " ");
}
const input = document.getElementById("game-search") as HTMLInputElement;
const status = document.getElementById("search-status")!;
const noMatch = document.getElementById("no-match")!;
input.placeholder = `Search ${entries.length} games`;
const filterButtons = [...document.querySelectorAll<HTMLButtonElement>(".filter")];
let filter = "all";
function applySearch() {
  const words = fold(input.value).trim().split(" ").filter(Boolean);
  let shown = 0;
  for (const e of entries) {
    const ok = (filter === "all" || e.kinds.includes(filter)) && words.every((w) => e.text.includes(w));
    const was = !e.li.hidden;
    e.li.hidden = !ok;
    e.li.classList.remove("reveal");
    if (ok && !was && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      void e.li.offsetWidth;
      e.li.classList.add("reveal");
    }
    if (ok) shown++;
  }
  boxes = entries.filter((e) => !e.li.hidden).map((e) => e.box);
  // The placeholder counts the games the filter leaves; the count is also read out for screen readers.
  const inFilter = entries.filter((e) => filter === "all" || e.kinds.includes(filter)).length;
  input.placeholder = `Search ${inFilter} games`;
  const narrowed = words.length > 0 || filter !== "all";
  status.textContent = narrowed ? `${shown} of ${entries.length} games` : "";
  noMatch.hidden = shown > 0;
  placePlanks();
}
input.addEventListener("input", applySearch);
input.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    input.value = "";
    applySearch();
  } else if (e.key === "Enter") {
    const first = boxes[0];
    if (first && boxes.length === 1) (first as HTMLAnchorElement).click();
  }
});
for (const b of filterButtons) {
  b.addEventListener("click", () => {
    filter = b.dataset.filter ?? "all";
    for (const o of filterButtons) {
      o.classList.toggle("active", o === b);
      o.setAttribute("aria-pressed", String(o === b));
    }
    applySearch();
  });
}
document.getElementById("clear-search")!.addEventListener("click", () => {
  input.value = "";
  filterButtons[0].click();
  input.focus();
});
// "/" jumps to the search box, as on most sites.
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== input && !(e.target instanceof HTMLInputElement)) {
    e.preventDefault();
    input.focus();
  }
});

// Footer privacy line when visits are counted.
const legal = document.querySelector<HTMLElement>(".site-foot-legal");
if (legal && privacyNote()) {
  const note = document.createElement("span");
  note.textContent = privacyNote();
  legal.append(note);
}
