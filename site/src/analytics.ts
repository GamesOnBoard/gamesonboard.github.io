/**
 * Event counting for GoatCounter (cookieless; see ANALYTICS in site/seo/pages.ts).
 *
 * Page views are counted by GoatCounter's own script. This file adds named
 * events such as "play/checkers". Every function is a no-op when the script is
 * not on the page (local builds, ad blockers), so callers never need to check.
 */

interface GoatCounter {
  count?: (vars: { path: string; title?: string; event?: boolean }) => void;
}

declare global {
  interface Window {
    goatcounter?: GoatCounter;
  }
}

/** True when the page carries the GoatCounter script. */
export function analyticsOn(): boolean {
  return document.querySelector("script[data-goatcounter]") !== null;
}

const sent = new Set<string>();
const queue: Array<{ path: string; title: string }> = [];
let waiting: number | null = null;

function flush(): void {
  const count = window.goatcounter?.count;
  if (!count) return;
  for (const e of queue.splice(0)) count({ path: e.path, title: e.title, event: true });
  if (waiting !== null) window.clearInterval(waiting);
  waiting = null;
}

/**
 * Count an event once per page view, so a reader who presses Play twenty
 * times counts once. Names look like "<action>/<game>", e.g. "play/checkers".
 */
export function track(name: string, title = name): void {
  if (sent.has(name) || !analyticsOn()) return;
  sent.add(name);
  queue.push({ path: name, title });
  flush();
  // count.js loads async; wait for it for up to 10 seconds, then give up quietly.
  if (queue.length && waiting === null) {
    let tries = 0;
    waiting = window.setInterval(() => {
      if (++tries > 40) {
        queue.length = 0;
        window.clearInterval(waiting!);
        waiting = null;
      } else flush();
    }, 250);
  }
}

/** One line for page footers when counting is on, else "". */
export function privacyNote(): string {
  return analyticsOn()
    ? "We count visits with GoatCounter: no cookies, no personal data, no ads."
    : "";
}
