import { checkAiBasics, type AiCommentary } from "../../core/ai";
import type { MoveText, StrategyTag } from "../../core/packet";
import { checkTextAgainstPacket, type FactPacket } from "./explain";

function kings(n: number): string {
  return n === 0 ? "no kings" : n === 1 ? "1 king" : `${n} kings`;
}

/** The facts a model may use for one Checkers move, read straight off the packet. */
export function checkersAiFacts(p: FactPacket, text: MoveText, tags: StrategyTag[], names: readonly string[]): string[] {
  const who = names[p.player];
  const facts = [text.what];
  if (p.legalMoveCount === 1) facts.push(`It was ${who}'s only legal move.`);
  else if (p.forcedCapture) facts.push(`Captures are mandatory, so ${who} had to capture.`);
  for (const t of tags) facts.push(`Strategy idea "${t.label}": ${t.detail}`);
  if (p.legalMoveCount > 1) {
    facts.push(`${who}'s bot rates its own chance to win at ${p.winPct}% after this move.`);
    const alt = p.candidates.find((c) => c.notation !== p.notation);
    if (alt) facts.push(`The next-best move it considered was ${alt.notation}, rated ${alt.winRate}%.`);
  }
  if (p.keyMoment && p.reaction) {
    const dir = p.reaction.swing < 0 ? "dropped" : "rose";
    facts.push(
      `This is a key moment: ${names[p.reaction.player]}'s bot now rates its own chance at ${p.reaction.winPct}%, which ${dir} by ${Math.abs(p.reaction.swing)} points.`,
    );
  }
  const d = p.materialAfter.dark;
  const l = p.materialAfter.light;
  facts.push(`Pieces left: ${names[0]} ${d.men + d.kings} (${kings(d.kings)}), ${names[1]} ${l.men + l.kings} (${kings(l.kings)}).`);
  return facts;
}

/**
 * Guardrail for model text: squares and percentages must come from the packet
 * (the template guardrail), every number must be in the facts, and the text
 * may not talk about captures, kings or threats the move did not have.
 */
export function checkCheckersAiText(text: string, p: FactPacket, facts: string[]): string[] {
  const problems = [...checkTextAgainstPacket(text, p), ...checkAiBasics(text, facts)];
  // "Leaves nothing open to capture" describes a quiet move, not a capture.
  const lower = text.toLowerCase().replace(/\b(nothing|anything|no pieces?|no men)\s+(\w+\s+)?open to capture/g, "");
  const kingFact = p.promotes || p.pieceKind === "king" || p.captured.some((c) => c.kind === "king") || facts.some((f) => / [1-9]\d* kings?\b/.test(f));
  if (/\b(king|kings|crown|crowned|crowning)\b/.test(lower) && !kingFact) problems.push("mentions a king the facts do not have");
  if (/\b(captur\w*|jump\w*|takes?|took)\b/.test(lower) && p.captured.length === 0 && p.piecesAtRisk.length === 0 && p.threats.length === 0) {
    problems.push("mentions a capture the move did not make");
  }
  if (/\b(threat\w*|attack\w*)\b/.test(lower) && p.threats.length === 0 && !facts.some((f) => /threat|attack/i.test(f))) {
    problems.push("mentions a threat the facts do not have");
  }
  if (/\b(win|wins|won)\s+the\s+game\b|\bcheckmate\b/.test(lower)) problems.push("claims a result");
  return problems;
}

export const checkersAi: AiCommentary<FactPacket> = {
  facts: checkersAiFacts,
  check: checkCheckersAiText,
};
