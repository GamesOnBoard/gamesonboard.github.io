import { describe, expect, it } from "vitest";
import { applyMove, customState, gameResult, HOME, initialState, legalMovesInfo, START, trackIndex, YARD } from "../src/games/ludo/engine";
import { BLOCKS, CLASSIC, DUEL } from "../src/games/ludo/options";
import { LUDO_LEVELS, simulateGame } from "../src/games/ludo/simulate";
import { ludoRules } from "../src/games/ludo/rules-text";

const Y = YARD;
const empty = () => [[Y, Y, Y, Y], [Y, Y, Y, Y], [Y, Y, Y, Y], [Y, Y, Y, Y]];

describe("track", () => {
  it("each seat starts on its own square and the 52-square track wraps", () => {
    expect(new Set(START).size).toBe(4);
    expect(trackIndex(0, 50)).toBe((START[0] + 50) % 52);
  });
});

describe("rules", () => {
  it("a token leaves the yard only on a 6", () => {
    const s = { ...initialState(CLASSIC), die: 5 };
    expect(legalMovesInfo(s).moves).toEqual([{ die: 5, token: -1 }]);
    const six = { ...initialState(CLASSIC), die: 6 };
    expect(legalMovesInfo(six).moves).toHaveLength(1); // four yard tokens make the same move
    expect(applyMove(six, legalMovesInfo(six).moves[0]).tokens[0][0]).toBe(0);
  });

  it("a 6 earns another roll", () => {
    const s = { ...initialState(CLASSIC), die: 6 };
    expect(applyMove(s, { die: 6, token: 0 }).toMove).toBe(0);
    const t = customState(CLASSIC, (() => { const x = empty(); x[0][0] = 3; return x; })(), 0, 2);
    expect(applyMove(t, { die: 2, token: 0 }).toMove).toBe(1);
  });

  it("landing on a rival captures it and earns a bonus roll", () => {
    const tok = empty();
    tok[0][0] = 20; // Red 20 squares along its route
    const idx = trackIndex(0, 23);
    // Put Green's token on the same track square.
    const gp = (idx - START[1] + 52) % 52;
    tok[1][0] = gp;
    const s = customState(CLASSIC, tok, 0, 3);
    const after = applyMove(s, { die: 3, token: 0 });
    expect(after.tokens[1][0]).toBe(YARD);
    expect(after.toMove).toBe(0);
  });

  it("nobody is captured on a star when stars are safe", () => {
    const tok = empty();
    tok[0][0] = 5;
    const idx = trackIndex(0, 8); // Red's own star
    tok[1][0] = (idx - START[1] + 52) % 52;
    const safe = applyMove(customState(CLASSIC, tok, 0, 3), { die: 3, token: 0 });
    expect(safe.tokens[1][0]).not.toBe(YARD);
    const open = applyMove(customState(BLOCKS, tok, 0, 3), { die: 3, token: 0 });
    expect(open.tokens[1][0]).toBe(YARD);
  });

  it("two tokens of one colour block the way when blocks are on", () => {
    const tok = empty();
    tok[0][0] = 20;
    const idx = trackIndex(0, 22);
    const gp = (idx - START[1] + 52) % 52;
    tok[1][0] = gp;
    tok[1][1] = gp;
    expect(legalMovesInfo(customState(BLOCKS, tok, 0, 4)).moves[0].token).toBe(-1);
    expect(legalMovesInfo(customState(CLASSIC, tok, 0, 4)).moves[0].token).toBe(0);
  });

  it("home needs an exact roll", () => {
    const tok = empty();
    tok[0] = [53, HOME, HOME, HOME];
    expect(legalMovesInfo(customState(CLASSIC, tok, 0, 4)).moves[0].token).toBe(-1);
    const done = applyMove(customState(CLASSIC, tok, 0, 3), { die: 3, token: 0 });
    expect(gameResult(done)!.winner).toBe(0);
  });

  it("two-player games skip Green and Blue", () => {
    const s = customState(DUEL, (() => { const x = empty(); x[0][0] = 3; return x; })(), 0, 2);
    expect(applyMove(s, { die: 2, token: 0 }).toMove).toBe(2);
  });
});

describe("replays", () => {
  it("a simulated game ends with a winner and every cited rule has text", () => {
    const L = LUDO_LEVELS;
    const r = simulateGame({ presetId: "classic", options: CLASSIC, bots: [L.expert, L.club, L.beginner, L.club], seed: 2 });
    expect(r.result.winner).not.toBeNull();
    const ids = new Set(ludoRules(CLASSIC).map((x) => x.id));
    for (const m of r.moves) for (const id of m.packet.ruleIds) expect(ids.has(id)).toBe(true);
    for (const m of r.moves) expect(m.packet.winPcts!.reduce((a, b) => a + b, 0)).toBeGreaterThan(95);
  });
});
