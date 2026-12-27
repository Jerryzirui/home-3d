// The power at every board (#871): what comes in, what goes out, what no device explains, and of which source it is made.
// The feed between two boards runs both ways: from the grid to the garage while the car charges, from the garage's battery
// to the house in the evening. So every number here has a sign, and each board mixes its own colour from what really
// reaches it. What comes into a board always is what leaves it. Pure code, in watts.

import type { Board } from "./boards.ts";
import type { Source } from "./energy.ts";

/** Where power comes from: the share of each source (0..1, adding up to 1). */
export type SourceMix = Record<Source, number>;

export const PURE: Record<Source, SourceMix> = { solar: { solar: 1, battery: 0, grid: 0 }, battery: { solar: 0, battery: 1, grid: 0 }, grid: { solar: 0, battery: 0, grid: 1 } };

/** What nothing explains is worth a word from here on (W): sensors that report at different moments never meet at zero. */
const UNEXPLAINED = 40;
export const unexplained = (watts: number): number => (watts >= UNEXPLAINED ? watts : 0);

/** A battery's sensor counts what its cells take or give; its cable carries so much more while it charges, and less while it gives. */
export const BATTERY_LOSS = 0.09;
/** Less than this into or out of the battery moves no circuit (W). */
export const BATTERY_LEAST = 100;

/**
 * What a circuit's own sensor (`said`) counts beyond the users that are known on it and what gives or charges there
 * (`giving`: + = it charges), `house`: the most the circuit can take. `rest` is used by something, `lost` stays on the way into the battery and out of it. A clamp
 * without a sign reads what the battery sends out as if it came in: then the circuit would take more than the whole house.
 */
export function circuitOwn(said: number, users: number, giving: number, house: number | null): { rest: number; lost: number } {
  if (Math.abs(giving) < BATTERY_LEAST) return { rest: Math.max(0, said - users - giving), lost: 0 };
  const net = giving < 0 && said > 0 && house !== null && said - giving > house * 1.1 ? -said : said;
  const cable = giving > 0 ? giving * (1 + BATTERY_LOSS) : giving / (1 + BATTERY_LOSS);
  const rest = Math.max(0, net - users - cable);
  const lost = net - users - giving - rest;
  // more than a battery can lose: the sensors do not speak of the same moment
  return { rest, lost: Math.abs(lost) <= Math.abs(giving) * BATTERY_LOSS * 1.5 ? lost : 0 };
}

/** What hangs on a board: draws power (over 0) or gives it (under 0), then of `source`; an inverter as a node with its own. */
export interface Hung {
  board: string;
  /** Watts into it; negative: it gives. */
  watts: number;
  source?: Source;
}

/** An inverter: the sun and a battery on one side, a board on the other. */
export interface InverterNode {
  id: string;
  board: string;
  sun: number;
  /** + = the batteries behind it give, - = they charge. */
  battery: number;
}

export interface BoardFlow {
  board: Board;
  /** Over the feed: + = into the board, - = out of it, towards what feeds it. */
  feed: number;
  /** What leaves it without a name; under 0: more leaves than was seen to come in. */
  rest: number;
  /** What the house uses of it, above the noise, else 0. */
  other: number;
  /** What the power in it is made of. */
  mix: SourceMix;
}

export interface PowerTree {
  boards: Map<string, BoardFlow>;
  /** An inverter's own bus: what reaches its battery and its board. */
  inverters: Map<string, { feed: number; mix: SourceMix }>;
}

const blend = (parts: readonly { watts: number; mix: SourceMix }[], none: Source): SourceMix => {
  const sum = parts.reduce((n, p) => n + p.watts, 0);
  if (sum <= 0) return PURE[none];
  const of = (s: Source) => parts.reduce((n, p) => n + p.watts * p.mix[s], 0) / sum;
  return { solar: of("solar"), battery: of("battery"), grid: of("grid") };
};

/**
 * The balance of the tree. `read`: a feed's own sensor (signed, null: none or silent). `grid`: the meter's reading, + =
 * bought. Without a sensor a feed is what hangs on the board less what gives there.
 */
export function powerTree(boards: readonly Board[], hung: readonly Hung[], inverters: readonly InverterNode[], read: (b: Board) => number | null, grid: number | null): PowerTree {
  const down = new Map<string | null, Board[]>();
  for (const b of boards) down.set(b.parent, [...(down.get(b.parent) ?? []), b]);
  const out: PowerTree = { boards: new Map(), inverters: new Map() };
  const invFeed = (i: InverterNode) => i.sun + i.battery;
  const feeds = new Map<string, { feed: number; rest: number }>();
  const feedOf = (b: Board): number => {
    const known = hung.reduce((n, h) => n + (h.board === b.id ? h.watts : 0), 0) - inverters.reduce((n, i) => n + (i.board === b.id ? invFeed(i) : 0), 0) + (down.get(b.id) ?? []).reduce((n, c) => n + feedOf(c), 0);
    let feed = b.parent ? read(b) : null;
    if (!b.parent && b === boards[0] && grid !== null) feed = grid - boards.slice(1).reduce((n, r) => n + (r.parent ? 0 : feedOf(r)), 0);
    else if (!b.parent && b !== boards[0]) feed = read(b);
    // no meter at the street: what is left over may go there or into something nobody measures, so it is only "not measured"
    if (!b.parent && b === boards[0] && grid === null && known < 0) feed = 0;
    feeds.set(b.id, { feed: feed ?? known, rest: feed === null ? 0 : feed - known });
    return feed ?? known;
  };
  for (const root of down.get(null) ?? []) feedOf(root);

  const mixes = new Map<string, SourceMix>();
  const invMix = (i: InverterNode): SourceMix => {
    const key = `inv:${i.id}`;
    const had = mixes.get(key);
    if (had) return had;
    const parts = [{ watts: Math.max(0, i.sun), mix: PURE.solar }, { watts: Math.max(0, i.battery), mix: PURE.battery }];
    const board = boards.find((b) => b.id === i.board);
    if (invFeed(i) < 0 && board) parts.push({ watts: -invFeed(i), mix: boardMix(board) });
    const mix = blend(parts, "solar");
    mixes.set(key, mix);
    return mix;
  };
  // every feed has one way at a time, so no board asks for its own mix on the way to it
  const boardMix = (b: Board): SourceMix => {
    const had = mixes.get(b.id);
    if (had) return had;
    const { feed } = feeds.get(b.id)!;
    const parts: { watts: number; mix: SourceMix }[] = [];
    for (const h of hung) if (h.board === b.id && h.watts < 0) parts.push({ watts: -h.watts, mix: PURE[h.source ?? "battery"] });
    for (const i of inverters) if (i.board === b.id && invFeed(i) > 0) parts.push({ watts: invFeed(i), mix: invMix(i) });
    for (const c of down.get(b.id) ?? []) if (feeds.get(c.id)!.feed < 0) parts.push({ watts: -feeds.get(c.id)!.feed, mix: boardMix(c) });
    // (a home whose meter tells nothing: only what is measured gives it its colour)
    if (feed > 0 && (b.parent || grid !== null)) {
      const up = boards.find((x) => x.id === b.parent);
      parts.push({ watts: feed, mix: up ? boardMix(up) : PURE.grid });
    }
    const mix = blend(parts, "grid");
    mixes.set(b.id, mix);
    return mix;
  };
  for (const b of boards) {
    const { feed, rest } = feeds.get(b.id)!;
    out.boards.set(b.id, { board: b, feed, rest, other: unexplained(rest), mix: boardMix(b) });
  }
  for (const i of inverters) out.inverters.set(i.id, { feed: invFeed(i), mix: invMix(i) });
  return out;
}
