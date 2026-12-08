import { FOSTER_HOYLE, type StrategyGuide } from "../../core/guide";

/** Hearts strategy in our own words. */
export const heartsGuide: StrategyGuide = {
  intro:
    "In Hearts you want to take no tricks with points in them: each heart costs one point and the queen of spades costs thirteen. Good play is mostly about getting rid of dangerous cards early and safely, and watching for the one player who tries to take everything.",
  sections: [
    {
      id: "pass",
      title: "Passing",
      lead: "The three cards you pass shape your whole hand.",
      points: [
        "Pass high spades (A♠, K♠) and the Q♠ unless you hold several low spades to protect them.",
        "Pass high hearts, which are likely to win heart tricks later.",
        "Emptying a short suit (making a void) lets you throw away point cards when that suit is led.",
      ],
      tags: ["Pass"],
    },
    {
      id: "queen",
      title: "The queen of spades",
      lead: "Thirteen points in one card.",
      points: [
        "If you hold the Q♠ with few spades, keep it hidden and wait for a chance to throw it on someone else's trick.",
        "If you have many low spades, leading spades can force the A♠ or K♠ out and the queen to fall where you want.",
        "Without the queen, lead low spades to flush it out, but never play the A♠ or K♠ while it is still loose.",
      ],
      tags: ["Dump the queen", "Queen escapes"],
    },
    {
      id: "ducking",
      title: "Duck and lead low",
      lead: "Winning a trick is only bad if it has points in it.",
      points: [
        "Play just under the winning card when you can (ducking), so someone else takes the trick.",
        "Get rid of high cards early in a suit, while nobody can throw points on them yet.",
        "Lead low cards so someone else wins, and keep a few low cards to escape the lead later.",
      ],
      tags: ["Duck", "Lead low", "Play under", "High card", "Clean trick", "Takes points", "Throw a heart", "Hearts broken"],
    },
    {
      id: "moon",
      title: "Shooting the moon",
      lead: "Take every point and everyone else scores 26.",
      points: [
        "Try it only with a very strong hand: long suits, high hearts and control of spades.",
        "If one player is taking every point trick, someone must take one heart to stop them, even at a small cost.",
      ],
      tags: ["Shot the moon"],
    },
    {
      id: "count",
      title: "Count cards",
      lead: "Thirteen cards per suit, and you can track them.",
      points: [
        "Count how many cards of each suit have been played, and note who has shown out of a suit.",
        "A player who cannot follow suit can throw anything, so expect point cards when they are void.",
        "With the J♦ rule on, the jack is worth winning; count diamonds so you know when it can fall.",
      ],
    },
    {
      id: "voids",
      title: "Using a void",
      lead: "Once you are out of a suit, every trick in it is a chance to unload.",
      points: [
        "When you cannot follow suit, throw the Q♠ first if you still hold it. Nothing else costs as much.",
        "Next, throw high hearts, then high cards in suits where you might be forced to win a trick later.",
        "Watch for the reverse: once an opponent shows out of a suit, leading that suit invites them to throw points on whoever wins it, which may be you.",
      ],
    },
    {
      id: "scoreboard",
      title: "Play to the scoreboard",
      lead: "The match ends when anyone reaches the limit, and the lowest score wins.",
      points: [
        "If you are far ahead (lowest), try to end the match: points dumped on the player near the limit push them over.",
        "If you are behind, avoid ending it: do not hand a high-scoring player the points that finish the game while someone else leads.",
        "When choosing who should take an unavoidable trick, prefer the current leader. A point on the leader is worth more to you than a point on someone already far behind.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Holding the A♠ or K♠ too long and catching the queen.",
        "Keeping only high cards in a suit, so you win every trick in it.",
        "Letting one player shoot the moon because nobody wants a single heart.",
      ],
    },
  ],
  sources: [
    { ...FOSTER_HOYLE, note: "Its Hearts chapter covers the game, its laws and illustrative hands. Public domain in the US." },
    {
      title: "Common knowledge of the game",
      by: "No single author",
      use: "ideas-only",
      note: "Passing, ducking and shooting the moon are standard ideas of play, stated here in our own words.",
    },
  ],
};
