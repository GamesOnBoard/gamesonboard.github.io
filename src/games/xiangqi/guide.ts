import type { StrategyGuide } from "../../core/guide";

/** Xiangqi strategy in our own words. */
export const xiangqiGuide: StrategyGuide = {
  intro:
    "Xiangqi rewards fast development and direct attacks on the palace. The general is stuck in a small box, so a few well-placed pieces can trap it. Watch the chariots: they are by far the strongest pieces, and the side that gets them working first usually leads the attack.",
  sections: [
    {
      id: "opening",
      title: "Opening: get the big pieces out",
      lead: "Chariots, horses and cannons first; advisors and elephants when needed.",
      points: [
        "The most common first move puts a cannon on the middle file, aiming at the enemy palace through the central soldier. It is a real threat, so the reply usually brings a horse out to guard that soldier.",
        "Bring each chariot out early. A chariot stuck in the corner behind its horse does nothing; one on an open file or across the river ties down several enemy pieces.",
        "Move horses before they get blocked. A horse with a piece in front of it is half dead.",
      ],
      tags: ["Central cannon", "Develop"],
    },
    {
      id: "values",
      title: "What the pieces are worth",
      lead: "Chariot about 9, horse and cannon about 4, advisor and elephant 2, soldier 1 (2 across the river).",
      points: [
        "These numbers are rough, but they guide trades: a horse for a cannon is even, a chariot for a horse is a loss.",
        "Cannons are better early, when there are many screens to jump over. Horses get better late, when the board is open and they are no longer blocked.",
        "Do not leave a piece where it can be taken for free. Before each move, ask which enemy pieces can reach the square you are going to.",
      ],
      tags: ["Capture", "Exposed", "Defend"],
    },
    {
      id: "tactics",
      title: "Tactics: checks, forks and screens",
      lead: "Most games are decided by a double attack.",
      points: [
        "A horse or chariot that attacks two pieces at once usually wins one of them. Look for squares that hit the general and another piece together.",
        "A check forces a reply, which gives you a free tempo to bring another piece in.",
        "Cannon tricks: a piece moving onto a cannon's line can suddenly become a screen and let the cannon capture behind it. Count screens on every open file.",
        "The flying-general rule makes the generals attack each other along an open file, so clearing the last piece between them can pin or win material.",
      ],
      tags: ["Check", "Fork", "Attack"],
    },
    {
      id: "palace",
      title: "Defending the palace",
      lead: "Advisors and elephants are defenders. Keep them connected.",
      points: [
        "Advisors guard the points around the general and elephants guard the approaches. Losing them makes the general much easier to mate.",
        "Move a defender only when it closes a real gap, not as a waiting move.",
        "The middle file is the most dangerous line into the palace. Keep it blocked when the enemy has a cannon or chariot on it.",
      ],
      tags: ["Guard the palace", "Checkmate", "Threaten mate", "Stop a mate"],
    },
    {
      id: "soldiers",
      title: "Soldiers and the endgame",
      lead: "A soldier across the river is a real attacker.",
      points: [
        "Before the river a soldier only steps forward and is easy to block. Across it, it can step sideways too and helps trap the general.",
        "Do not push a soldier too far: on the last rank it can only move sideways and stops threatening much.",
        "In the endgame, the side with more attackers usually wins, so trade down when you are ahead.",
      ],
      tags: ["Cross the river", "Improve a piece", "Only move"],
    },
    {
      id: "replies",
      title: "Answering the central cannon",
      lead: "Most games start the same way, so the replies have names.",
      points: [
        "Screen horses: Black brings both horses out to guard the middle soldier. It is the most common and solid answer.",
        "Same-direction cannons: Black also puts a cannon on the middle file, meeting force with force. Sharp and tactical.",
        "Instead of the central cannon, Red can open quietly with an elephant move or by pushing the third or seventh soldier, which leads to slower games.",
        "Whatever the opening, both sides race to get the chariots onto open files. A chariot that arrives a move late often costs the game.",
      ],
    },
    {
      id: "blocking",
      title: "Blocking horses and elephants",
      lead: "Two pieces can be stopped without being captured.",
      points: [
        "A horse moves one step straight, then one step diagonally. If the first point is occupied, that move is blocked, whoever owns the blocking piece. Put a piece on that point to hobble an enemy horse.",
        "An elephant moves two points diagonally and is blocked if the point in between is taken. Elephants never cross the river, so they only defend.",
        "Before you attack with a horse, check its legs: a horse with blocked routes is worth far less than its number.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "What our bots punish most often.",
      points: [
        "Forgetting that a cannon needs exactly one piece between it and its target to capture. Moving a piece onto that line can hand over a capture.",
        "Leaving the generals facing each other down an open file, which is illegal, so the last blocking piece is pinned.",
        "Moving advisors and elephants as waiting moves, which opens holes around the palace.",
        "Keeping a chariot at home in the corner for too long.",
      ],
    },
  ],
  sources: [
    {
      title: "Xiangqi rules as recorded by the Asian Xiangqi Federation and common references",
      by: "Traditional",
      use: "ideas-only",
      note: "The rules of the game are traditional and free to use; everything here is written in our own words.",
    },
    {
      title: "Common piece value tables and opening principles",
      by: "Xiangqi teaching literature, as summarised on Wikipedia",
      use: "ideas-only",
      note: "Rough piece values and the central-cannon opening idea.",
    },
    {
      title: "Bot observations",
      by: "OnBoard",
      use: "ours",
      note: "How the bots trade and attack in our replays.",
    },
  ],
};
