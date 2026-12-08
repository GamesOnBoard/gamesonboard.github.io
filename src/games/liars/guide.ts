import type { StrategyGuide } from "../../core/guide";

/** Liar's Dice strategy in our own words. */
export const liarsGuide: StrategyGuide = {
  intro:
    "Liar's Dice is a game of odds and nerve. You know your own dice exactly and the other cup only by probability, plus whatever your opponent's bids give away. Good players count the expected dice, bid where the truth is likely, and call when the numbers have run out.",
  sections: [
    {
      id: "expect",
      title: "Know the expected count",
      lead: "Start from your own dice, then add the average for the hidden ones.",
      points: [
        "Each hidden die shows a given number one time in six. With ones wild, a die counts for a number one time in three.",
        "So with ones wild and five hidden dice, expect about one and two thirds of them to match any number, plus whatever you hold yourself.",
        "A bid well above that total is probably a lie. A bid at or below it is probably true.",
      ],
      tags: ["Opening bid"],
    },
    {
      id: "call",
      title: "When to call",
      lead: "Call when the bid needs more from the hidden cup than it is likely to have.",
      points: [
        "Work out how many matching dice the bid needs from the other cup after counting your own. If that is more than about half of their dice, the odds favour calling.",
        "Remember you only have to beat the bid, not be sure: if the chance the bid is true is under one half, calling is the better gamble.",
        "Late in the game, with few dice left, the odds swing hard. One or two dice change everything.",
      ],
      tags: ["Good call", "Bad call"],
    },
    {
      id: "raise",
      title: "Raising well",
      lead: "Raise on numbers you hold.",
      points: [
        "When you must raise, move to a number you hold several of. Your bid is then mostly backed by your own dice.",
        "Raising the count on the same number tells your opponent you hold it. That can be true, or a useful lie.",
        "Small raises keep you safe but hand the problem back cheaply. Bids near the expected count put the pressure on your opponent.",
      ],
      tags: ["Raise the count", "Switch to strength", "Small raise"],
    },
    {
      id: "read",
      title: "Reading bids, and bluffing",
      lead: "Every bid is evidence.",
      points: [
        "A player who bids a number, or raises its count, probably holds some of it. Strong bots assume about one extra matching die for each such bid.",
        "Because everyone reads bids, an occasional bluff on a number you do not hold makes your real bids harder to read.",
        "Bluff when a call against you would still be a close thing, not when the count is far out of reach.",
      ],
      tags: ["Bluff"],
    },
    {
      id: "spot-on",
      title: "Spot-on calls",
      lead: "With the Spot-on rule, you can claim a bid is exactly right.",
      points: [
        "A spot-on call wins only if the count matches the bid exactly, so it is a long shot: even with five hidden dice and the bid right on the expected count, it is exact only about a third of the time with wild ones, and about two times in five without.",
        "Call spot-on when your own dice make the bid's number very likely to land exactly, for example when the bid equals what you hold plus the expected count from the other cup, and both cups are small.",
        "The threat of a spot-on call also makes opponents avoid bids that sit exactly on the expected count.",
      ],
      tags: ["Spot-on call"],
    },
    {
      id: "few-dice",
      title: "Few dice left",
      lead: "Down to one or two dice, the game changes character.",
      points: [
        "With few dice in the other cup, the expected count is small and bids run out fast. One die you hold can be the whole difference.",
        "Open low when you are short of dice. Every bid you make has to be backed mostly by your own cup.",
        "When the other cup holds a single die, it matches a given number one time in six, or one in three with wild ones. Count your own dice first, then ask whether the bid needs that one die to match.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "What our bots punish most often.",
      points: [
        "Raising a bid you would call a lie if someone else made it.",
        "Ignoring your own dice when you judge whether a bid is likely.",
        "Always bidding the number you hold most of, which lets the opponent read your cup.",
        "Calling too early, when the bid is still below the expected count.",
      ],
    },
  ],
  sources: [
    {
      title: "Liar's dice, rules and history",
      by: "Wikipedia contributors",
      use: "ideas-only",
      note: "The common bidding rules and the wild-ones and spot-on variants. Rules in our own words.",
      url: "https://en.wikipedia.org/wiki/Liar%27s_dice",
    },
    {
      title: "Dice odds and bot observations",
      by: "OnBoard",
      use: "ours",
      note: "The binomial odds and the bid-reading rule of thumb the bots use.",
    },
  ],
};
