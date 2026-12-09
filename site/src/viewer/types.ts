import type { GameResult, Preset, RuleText, SwitchInfo } from "../../../src/core/game";
import type { BotLook } from "../bots";
import type { StrategyGuide } from "../../../src/core/guide";
import type { BasePacket, MoveText, StrategyTag } from "../../../src/core/packet";
import type { AiCommentary } from "../../../src/core/ai";

export interface ViewerMove {
  packet: BasePacket;
  text: MoveText;
}

export interface ViewerReplay<O> {
  id: string;
  presetId: string;
  options: O;
  players: Array<{ side: string; bot: { name: string } }>;
  moves: ViewerMove[];
  result: GameResult;
  keyMoments: number[];
}

export interface BoardView<S, R> {
  state: S;
  prev: S | null;
  replay: R | null;
  /** Moves applied so far (0 = start position). */
  step: number;
  animate: boolean;
  reducedMotion: boolean;
}

/** Everything the shared replay viewer needs to know about one game. */
export interface GameAdapter<O, S, R extends ViewerReplay<O>> {
  id: string;
  title: string;
  playerNames: readonly [string, string];
  presets: Preset<O>[];
  /** Short tab label per preset id. */
  presetLabels: Record<string, string>;
  switches: SwitchInfo<O>[];
  switchOn(o: O, key: keyof O): boolean;
  /** Returns new options with one switch flipped. */
  withSwitch(o: O, key: keyof O, on: boolean): O;
  rules(o: O): RuleText[];
  /** Start position for a replay (or for bare options when there is none). */
  initial(r: R | null, o: O): S;
  apply(s: S, move: R["moves"][number], index: number, r: R): S;
  firstMover(r: R | null, o: O): number;
  strategyTags(packet: R["moves"][number]["packet"]): StrategyTag[];
  /** What the first player says before move 1. */
  startText(r: R | null, o: O): { what: string; why: string; ruleIds: string[] };
  renderBoard(el: HTMLElement, v: BoardView<S, R>): void;
  piecesLabel(s: S, player: number): string;
  /** Seats taking part (default [0, 1]). */
  seats?(o: O): number[];
  /** Whether a seat sits above or below the board (default: seat 1 on top). */
  seatSide?(p: number): "top" | "bottom";
  /** Colour of a seat in the meter. */
  seatColor?(p: number): string;
  /** Avatar colours for a seat (default: charcoal for seat 0, ivory for seat 1). */
  botLook?(p: number): BotLook;
  /** Board width divided by height. */
  aspect: number;
  /** Where the meter label comes from: "Bots' estimate" by default. */
  meterLabel?: string;
  makeWorker(): Worker;
  /** Strategy guide shown in the drawer's Strategy tab. */
  guide?: StrategyGuide;
  /**
   * What-if lines: the game's worker also takes
   * { type: "branch", replay, at, notation, seed } and answers with
   * { type: "move", move, index } for each move, then { type: "done", replay }.
   */
  whatIf?: { seed(replayId: string, at: number, notation: string): number };
  /** Opt-in live AI commentary written in the visitor's browser (beta). */
  ai?: AiCommentary<R["moves"][number]["packet"]>;
}
