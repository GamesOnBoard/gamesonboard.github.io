import type { StrategyGuide } from "../../core/guide";

/** Shogi strategy in our own words. */
export const shogiGuide: StrategyGuide = {
  intro:
    "Shogi looks like chess, but drops change everything: nothing ever leaves the game, so the board rarely simplifies and attacks get stronger, not weaker, as pieces are traded. Good players build a castle for their king early and then race to attack the other king before their own falls.",
  sections: [
    {
      id: "castle",
      title: "Build a castle first",
      lead: "Golds and silvers belong next to the king.",
      points: [
        "Move the king away from the rook's side and surround it with a gold or two and a silver. Many famous castles exist, but the idea is always the same.",
        "Do not attack with your golds; they are defenders. Silvers can do both.",
        "A king left on its starting square is easy to attack with drops.",
      ],
      tags: ["Build a castle", "Check"],
    },
    {
      id: "values",
      title: "What the pieces are worth",
      lead: "Roughly: pawn 1, lance 3, knight 4, silver 5, gold 6, bishop 8, rook 10.",
      points: [
        "A piece in hand is worth a little more than the same piece on the board, because it can appear anywhere.",
        "Promoted rooks (dragons) and bishops (horses) are the strongest pieces in the game.",
        "Trades are not neutral as in chess: whoever can use the traded pieces first as drops gains.",
      ],
      tags: ["Capture", "Exposed", "Promotion"],
    },
    {
      id: "drops",
      title: "Drops: attack from nowhere",
      lead: "A piece in hand is a threat everywhere at once.",
      points: [
        "Count the pieces in your opponent's hand before every move. A gold in hand means any square next to your king can become dangerous.",
        "Pawn drops are cheap ways to block a line, attack a piece, or stop a rook.",
        "A drop that forks two pieces, or gives check and attacks something, often wins material outright.",
      ],
      tags: ["Drop", "Fork", "Attack"],
    },
    {
      id: "attack",
      title: "Attack: open a file and promote",
      lead: "The rook's file is the usual way in.",
      points: [
        "Push the pawn in front of your rook to trade it off; the open file lets the rook reach the promotion zone.",
        "Once promoted, a dragon behind enemy lines can pick off loose pieces and support mating drops.",
        "In the endgame, speed beats material: count how many moves each side needs to mate the other.",
      ],
      tags: ["Checkmate", "Improve a piece", "Only move"],
    },
  ],
  sources: [
    {
      title: "Shogi rules as published by national shogi associations",
      by: "Traditional",
      use: "ideas-only",
      note: "Rules of play and the handicap setups, written here in our own words.",
    },
    {
      title: "Common shogi teaching material (castles, piece values, the rook-file attack)",
      by: "Shogi teaching literature, as summarised on Wikipedia",
      use: "ideas-only",
      note: "Ideas only; all wording is ours.",
    },
    {
      title: "Bot observations",
      by: "OnBoard",
      use: "ours",
      note: "How the bots attack and defend in our replays.",
    },
  ],
};
