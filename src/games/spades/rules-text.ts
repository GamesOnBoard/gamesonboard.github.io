import type { RuleText } from "../../core/game";
import { MAX_HANDS, target } from "./engine";
import type { SpadesOptions } from "./options";

/** Spades rules in our own words, keyed by rule id. */
export function spadesRules(o: SpadesOptions): RuleText[] {
  return [
    { id: "deal", title: "Players and deal", summary: "Four players in two partnerships: North and South against East and West, partners sitting opposite. Each player gets 13 cards from a standard deck. The deal passes clockwise each hand." },
    {
      id: "bid",
      title: "Bidding",
      summary: `Starting left of the dealer, each player bids the number of tricks they expect to take. Partners' bids are added together into one team contract.${o.nil ? " A player may bid nil, promising to take no tricks at all." : " Every bid is at least 1."}`,
    },
    { id: "lead", title: "Leading", summary: "The player left of the dealer leads the first trick; after that, whoever won the last trick leads. Spades may not be led until a spade has been played to an earlier trick, unless the leader has only spades." },
    { id: "follow", title: "Following suit", summary: "Everyone must play a card of the suit led if they can." },
    { id: "trump", title: "Spades are trump", summary: "A player with no card of the suit led may play any card. A spade played this way is a trump and beats every card of the other suits." },
    { id: "trick", title: "Winning a trick", summary: "The highest spade wins the trick. If no spade was played, the highest card of the suit led wins." },
    {
      id: "score",
      title: "Scoring",
      summary: `A team that takes at least its contract scores 10 points per trick bid, plus 1 point for each extra trick (a "bag"). A team that falls short loses 10 points per trick bid.${o.nil ? " A nil bid scores 100 if the bidder takes no tricks and loses 100 otherwise; the nil bidder's tricks do not help the partner's bid and count as bags instead." : ""}${o.bags ? " Every 10 bags a team collects costs it 100 points." : ""} The first team to reach ${target(o)} wins; if both pass it in the same hand, the higher score wins.`,
    },
    { id: "limit", title: "Length limit (ours)", summary: `We stop a match after ${MAX_HANDS} hands; the team ahead wins. The limit is ours.` },
  ];
}
