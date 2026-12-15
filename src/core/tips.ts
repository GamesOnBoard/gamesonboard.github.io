/**
 * Player tips: strategy ideas that players send in through the "Share a tip"
 * GitHub issue form. A tip appears on the site only after the owner approves
 * it (the `approved-tip` label), which runs scripts/add-tip.ts.
 *
 * Everything here is pure so tests and the approval script share it. Tip text
 * is shown with textContent only, never as HTML.
 */

export type Experience = "Learning" | "Casual player" | "Club player" | "Expert";
export const EXPERIENCES: Experience[] = ["Learning", "Casual player", "Club player", "Expert"];

export interface PlayerTip {
  /** GitHub issue number the tip came from; also its id. */
  issue: number;
  /** Game page id, e.g. "checkers". */
  game: string;
  title: string;
  /** Paragraphs. */
  body: string[];
  /** The name the player asked to be shown as. */
  author: string;
  experience?: Experience;
  /** A viewer deep link such as "#preset=english&game=2&move=20". */
  moment?: string;
  /** Approval date, YYYY-MM-DD. */
  added: string;
}

export const LIMITS = { title: 80, body: 1200, paragraphs: 6, author: 30 } as const;

/** Brand names we keep off the site (see legal-ip notes and tests/guides.test.ts). */
export const BRANDS = /parcheesi|othello|connect four|connect-four|sorry!|yahtzee|battleship|mastermind|\buno\b/i;

/** The issue form's field labels, exactly as in .github/ISSUE_TEMPLATE/player-tip.yml. */
export const FIELDS = {
  game: "Game",
  title: "Tip in one line",
  body: "Your tip",
  moment: "Moment on the board",
  author: "Show my tip as written by",
  experience: "How well do you know this game?",
  terms: "Terms",
} as const;

/**
 * Splits a GitHub issue-form body ("### Label\n\nvalue\n\n### Next…") into
 * label → value. Empty answers ("_No response_") become "".
 */
export function parseIssueForm(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  const parts = body.replace(/\r\n/g, "\n").split(/^### /m).slice(1);
  for (const part of parts) {
    const nl = part.indexOf("\n");
    const label = (nl < 0 ? part : part.slice(0, nl)).trim();
    const value = (nl < 0 ? "" : part.slice(nl + 1)).trim();
    out[label] = value === "_No response_" || value === "None" ? "" : value;
  }
  return out;
}

/**
 * Reads a moment link: a full page URL ("https://…/checkers.html#preset=…")
 * or just its hash. Returns the page id (if a URL) and a clean hash keeping
 * only the viewer's own keys.
 */
export function parseMoment(link: string): { page: string | null; hash: string } | null {
  const s = link.trim();
  if (!s) return null;
  let page: string | null = null;
  let hash: string;
  const hashAt = s.indexOf("#");
  if (hashAt < 0) return null;
  hash = s.slice(hashAt + 1);
  const before = s.slice(0, hashAt);
  if (before) {
    const m = /^https:\/\/gamesonboard\.github\.io\/([a-z]+)\.html$/i.exec(before) ?? /^(?:\.\/)?([a-z]+)\.html$/i.exec(before);
    if (!m) return null;
    page = m[1].toLowerCase();
  }
  const params = new URLSearchParams(hash);
  const keep = new URLSearchParams();
  for (const key of ["preset", "game", "move", "try"]) {
    const v = params.get(key);
    if (v === null) continue;
    if (key !== "preset" && key !== "try" && !/^\d{1,4}$/.test(v)) return null;
    if (key === "preset" && !/^[a-z0-9-]{1,40}$/.test(v)) return null;
    if (key === "try" && !/^(\d{1,4}:[^,\s]{1,60})(,\d{1,4}:[^,\s]{1,60})*$/.test(v)) return null;
    keep.set(key, v);
  }
  if (!keep.has("preset")) return null;
  return { page, hash: `#${keep.toString().replace(/%3A/gi, ":").replace(/%2C/gi, ",")}` };
}

export interface TipIssue {
  number: number;
  body: string;
}

/**
 * Builds a tip from an approved issue. `games` maps page id → title. Returns
 * the problems found instead when the issue can't be published as it is.
 */
export function tipFromIssue(
  issue: TipIssue,
  games: Record<string, string>,
  added: string,
): { tip: PlayerTip } | { errors: string[] } {
  const f = parseIssueForm(issue.body ?? "");
  const errors: string[] = [];

  const gameText = (f[FIELDS.game] ?? "").trim().toLowerCase();
  let game = Object.keys(games).find((id) => id === gameText || games[id].toLowerCase() === gameText) ?? "";

  let moment: string | undefined;
  const momentText = f[FIELDS.moment] ?? "";
  if (momentText) {
    const m = parseMoment(momentText);
    if (!m) errors.push("The moment link isn't an OnBoard game link with a #preset=… part.");
    else {
      if (m.page && !games[m.page]) errors.push(`The moment link points to an unknown page "${m.page}".`);
      if (m.page && !game) game = m.page;
      if (m.page && game && m.page !== game) errors.push(`The moment link is for ${m.page}, but the game is ${game}.`);
      moment = m.hash;
    }
  }
  if (!game) errors.push(`Unknown game "${gameText}". Use a page id such as "checkers" or the game's name.`);

  const title = oneLine(f[FIELDS.title] ?? "");
  if (!title) errors.push("The one-line tip is empty.");
  if (title.length > LIMITS.title) errors.push(`The one-line tip is longer than ${LIMITS.title} characters.`);

  const raw = (f[FIELDS.body] ?? "").trim();
  const body = raw
    .split(/\n\s*\n/)
    .map((p) => oneLine(p))
    .filter(Boolean);
  if (!body.length) errors.push("The tip is empty.");
  if (body.join(" ").length > LIMITS.body) errors.push(`The tip is longer than ${LIMITS.body} characters.`);
  if (body.length > LIMITS.paragraphs) errors.push(`The tip has more than ${LIMITS.paragraphs} paragraphs.`);

  const author = oneLine(f[FIELDS.author] ?? "");
  if (!author) errors.push("The name to show is empty.");
  if (author.length > LIMITS.author) errors.push(`The name is longer than ${LIMITS.author} characters.`);
  if (author && !/^[\p{L}\p{N} ._'-]+$/u.test(author)) errors.push("The name may use letters, digits, spaces and . _ ' - only.");

  const text = [title, ...body, author].join("\n");
  if (/https?:\/\/|www\.|<[a-z/]/i.test(text)) errors.push("Links and HTML aren't allowed in the tip or name (use the moment field for a board link).");
  if (BRANDS.test(text)) errors.push("The tip uses a trademarked game name; use the name OnBoard uses instead.");

  const expText = (f[FIELDS.experience] ?? "").trim();
  const experience = EXPERIENCES.find((e) => e === expText);

  const terms = f[FIELDS.terms] ?? "";
  const ticked = (terms.match(/- \[x\]/gi) ?? []).length;
  const boxes = (terms.match(/- \[[ x]\]/gi) ?? []).length;
  if (!boxes || ticked < boxes) errors.push("Not every box under Terms is ticked.");

  if (errors.length) return { errors };
  const tip: PlayerTip = { issue: issue.number, game, title, body, author, added };
  if (experience) tip.experience = experience;
  if (moment) tip.moment = moment;
  return { tip };
}

function oneLine(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** Adds or replaces (same issue) a tip, keeping the list ordered by game then issue. */
export function upsertTip(tips: PlayerTip[], tip: PlayerTip): PlayerTip[] {
  const rest = tips.filter((t) => t.issue !== tip.issue);
  return [...rest, tip].sort((a, b) => (a.game === b.game ? a.issue - b.issue : a.game < b.game ? -1 : 1));
}

/** The issue-form URL with the game and the moment being viewed filled in. */
export function shareTipUrl(repo: string, game: string, gameTitle: string, pageUrl: string): string {
  const q = new URLSearchParams({ template: "player-tip.yml", title: `Tip for ${gameTitle}`, game, moment: pageUrl });
  return `https://github.com/${repo}/issues/new?${q.toString()}`;
}

export const TIPS_REPO = "GamesOnBoard/gamesonboard.github.io";
