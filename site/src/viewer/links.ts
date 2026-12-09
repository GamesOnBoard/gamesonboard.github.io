/**
 * Small pure helpers for the viewer, kept apart from the DOM code so tests
 * can check them.
 */

export interface DeepLink {
  presetId: string;
  /** 0-based index of the prepared game. */
  game: number;
  /** Moves to show, or null to start at the beginning. */
  move: number | null;
  /** What-if picks, in order: replace move index `at` with `notation`. */
  tries: Array<{ at: number; notation: string }>;
}

/**
 * Reads a deep link such as "#preset=english&game=2&move=20". Unknown presets
 * fall back to the default, and a game or move that is not a whole number is
 * ignored rather than breaking the page.
 */
export function parseDeepLink(hash: string, presetIds: string[], fallback: string): DeepLink {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const preset = params.get("preset");
  const whole = (v: string | null) => (v !== null && /^\d+$/.test(v.trim()) ? Number(v) : null);
  const game = whole(params.get("game"));
  return {
    presetId: preset !== null && presetIds.includes(preset) ? preset : fallback,
    game: game !== null && game >= 1 ? game - 1 : 0,
    move: whole(params.get("move")),
    tries: parseTries(params.get("try")),
  };
}

/** "23:b6-a5,40:c3xe5" → picks; anything malformed is dropped. */
export function parseTries(v: string | null): Array<{ at: number; notation: string }> {
  if (!v) return [];
  const out: Array<{ at: number; notation: string }> = [];
  for (const part of v.split(",")) {
    const m = /^(\d+):([^,]{1,60})$/.exec(part.trim());
    if (!m) break;
    out.push({ at: Number(m[1]), notation: m[2] });
  }
  return out;
}

export function formatTries(tries: Array<{ at: number; notation: string }>): string {
  return tries.map((t) => `${t.at}:${t.notation}`).join(",");
}

/** "1 key moment", "3 key moments". */
/** The step to show for the next key moment after `step`, or null when none is left. */
export function nextKeyStep(keyMoments: number[], step: number): number | null {
  const ply = keyMoments.find((k) => k + 1 > step);
  return ply === undefined ? null : ply + 1;
}

/** Label for the key-moment button: it says so when there is nothing to jump to. */
export function keyButtonLabel(keyMoments: number[], step: number): string {
  if (keyMoments.length === 0) return "No key moments";
  return nextKeyStep(keyMoments, step) === null ? "No more key moments" : "Next key moment";
}

/** "Dark wins", "Defenders win", "Geese win", "North and South win". */
export function sideWins(side: string): string {
  const many = /s$/.test(side) || / and /.test(side) || side === "Geese";
  return `${side} ${many ? "win" : "wins"}`;
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

