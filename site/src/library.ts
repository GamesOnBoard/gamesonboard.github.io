// Old links to the Checkers viewer pointed at the home page (#preset=...&game=...).
// Send them on to the Checkers page so they keep working.
if (/(^|[#&])preset=/.test(location.hash)) {
  location.replace(`./checkers.html${location.hash}`);
}

// Line the shelf plank up with the bottom of the boxes.
const shelf = document.querySelector<HTMLElement>(".shelf")!;
const firstBox = document.querySelector<HTMLElement>(".box")!;
function placePlank() {
  const top = firstBox.getBoundingClientRect().bottom - shelf.getBoundingClientRect().top - 4;
  shelf.style.setProperty("--plank-top", `${top}px`);
}
new ResizeObserver(placePlank).observe(shelf);
placePlank();
