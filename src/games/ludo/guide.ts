import type { StrategyGuide } from "../../core/guide";

/** Ludo strategy in our own words. */
export const ludoGuide: StrategyGuide = {
  intro:
    "Ludo is mostly luck, but not only luck. Over a game you make dozens of small choices about which token to move, and good choices add up. The aim is simple: lose as few tokens to captures as you can, and capture rivals when it is cheap.",
  sections: [
    {
      id: "out",
      title: "Get tokens out early",
      lead: "More tokens on the board means more choices for every roll.",
      points: [
        "With only one token out, every roll moves that token, wherever it lands. With three or four out, you can pick the safest move.",
        "Use a 6 to bring out a new token when the start square is quiet, and to move on when it is not.",
        "Do not bring every token out into a crowd of rivals all at once; they become a row of targets.",
      ],
      tags: ["New token out", "Stuck"],
    },
    {
      id: "danger",
      title: "Know the danger zone",
      lead: "A rival can only capture you with an exact roll from behind.",
      points: [
        "A token is at risk when a rival token sits one to six squares behind it. Seven or more squares behind is safe for this turn, apart from rolls of 6 that earn another roll.",
        "Being ahead of a rival is safer than being just behind its path: you see the threat, it does not chase you.",
        "When you must take a risk, risk the token that has travelled least. Losing a token that just left the yard costs little.",
      ],
      tags: ["In range", "Advance"],
    },
    {
      id: "safe",
      title: "Use safe squares and the home column",
      lead: "Some squares cannot be attacked at all.",
      points: [
        "Start squares are always safe, and so are the stars when the Stars are safe rule is on. Park there while rivals pass.",
        "Once a token enters its home column, nobody can touch it. Getting a far-travelled token there is worth a lot.",
        "Do not hurry tokens that are already safe. Spend rolls on tokens that are in danger.",
      ],
      tags: ["Safe square", "Safe in the home column", "Home"],
    },
    {
      id: "capture",
      title: "When to capture",
      lead: "Capturing sends a rival back to the yard, which can cost them dozens of turns' worth of progress.",
      points: [
        "Capture a token that has travelled far whenever you can. It is the biggest swing in the game.",
        "After a capture your token sits where the rival was. Check who else is in range before you jump.",
        "Sitting a few squares behind a rival's token (the chase) threatens it next turn, but it also exposes you to anyone behind you.",
      ],
      tags: ["Capture", "Chase"],
    },
    {
      id: "blocks",
      title: "With the Blocks rule",
      lead: "Two tokens of one colour form a wall.",
      points: [
        "A wall just in front of a rival's token can hold it up for several turns.",
        "Walls are also safe in this rule set, since stars are not. Pair up tokens when rivals are close behind.",
        "Do not hold a wall too long: two tokens standing still are two tokens not getting home.",
      ],
    },
    {
      id: "table",
      title: "Four players: play the table",
      lead: "With four players, your real rival is whoever is ahead.",
      points: [
        "When you have a choice of captures, take the token of the player closest to winning. Hurting a player who is far behind helps the leader.",
        "Rivals also threaten each other. A token sitting just ahead of two rivals is more likely to be hit than one ahead of a single rival.",
        "Stay out of the stretch just after another player's start square: every token they release lands there.",
      ],
    },
    {
      id: "endgame",
      title: "The last tokens",
      lead: "Late in the game, rolls get wasted, and a hunter token can still swing it.",
      points: [
        "Tokens in the home column need an exact roll to finish under the usual rules. Keep a token on the main track as long as you can, so that every roll has a use.",
        "A token kept a little behind the leaders can capture a far-travelled rival late on, the biggest swing there is. Do not rush your last token past everyone.",
        "When you are far ahead, stop chasing captures and get tokens to safety. Only a capture of your own can lose you the game.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Racing one token home while the others sit in the yard.",
        "Moving a token that is already safe instead of one in danger.",
        "Landing just in front of a rival's freshly released token.",
      ],
    },
  ],
  sources: [
    {
      title: "Our analysis of the game",
      by: "OnBoard, 2026",
      use: "ours",
      note: "Ludo has no classic strategy text that we can use. These are the principles our bot plays by, which are widely shared among players.",
    },
  ],
};
