import { privacyNote } from "./analytics";
// Old links to the Checkers viewer pointed at the home page (#preset=...&game=...).
// Send them on to the Checkers page so they keep working.
if (/(^|[#&])preset=/.test(location.hash)) {
  location.replace(`./checkers.html${location.hash}`);
}

// One walnut plank under each row of boxes, lined up with the bottom of that row.
const shelf = document.querySelector<HTMLElement>(".shelf")!;
const boxes = [...document.querySelectorAll<HTMLElement>(".box")];
// Center a short last row (e.g. one box under a full row of six).
function centerLastRow() {
  const items = boxes.map((b) => b.closest("li") ?? b);
  for (const li of items) li.style.translate = "";
  if (items.length < 2) return;
  const top0 = items[0].getBoundingClientRect().top;
  const cols = items.filter((li) => Math.abs(li.getBoundingClientRect().top - top0) < 2).length;
  const left = items.length % cols;
  if (cols < 2 || left === 0) return;
  const step = items[1].getBoundingClientRect().left - items[0].getBoundingClientRect().left;
  const shift = ((cols - left) / 2) * step;
  for (const li of items.slice(-left)) li.style.translate = `${shift}px 0`;
}
function placePlanks() {
  centerLastRow();
  for (const p of shelf.querySelectorAll(".plank")) p.remove();
  const base = shelf.getBoundingClientRect().top;
  const rows = new Map<number, number>();
  for (const b of boxes) {
    const r = b.getBoundingClientRect();
    const key = Math.round(r.top - base);
    rows.set(key, Math.max(rows.get(key) ?? 0, r.bottom - base));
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

// Footer privacy line when visits are counted.
const legal = document.querySelector<HTMLElement>(".site-foot-legal");
if (legal && privacyNote()) {
  const note = document.createElement("span");
  note.textContent = privacyNote();
  legal.append(note);
}
