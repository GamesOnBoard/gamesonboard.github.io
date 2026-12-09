import { privacyNote } from "./analytics";
// Old links to the Checkers viewer pointed at the home page (#preset=...&game=...).
// Send them on to the Checkers page so they keep working.
if (/(^|[#&])preset=/.test(location.hash)) {
  location.replace(`./checkers.html${location.hash}`);
}

// One walnut plank under each row of boxes, lined up with the bottom of that row.
const shelf = document.querySelector<HTMLElement>(".shelf")!;
const boxes = [...document.querySelectorAll<HTMLElement>(".box")];
function placePlanks() {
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
