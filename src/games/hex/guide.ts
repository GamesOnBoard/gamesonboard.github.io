import type { StrategyGuide } from "../../core/guide";

/** Hex strategy in our own words. */
export const hexGuide: StrategyGuide = {
  intro:
    "Hex has one rule: join your two edges. There are no captures and no draws, so every stone is about connection. The first player would win with perfect play, which is why the swap rule makes the first stone a fair offer rather than a free gift. Good play is less about racing in a straight line and more about stones that link up loosely but cannot be cut.",
  sections: [
    {
      id: "centre",
      title: "Start near the centre",
      lead: "A central stone reaches both of your edges and gets in the way of both of theirs.",
      points: [
        "Stones in the middle of the board help you in every direction. Stones on the edge mostly help one way.",
        "With the swap rule on, Red should not open too strongly in the centre, or Blue simply takes the stone. Openings a little off centre, or near a corner, are a fair offer.",
        "Blue swaps when the opening stone looks better than anything Blue could play in reply.",
      ],
      tags: ["Swap"],
    },
    {
      id: "bridge",
      title: "The bridge",
      lead: "Two stones with two empty cells between them are as good as joined.",
      points: [
        "Place a stone so that it and an existing stone share two empty neighbours. If the opponent takes one of them, you take the other and stay connected.",
        "A bridge covers more distance than placing stones side by side, so chains of bridges cross the board quickly.",
        "Answer an intrusion into your bridge at once, unless you have something more urgent.",
      ],
      tags: ["Bridge"],
    },
    {
      id: "block",
      title: "Block from a distance",
      lead: "A stone right in front of an enemy stone is easy to walk around.",
      points: [
        "Blocking adjacent to the opponent's stone usually fails: they step around it with a bridge.",
        "Block a few cells ahead of their path instead, where your stone also helps your own connection.",
        "The best stones in Hex do two jobs at once: they lengthen the opponent's path and shorten yours.",
      ],
      tags: ["Block"],
    },
    {
      id: "edges",
      title: "Reaching the edge",
      lead: "A stone on the second row is already connected to the edge.",
      points: [
        "A stone one row away from your edge has two empty edge cells below it. If the opponent takes one, take the other. This is the smallest edge template.",
        "Stones on the third and fourth rows can also be safely joined to the edge if enough empty space lies below them. Learning these shapes, called edge templates, is how strong players count.",
        "So you rarely need to fill in the last row early. Spend the tempo in the middle instead.",
      ],
      tags: ["Threat", "Double threat", "Connection"],
    },
    {
      id: "count",
      title: "Count the race",
      lead: "Ask how many more stones each side needs.",
      points: [
        "The bots measure the race by the fewest empty cells each side still has to fill, giving extra weight to routes that cannot be cut with one stone.",
        "A move that leaves your opponent one cell from connecting loses on the spot. Check their shortest path before every move.",
        "When you are behind in the race, a move that only advances you is too slow. You must block.",
      ],
      tags: ["Advance", "Allows a win"],
    },
    {
      id: "ladders",
      title: "Ladders along the edge",
      lead: "A row of forced moves along an edge decides many games.",
      points: [
        "A ladder happens when you push along the second row toward your edge and the opponent blocks each step on the first row. Each of your stones threatens to connect, so they must answer every time.",
        "Ladders favour the defender unless they run into one of your stones further along. That stone is called a ladder escape: plan for one before you start the ladder.",
        "If you are the one blocking, check where the ladder leads. If it ends at an escape for your opponent, cut it short earlier.",
        "Ladders on the third row exist too, and are easier for the attacker, because a stone on the third row is often already safely connected.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Placing stones in a solid line, one next to the other. It is slow and easy to block.",
        "Blocking right next to the opponent's stone instead of ahead of it.",
        "Forgetting that the opponent's path can wind sideways around your wall.",
      ],
      tags: ["Position"],
    },
  ],
  sources: [
    {
      title: "Hex Strategy: Making the Right Connections",
      by: "Cameron Browne, 2000",
      use: "ideas-only",
      note: "The ideas of bridges, edge templates and blocking at a distance, in our own words.",
    },
    {
      title: "Queenbee and the two-distance evaluation",
      by: "Jack van Rijswijck, 2000",
      use: "ideas-only",
      note: "The two-distance idea our bots use to measure the race.",
    },
    {
      title: "Hex (board game), history and swap rule",
      by: "Piet Hein (1942) and John Nash (1948), as summarized by Wikipedia",
      use: "ideas-only",
      note: "History and the facts that the first player wins in theory and that draws are impossible.",
      url: "https://en.wikipedia.org/wiki/Hex_(board_game)",
    },
    {
      title: "Bot observations",
      by: "OnBoard",
      use: "ours",
      note: "Which moves the bots favour and the count-the-race advice.",
    },
  ],
};
