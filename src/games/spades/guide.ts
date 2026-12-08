import type { StrategyGuide } from "../../core/guide";

/** Spades strategy in our own words. */
export const spadesGuide: StrategyGuide = {
  intro:
    "Spades is a partnership game of accurate bidding. A team wins by making its contract every hand without piling up overtricks, and by setting the other team when it overreaches. Most of the skill is in counting your sure tricks and in helping your partner instead of competing with them.",
  sections: [
    {
      id: "bid",
      title: "Bidding: count sure tricks",
      lead: "Aces, protected kings, high spades and spade length.",
      points: [
        "Count each ace outside spades as one trick, a king with at least one small card beside it as most of a trick, and high spades as tricks.",
        "Every spade beyond the third is usually a trick too, and a void or singleton in a side suit lets your spades ruff.",
        "When in doubt, bid a little low. Falling short costs 10 a trick; an extra trick costs only a bag.",
      ],
      tags: ["Count your tricks", "Nil bid"],
    },
    {
      id: "partner",
      title: "Play with your partner",
      lead: "Never fight your partner for a trick.",
      points: [
        "If your partner is already winning the trick, play low and save your high cards for later.",
        "When you lead, a suit your partner is short in lets them trump.",
        "Protect a partner who bid nil: cover their cards with higher ones so they never have to win a trick.",
      ],
      tags: ["Partner's trick", "Duck for nil"],
    },
    {
      id: "trump",
      title: "Using spades",
      lead: "Trumps are your team's reserve tricks.",
      points: [
        "Cash side-suit aces early, before opponents run out of the suit and can trump them.",
        "Trumping a trick your partner would win anyway wastes a spade.",
        "Once spades are broken, leading high spades pulls out the opponents' trumps and makes your side cards safe.",
      ],
      tags: ["Trump", "Spades broken", "Cash an ace", "Lead"],
    },
    {
      id: "score",
      title: "Setting and bags",
      lead: "Defence matters as much as making your own bid.",
      points: [
        "If your team has made its bid, try to set the opponents by taking the tricks they need.",
        "Watch your bags. Ten extra tricks cost 100 points, so late in a match, avoid winning tricks you do not need.",
      ],
      tags: ["Set", "Bags", "Win the trick", "High card", "Play under", "Only card"],
    },
    {
      id: "nil",
      title: "When to bid nil",
      lead: "With the Nil rule, a hand with no tricks in it can be worth 100 points.",
      points: [
        "A good nil hand has no high spades, few spades overall, and low cards in the other suits. A void in a side suit helps, since you can throw dangerous cards when it is led.",
        "A single ace or king anywhere is usually enough to sink a nil. Bid it only if your partner is likely to be able to cover that suit.",
        "If your partner bids nil, your job changes: win the tricks they might be stuck with, and lead suits where they can play low.",
      ],
    },
    {
      id: "trick-play",
      title: "Second hand low, third hand high",
      lead: "Old rules of thumb that still guide trick play.",
      points: [
        "Second to play to a trick, play low: your partner plays last and can win it more cheaply.",
        "Third to play, play high enough to beat the cards already down, so the last player has to use a big card to take it.",
        "Lead from a suit where you hold a sequence of high cards, such as king and queen together. It is hard for the opponents to win the trick cheaply.",
      ],
    },
  ],
  sources: [
    {
      title: "Spades rules and variants",
      by: "John McLeod, pagat.com",
      use: "ideas-only",
      note: "Common partnership rules, nil and bag scoring. Rules and advice here are in our own words.",
    },
    {
      title: "Bot observations",
      by: "OnBoard",
      use: "ours",
      note: "How the bots bid and play in our replays.",
    },
  ],
};
