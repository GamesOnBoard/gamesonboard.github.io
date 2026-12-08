import type { StrategyGuide } from "../../core/guide";

/** Tafl strategy in our own words. */
export const taflGuide: StrategyGuide = {
  intro:
    "Tafl games pit a small, mobile defence against a larger attacking army. The two sides want completely different things: the king wants open lines to an escape square, and the attackers want to close every line and squeeze. Learning to think like each side is the heart of the game.",
  sections: [
    {
      id: "corners",
      title: "Attackers: shut the exits first",
      lead: "Blocking escape squares early is worth more than chasing pieces.",
      points: [
        "In corner-escape games, an attacker on a square next to a corner stops the king from sliding into it from that side. Guarding all four corners early takes much of the defenders' play away.",
        "Every time the king gets a clear line to an escape square, you must block it at once. If he gets two at the same time, the game is over.",
        "Build a loose ring first, then tighten it. Rushing at the king with single pieces just gives the defenders captures.",
      ],
      tags: ["Guard the corner", "Block", "Route open", "Tighten the ring"],
    },
    {
      id: "fork",
      title: "Defenders: threaten two exits at once",
      lead: "The attackers can block one line per move. Make them need two.",
      points: [
        "Look for squares from which the king would see two escape squares at the same time. Getting the king there wins.",
        "A single escape threat is still useful: it forces the attackers to answer, which gives you time.",
        "Keep the king mobile. A king boxed in by his own defenders cannot threaten anything.",
      ],
      tags: ["Double escape", "Escape threat", "Escape"],
    },
    {
      id: "capture",
      title: "Captures by sandwich",
      lead: "Two in a line takes a piece; moving between two enemies is safe.",
      points: [
        "A capture only happens when the side that moves closes the sandwich. Stepping into a gap between two enemy pieces does not get your piece captured.",
        "Before you move, check whether the square you land on can be sandwiched next move: is there an enemy piece on one side and an enemy that can reach the other?",
        "Corners and the empty throne act as an extra enemy piece, so pieces next to them are easy targets.",
      ],
      tags: ["Capture", "Attack", "Exposed"],
    },
    {
      id: "king",
      title: "Keeping the king safe",
      lead: "Away from the throne, two attackers are enough.",
      points: [
        "Under the usual Brandubh rules the king off the throne can be taken like any other piece, by two attackers in a line. Move him only where neither side of him can be closed next move.",
        "On or beside the throne he needs four attackers around him, so the centre is a safe home while you prepare.",
        "With the strong-king rule, the king can roam much more boldly.",
      ],
      tags: ["Close in", "King captured"],
    },
    {
      id: "defenders",
      title: "Defenders: use your pieces as screens",
      lead: "Your defenders are there to open lines and shield the king, not to win material.",
      points: [
        "Move defenders out of the king's lines so he can reach the edge.",
        "Trading a defender for an attacker is usually good for the attackers if it loosens your shape near the king, and good for you if it breaks their ring.",
      ],
      tags: ["Make room", "Only move"],
    },
    {
      id: "diagonals",
      title: "Attackers: build diagonal walls",
      lead: "Captures only happen along ranks and files, so diagonal chains are hard to break.",
      points: [
        "Attackers standing corner to corner in a diagonal line block the king just as well as a straight wall, but no defender can get between two of them to sandwich one.",
        "Use diagonal chains to close off each corner region. Four short chains, one per corner, often hold the whole board.",
        "A straight wall with a gap invites a capture from the side. Close gaps diagonally where you can.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "What our bots punish most often.",
      points: [
        "Attackers: chasing captures in the middle while the king walks to the edge.",
        "Attackers: moving a corner guard away to make a capture, which reopens the corner.",
        "Defenders: keeping every defender around the king, so the king has no lines to run along.",
        "Both: landing a piece between an enemy piece and an empty square that another enemy can reach next move.",
      ],
    },
  ],
  sources: [
    {
      title: "Lachesis Lapponica (journal of the 1732 Lapland journey)",
      by: "Carl Linnaeus, 1732; English translation by J. E. Smith, 1811",
      use: "public-domain",
      note: "The only surviving first-hand description of Tablut. Rules in our own words; modern players disagree on details, which is why we offer switches.",
    },
    {
      title: "Hnefatafl rule reconstructions and strategy notes",
      by: "Damian Walker and the World Tafl Federation community",
      use: "ideas-only",
      note: "Common modern Brandubh rules (corner escape, armed king, two-sided king capture off the throne) and the ideas of corner guards and double escape threats.",
    },
    {
      title: "Bot observations",
      by: "OnBoard",
      use: "ours",
      note: "Which plans the bots favour on each board.",
    },
  ],
};
