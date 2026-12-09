import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { aiUserPrompt, cleanAiText } from "../src/core/ai";
import { checkersAi } from "../src/games/checkers/ai";
import { PLAYER_NAMES } from "../src/games/checkers/engine";
import { strategyTags, type FactPacket } from "../src/games/checkers/explain";
import type { Replay } from "../src/games/checkers/simulate";

const replays: Replay[] = ["english", "international", "casual"].flatMap(
  (id) => (JSON.parse(readFileSync(`site/public/replays/checkers/${id}.json`, "utf8")) as { replays: Replay[] }).replays,
);
const moves = replays.flatMap((r) => r.moves);
const factsOf = (m: Replay["moves"][number]) => checkersAi.facts(m.packet, m.text, strategyTags(m.packet), PLAYER_NAMES);
const keyMove = moves.find((m) => m.packet.keyMoment && m.packet.captured.length === 2)!;
const quietMove = moves.find((m) => m.packet.captured.length === 0 && !m.packet.promotes && m.packet.pieceKind === "man" && m.packet.threats.length === 0 && m.packet.piecesAtRisk.length === 0 && m.packet.legalMoveCount > 1)!;

describe("checkers AI facts", () => {
  it("are built for every move, and the template sentence passes the AI guardrail", () => {
    for (const m of moves) {
      const facts = factsOf(m);
      expect(facts.length).toBeGreaterThan(1);
      expect(checkersAi.check(m.text.what, m.packet as FactPacket, facts)).toEqual([]);
    }
  });

  it("give the model the key-moment swing and the alternative", () => {
    const prompt = aiUserPrompt(factsOf(keyMove));
    expect(prompt).toContain("key moment");
    expect(prompt).toContain(`${keyMove.packet.reaction!.winPct}%`);
    expect(prompt).toContain(keyMove.packet.candidates[1].notation);
  });
});

describe("checkers AI guardrail", () => {
  const p = keyMove.packet as FactPacket;
  const facts = factsOf(keyMove);
  const [a, b] = p.captured.map((c) => c.square);

  it("accepts a faithful rewrite", () => {
    const text = `${PLAYER_NAMES[p.player]} grabs two men in one turn, jumping from ${p.from} to ${p.to} and taking ${a} and ${b}. That swing drops ${PLAYER_NAMES[p.reaction!.player]}'s chances to ${p.reaction!.winPct}%.`;
    expect(checkersAi.check(text, p, facts)).toEqual([]);
  });

  it("rejects an invented square, number, king or threat", () => {
    expect(checkersAi.check(`A strong jump from ${p.from} to h8 that wins two men.`, p, facts).join()).toContain("square h8");
    expect(checkersAi.check(`A double jump from ${p.from} that lifts the odds to 91%.`, p, facts).join()).toContain("91");
    expect(checkersAi.check(`A double jump from ${p.from} that leaves 11 men on the board.`, p, facts).join()).toContain("11");
    const q = quietMove.packet as FactPacket;
    const qf = factsOf(quietMove);
    expect(checkersAi.check(`A calm step from ${q.from} to ${q.to} that prepares a new king.`, q, qf).join()).toContain("king");
    expect(checkersAi.check(`${PLAYER_NAMES[q.player]} captures nothing yet but jumps ahead from ${q.from} to ${q.to}.`, q, qf).join()).toContain("capture");
    expect(checkersAi.check(`A calm step from ${q.from} to ${q.to} that wins the game.`, q, qf).join()).toContain("result");
  });
});

describe("cleaning model output", () => {
  it("drops thinking blocks, labels and extra sentences", () => {
    expect(cleanAiText("<think>\n\n</think>\n\nCommentary: \"One. Two! Three? Four.\"")).toBe("One. Two! Three?");
    expect(cleanAiText("<think>unfinished")).toBe("");
  });
});

describe("quiet moves", () => {
  it("may say nothing is left open to capture", () => {
    const q = quietMove.packet as FactPacket;
    const text = `${PLAYER_NAMES[q.player]} steps from ${q.from} to ${q.to}, building up without leaving anything open to capture.`;
    expect(checkersAi.check(text, q, factsOf(quietMove))).toEqual([]);
  });
});
