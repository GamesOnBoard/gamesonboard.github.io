/** Seed for a what-if line, so the same pick always plays out the same way (and a shared link shows the same line). */
export function branchSeed(replayId: string, at: number, notation: string): number {
  let h = 2166136261;
  for (const ch of `${replayId}|${at}|${notation}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Id of the line that branches from `replayId` at move index `at` with `notation`. */
export function branchId(replayId: string, at: number, notation: string): string {
  return `${replayId}~${at}-${notation}`;
}

/**
 * The move to offer as a what-if for a key moment: the key move itself when
 * its player had a choice, otherwise the latest earlier move that had one
 * (a forced capture is a key moment only because of the choice before it).
 */
export function decisionFor(
  moves: Array<{ packet: { legalMoveCount: number; candidates: unknown[] } }>,
  index: number,
): number | null {
  for (let j = index; j >= 0; j--) {
    const p = moves[j].packet;
    if (p.legalMoveCount > 1 && p.candidates.length > 1) return j;
  }
  return null;
}
