import type { StrategyGuide } from "../../core/guide";

/** Chess strategy in our own words. */
export const chessGuide: StrategyGuide = {
  intro:
    "Chess has been studied for centuries, but a handful of principles carry beginners a long way: develop your pieces, fight for the centre, keep your king safe, and never leave a piece where it can be taken for free. Most games between newer players are decided by a simple tactic, so learn to spot forks and loose pieces first.",
  sections: [
    {
      id: "opening",
      title: "Opening: centre, development, castle",
      lead: "In the first ten moves, every move should bring a new piece into play.",
      points: [
        "Put a pawn on e4 or d4 (e5 or d5 for Black). Centre pawns control key squares and open lines for the bishops and queen.",
        "Bring knights and bishops off the back rank before moving the same piece twice.",
        "Castle early. A king in the centre gets caught when the position opens.",
        "Do not bring the queen out too soon: smaller pieces chase it and gain time.",
      ],
      tags: ["Take the centre", "Develop", "King safety", "Early queen"],
    },
    {
      id: "values",
      title: "What the pieces are worth",
      lead: "Pawn 1, knight 3, bishop 3, rook 5, queen 9.",
      points: [
        "Use these numbers to judge trades. Giving a rook for a knight loses about two pawns' worth.",
        "Before each move, ask which of your pieces are attacked and which are defended. A piece with more attackers than defenders is in danger.",
        "Two bishops together are often worth a little more than bishop and knight in open positions.",
      ],
      tags: ["Capture", "Exposed"],
    },
    {
      id: "tactics",
      title: "Tactics: forks, checks and loose pieces",
      lead: "Most games are won by a double attack.",
      points: [
        "A fork attacks two things at once. Knights are famous for it, but queens and pawns fork too.",
        "Checks force a reply. Look at every check, capture and threat for both sides before choosing a quiet move.",
        "Undefended pieces are targets: a single attack wins them. Keep your pieces protecting each other.",
      ],
      tags: ["Fork", "Attack", "Check"],
    },
    {
      id: "endgame",
      title: "Endgames: kings and pawns",
      lead: "When the queens are gone, the king becomes a fighting piece.",
      points: [
        "Bring the king toward the centre once the danger of mate is over.",
        "Passed pawns, with no enemy pawns in front of them or on the next files, must be pushed. Every square closer to promotion makes them harder to stop.",
        "When you are ahead in material, trade pieces, not pawns. Simple positions are easier to win.",
      ],
      tags: ["Push the pawn", "Promotion", "Improve a piece"],
    },
    {
      id: "mate",
      title: "Finishing the game",
      lead: "Checkmate needs teamwork: a single piece rarely mates alone.",
      points: [
        "Back-rank mates happen when the king hides behind its own pawns and a rook or queen reaches the last rank. Give your king a little air.",
        "When winning, check that you are not giving stalemate: if the enemy has no legal move but is not in check, the game is a draw.",
      ],
      tags: ["Checkmate", "Only move"],
    },
  ],
  sources: [
    {
      title: "Chess Fundamentals",
      by: "José Raúl Capablanca, 1921",
      use: "public-domain",
      note: "Opening principles, endgame technique and the value of the king in the endgame. Advice paraphrased in our own words.",
    },
    {
      title: "Laws of chess as commonly played",
      by: "Traditional; codified by national and international chess bodies",
      use: "ideas-only",
      note: "Rules of play and the draw rules, written here in our own words.",
    },
    {
      title: "Bot observations",
      by: "OnBoard",
      use: "ours",
      note: "Which plans and tactics come up in our bot games.",
    },
  ],
};
