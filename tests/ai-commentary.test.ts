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
const keyMove = moves.find((m) => m.packet.keyMoment && m.packet.captured.length === 2 && m.packet.candidates.length > 1)!;
const quietMove = moves.find((m) => m.packet.captured.length === 0 && !m.packet.promotes && m.packet.pieceKind === "man" && m.packet.threats.length === 0 && m.packet.piecesAtRisk.length === 0 && m.packet.legalMoveCount > 1)!;

describe("checkers AI facts", () => {
  it("are built for every move, and the template sentence passes the AI guardrail", () => {
    for (const m of moves) {
      const facts = factsOf(m);
      expect(facts.length).toBeGreaterThan(1);
      expect(checkersAi.check(m.text.what, m.packet as FactPacket, facts)).toEqual([]);
    }
  });

  it("give the model the key-moment swing but no percentages to misread otherwise", () => {
    const prompt = aiUserPrompt(factsOf(keyMove));
    expect(prompt).toContain("key moment");
    expect(prompt).toContain(`${keyMove.packet.reaction!.winPct}%`);
    expect(prompt).not.toContain(keyMove.packet.candidates[1].notation);
    expect(aiUserPrompt(factsOf(quietMove))).not.toMatch(/\d%/);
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

// Lines Qwen3 1.7B really wrote for English games 1 and 2 (run on a MacBook Air, 2026-12-09).
describe("real model lines", () => {
  // Frozen copy of the two games the real model was run on (2026-12-09); the live replays have since been re-recorded.
  const english = (JSON.parse(readFileSync("tests/fixtures/checkers-ai-games.json", "utf8")) as { replays: Replay[] }).replays;
  const at = (g: number, m: number) => english[g - 1].moves[m - 1];
  const check = (g: number, m: number, text: string) => checkersAi.check(text, at(g, m).packet as FactPacket, factsOf(at(g, m))).join("; ");

  it("match the stored games", () => {
    expect(at(1, 7).text.what).toBe("Dark's man jumps from a3 to c5, capturing Light's man on b4.");
    expect(at(2, 74).text.what).toBe("Light moves a man from d2 to e1. It reaches the far row and is crowned king.");
  });

  it("rejects the errors the first guardrail missed", () => {
    expect(check(1, 7, "Dark captures Light's piece on b4. Dark's move ends the game.")).toContain("result");
    expect(check(1, 17, "Dark builds up by moving from c3 to b4. Their bot rates this move 64% better than c1-d2.")).not.toBe("");
    expect(check(1, 25, "Dark builds up with a1-b2, improving position at 69%. Light's best move is c1-d2 at 64%.")).not.toBe("");
    expect(check(1, 36, "Light's move to g5 strengthens the position, improving the board. The bot rates this move 31%, while the next best option is rated 2%.")).not.toBe("");
    expect(check(1, 44, 'Light moves man from g5 to f4. Strategy idea "Make a threat" applies.')).toContain("label");
    expect(check(2, 74, "Light crowned king on e1, strengthening the position. Bot rates win at 2% after moving d2-c1.")).not.toBe("");
  });

  it("still accepts its faithful lines", () => {
    expect(check(1, 33, "Dark crowned king by moving from c7 to b8.")).toBe("");
    expect(check(1, 67, "Dark's king jumped from e5 to g3, capturing Light's king on f4.")).toBe("");
    expect(check(2, 47, "Dark's king jumps from c7 to g3, capturing d6 and f4. Light's bot now rates itself at 6%, down 40 points.")).toBe("");
  });
});
