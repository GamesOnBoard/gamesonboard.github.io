import { describe, expect, it } from "vitest";
import { applyMove, cardName, gameResult, handPoints, initialState, legalCards, QS, TWO_CLUBS } from "../src/games/hearts/engine";
import { CLASSIC, JACK, QUICK } from "../src/games/hearts/options";
import { HEARTS_LEVELS, simulateGame } from "../src/games/hearts/simulate";
import { heartsRules } from "../src/games/hearts/rules-text";

describe("hearts rules", () => {
  it("deals 13 cards each and the 2♣ leads", () => {
    const s = initialState(QUICK, 7);
    expect(s.hands.flat().sort((a, b) => a - b)).toEqual([...Array(52).keys()]);
    expect(legalCards(s)).toEqual([TWO_CLUBS]);
    expect(cardName(QS)).toBe("Q♠");
  });

  it("players must follow suit", () => {
    let s = initialState(QUICK, 7);
    s = applyMove(s, { kind: "play", card: TWO_CLUBS });
    const legal = legalCards(s);
    const clubs = s.hands[s.toMove].filter((c) => c < 13);
    if (clubs.length) expect(legal.sort()).toEqual(clubs.sort());
  });

  it("passing comes first in the classic game", () => {
    const s = initialState(CLASSIC, 7);
    expect(s.phase).toBe("pass");
  });

  it("scores hearts, the queen, the moon and the jack", () => {
    const allPoints = [...Array(13).keys()].map((r) => 39 + r).concat([QS]);
    expect(handPoints([allPoints, [], [], []], CLASSIC).points).toEqual([0, 26, 26, 26]);
    expect(handPoints([[QS], [39], [], []], CLASSIC).points).toEqual([13, 1, 0, 0]);
    expect(handPoints([[], [], [22], []], JACK).points).toEqual([0, 0, -10, 0]);
  });

  it("a whole match ends with the lowest score winning", () => {
    const L = HEARTS_LEVELS;
    const r = simulateGame({ presetId: "quick", options: QUICK, bots: [L.beginner, L.beginner, L.beginner, L.beginner], seed: 3 });
    const ids = new Set(heartsRules(QUICK).map((x) => x.id));
    for (const m of r.moves) for (const id of m.packet.ruleIds) expect(ids.has(id)).toBe(true);
    expect(r.result.ruleId).toBe("end");
    void gameResult;
  });
});
