import type { RuleText } from "../../core/game";
import { MAX_PLIES } from "./engine";
import type { ShogiOptions } from "./options";

/** Shogi rules in our own words, keyed by rule id. */
export function shogiRules(o: ShogiOptions): RuleText[] {
  const gone = [o.rookHandicap ? "rook" : "", o.bishopHandicap ? "bishop" : ""].filter(Boolean);
  return [
    {
      id: "setup",
      title: "Board and setup",
      summary: `A 9 by 9 board. Each side has a king, two gold generals, two silver generals, two knights, two lances, a bishop, a rook and nine pawns. Pieces of both sides look the same; they point toward the opponent. Sente moves first.${gone.length ? ` In this handicap game Gote starts without the ${gone.join(" and ")} and moves first instead.` : ""}`,
    },
    {
      id: "move",
      title: "How pieces move",
      summary: "King: one square any way. Gold: one square any way except diagonally back. Silver: one square diagonally, or straight forward. Knight: two forward and one to the side, jumping. Lance: any distance straight forward. Bishop: any distance diagonally. Rook: any distance along a rank or file. Pawn: one square straight forward, and it captures that way too.",
    },
    { id: "capture", title: "Capturing", summary: "A piece captures by moving onto an enemy piece. The captured piece is not out of the game: it goes into the captor's hand, now on the captor's side." },
    {
      id: "drop",
      title: "Drops",
      summary: "Instead of moving, you may put any piece from your hand onto any empty square, unpromoted. Three limits: a piece may not be dropped where it could never move again (a pawn or lance on the last rank, a knight on the last two); you may not drop a pawn on a file that already has one of your unpromoted pawns; and a pawn drop may not give checkmate at once.",
    },
    {
      id: "promote",
      title: "Promotion",
      summary: "The last three ranks on the far side are the promotion zone. A piece that moves into, within or out of the zone may promote: pawn, lance, knight and silver then move like a gold; a bishop becomes a horse (adds one step straight); a rook becomes a dragon (adds one step diagonally). Kings and golds never promote. A piece that could never move again must promote.",
    },
    { id: "check", title: "Check", summary: "A king under attack is in check and must be saved at once, by moving it, blocking (drops count) or capturing the attacker. You may never leave your own king in check." },
    { id: "win", title: "Winning", summary: "You win by checkmate: the enemy king is in check and nothing can save it." },
    { id: "repetition", title: "Repetition", summary: "If the same position, with the same pieces in hand and the same player to move, comes up four times, the game is a draw. Under tournament rules a player giving check every move in such a cycle loses instead; we leave that out." },
    { id: "limit", title: "Length limit (ours)", summary: `We call a game a draw after ${MAX_PLIES / 2} moves each. The limit is ours.` },
  ];
}
