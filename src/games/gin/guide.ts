import type { StrategyGuide } from "../../core/guide";

/** Gin Rummy strategy in our own words. */
export const ginGuide: StrategyGuide = {
  intro:
    "Gin Rummy is a race to turn ten loose cards into sets and runs. Each turn you take one card and give one away, so every choice is a trade: what helps your hand, and what the card you throw tells (or gives) your opponent.",
  sections: [
    {
      id: "draw",
      title: "Stock or discard?",
      lead: "The upcard is the only free information in the game.",
      points: [
        "Take the upcard when it completes a meld or clearly cuts your deadwood; otherwise draw from the stock.",
        "Taking an upcard shows your opponent what you collect, so don't take one just because it is low.",
        "Watch what your opponent takes and what they pass up: it tells you which ranks and suits they hold.",
      ],
      tags: ["Take the discard", "Draw blind"],
    },
    {
      id: "shed",
      title: "What to throw",
      lead: "Get rid of high, lonely cards first.",
      points: [
        "Early on, throw high cards that fit nothing (a lone king or queen): they cost 10 points each if you are caught.",
        "Keep pairs and two-card runs (like 6♥7♥); they are one card away from a meld.",
        "A middle card like a 7 fits more runs than an ace or king, so it is more likely to become a meld.",
        "Avoid throwing a card your opponent just showed interest in, or a card next to one they picked up.",
      ],
      tags: ["Shed deadwood", "Close to knocking"],
    },
    {
      id: "knock",
      title: "When to knock",
      lead: "Knock early, but watch the undercut.",
      points: [
        "Knocking as soon as you can is usually right in the first half of the hand, while your opponent still holds high cards.",
        "Late in the hand, your opponent's deadwood is lower and an undercut becomes likely; knock only with very little deadwood or play on for gin.",
        "Gin earns a 25-point bonus and stops lay-offs, but waiting for it gives your opponent more turns to knock first.",
      ],
      tags: ["Knock", "Gin", "Undercut"],
    },
    {
      id: "defend",
      title: "Defending",
      lead: "When your opponent knocks, every point of deadwood counts.",
      points: [
        "Lower your deadwood as the stock shrinks, even if it means breaking up a hopeful pair of high cards.",
        "Loose cards that extend the knocker's runs or sets can be laid off and stop counting.",
        "If the stock is nearly gone, a dead hand costs nobody anything; avoid big risks then.",
      ],
      tags: ["Lay off"],
    },
    {
      id: "live-cards",
      title: "Live and dead cards",
      lead: "A card in the discard pile cannot help anyone again.",
      points: [
        "If two of the four sevens are already discarded, your pair of sevens can never become a set. Keep pairs and runs whose missing cards are still live.",
        "A card next to discards in its suit is safer to throw: if 8♣ and 9♣ are gone, your 7♣ cannot fit a club run with them.",
        "Late in the hand, count what is still possible for you. A hand full of dead pairs is just deadwood.",
      ],
    },
    {
      id: "gin-only",
      title: "With the Gin only rule",
      lead: "No knocking means every hand is a race to a perfect hand.",
      points: [
        "Deadwood only matters when the stock runs out, so you can keep high pairs and long shots far longer.",
        "Look for flexible cards that fit both a set and a run, such as a 7♥ when you hold 7♣ and 8♥. They double your ways to finish.",
        "Watch your opponent's pickups even more closely. With no early knock to fear, stopping their last meld is the main defence.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Keeping high cards for too long hoping to make a set of kings.",
        "Taking every low upcard, which tells your opponent your whole plan.",
        "Waiting for gin with 3 points of deadwood while the opponent gets closer each turn.",
      ],
    },
  ],
  sources: [
    {
      title: "Gin Rummy rules and variants",
      by: "John McLeod, pagat.com",
      use: "ideas-only",
      note: "Common rules, scoring and the ideas of play. Rules and advice here are in our own words.",
    },
    {
      title: "Bot observations",
      by: "OnBoard",
      use: "ours",
      note: "How the bots draw, discard and knock in our replays.",
    },
  ],
};
