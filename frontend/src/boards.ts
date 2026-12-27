// Consumer units and their circuits (#871): the tree the power runs through. Every consumer unit of the plan can say what
// feeds it (the grid, another one, or that it is no part of the power at all, like an isolator that only looks like one);
// circuits are children of a board, devices hang on a circuit or straight on a board. A plan that says none of this has
// one board, the first meter or consumer unit in it, and the circuits its devices name. Pure code.

import type { Building, Circuit, Floor, Furniture } from "./model.ts";
import { energyRole, packInfo } from "./packs.ts";

/** `fed_by`: straight from the grid (a second supply), or not part of the power flow. */
export const FED_BY_GRID = "grid";
export const NOT_FED = "none";
/** The board of a plan from before there was an item for it (a spot in the energy settings). */
export const SPOT = "meter";

export interface Board {
  /** The item's id. */
  id: string;
  item: Furniture | null;
  floorId: string;
  x: number;
  z: number;
  /** The board that feeds it; null: the grid. */
  parent: string | null;
  /** The sensor on its feed as the plan names it (the main one's is the grid's). */
  sensor: string | null;
  /** That sensor counts what leaves the board as positive. */
  invert: boolean;
}

export interface CircuitOf {
  /** What a device's `circuit` says: the circuit's id, or (before circuits had one) its power sensor. */
  id: string;
  name: string | null;
  sensor: string | null;
  board: string;
  rooms: readonly string[];
  /** It stands in the list of circuits; the others are only named by their devices. */
  listed: boolean;
}

const ref = (v: string | null | undefined) => (v && v !== "none" ? v : null);

/** Every consumer unit or meter of the plan, in the flow or not. */
export function boardItems(b: Building): { floor: Floor; item: Furniture }[] {
  return b.floors.flatMap((floor) => floor.furniture.filter((f) => energyRole(f.type) === "meter").map((item) => ({ floor, item })));
}

/** A real consumer unit: a meter, a clamp or an isolator beside it only measures or switches. */
export const isUnit = (item: Pick<Furniture, "type">): boolean => packInfo(item.type)?.family === "consumer_unit";

/** The boards that are part of the power flow, the main one first (it is the first that no other board feeds). */
export function boardsOf(b: Building): Board[] {
  const items = boardItems(b).filter(({ item }) => item.fed_by !== NOT_FED);
  if (!items.length) {
    const spot = boardItems(b).length ? null : b.energy.meter;
    return spot ? [{ id: SPOT, item: null, floorId: spot.floor_id, x: spot.x, z: spot.z, parent: null, sensor: null, invert: false }] : [];
  }
  const ids = new Set(items.map(({ item }) => item.id));
  const main = (items.find(({ item }) => !item.fed_by || item.fed_by === FED_BY_GRID) ?? items[0]!).item.id;
  // a second unit nobody has said anything about stays out: it may be an isolator, or the same one on another floor
  const named = new Set<string>();
  for (const c of b.energy.circuits ?? []) if (c.board) named.add(c.board);
  for (const f of b.floors) for (const x of [...f.furniture, ...f.placements]) if (x.board) named.add(x.board);
  const used = items.filter(({ item }) => item.id === main || item.fed_by || named.has(item.id));
  const parent = new Map<string, string | null>(used.map(({ item }) => [item.id, item.id === main || item.fed_by === FED_BY_GRID ? null : item.fed_by && ids.has(item.fed_by) && item.fed_by !== item.id ? item.fed_by : main]));
  for (const id of [...parent.keys()]) {
    // a board fed by one that stays out hangs on the main one; so does one that would feed itself round a corner
    if (parent.get(id) && !parent.has(parent.get(id)!)) parent.set(id, main);
    const seen = new Set([id]);
    for (let up = parent.get(id); up; up = parent.get(up)) {
      if (seen.has(up)) {
        parent.set(id, id === main ? null : main);
        break;
      }
      seen.add(up);
    }
  }
  return used
    .map(({ floor, item }): Board => ({ id: item.id, item, floorId: floor.id, x: item.x, z: item.z, parent: parent.get(item.id) ?? null, sensor: ref(item.power), invert: !!item.feed_invert }))
    .sort((x, y) => Number(y.id === main) - Number(x.id === main));
}

/**
 * Consumer units nobody has said anything about yet: neither what feeds them nor that they are no part of the flow. A
 * meter or a clamp beside a board only measures: nothing is asked about it.
 */
export function openBoards(b: Building): Furniture[] {
  const used = new Set(boardsOf(b).map((x) => x.id));
  return boardItems(b).flatMap(({ item }) => (used.has(item.id) || item.fed_by || !isUnit(item) ? [] : [item]));
}

/** Whether `feeder` could feed board `id` without the power going round in a circle. */
export function mayFeed(b: Building, id: string, feeder: string): boolean {
  if (feeder === FED_BY_GRID || feeder === NOT_FED) return true;
  const up = new Map(boardsOf(b).map((x) => [x.id, x.parent]));
  for (let at: string | null | undefined = feeder, n = 0; at && n <= up.size; at = up.get(at), n++) if (at === id) return false;
  return true;
}

/** All circuits: the listed ones, then those that only their devices name (by their power sensor, on the main board). */
export function circuitsOf(b: Building, boards: readonly Board[] = boardsOf(b)): CircuitOf[] {
  const main = boards[0]?.id;
  if (!main) return [];
  const there = new Set(boards.map((x) => x.id));
  const out: CircuitOf[] = (b.energy.circuits ?? []).map((c: Circuit) => ({ id: c.id, name: c.name || null, sensor: ref(c.power), board: c.board && there.has(c.board) ? c.board : main, rooms: c.rooms ?? [], listed: true }));
  const known = new Set(out.flatMap((c) => [c.id, c.sensor]));
  for (const f of b.floors)
    for (const x of [...f.placements, ...f.furniture]) {
      const id = ref(x.circuit);
      if (!id || known.has(id)) continue;
      known.add(id);
      out.push({ id, name: null, sensor: id, board: main, rooms: [], listed: false });
    }
  return out;
}

export interface Hanging {
  board: string;
  circuit: CircuitOf | null;
}

/** Where things hang: a device by its circuit, else by its board, else by the circuit of its room, else on the main board. */
export function hangs(boards: readonly Board[], circuits: readonly CircuitOf[]): (x: { circuit?: string | null; board?: string | null; roomId?: string | null }) => Hanging {
  const by = new Map<string, CircuitOf>();
  for (const c of circuits) for (const k of [c.sensor, c.id]) if (k) by.set(k, c);
  const rooms = new Map(circuits.flatMap((c) => c.rooms.map((r) => [r, c] as const)));
  const there = new Set(boards.map((x) => x.id));
  const main = boards[0]?.id ?? "";
  return ({ circuit, board, roomId }) => {
    const c = (circuit === "none" ? null : circuit ? by.get(circuit) : board && there.has(board) ? null : roomId ? rooms.get(roomId) : null) ?? null;
    return { board: c?.board ?? (board && there.has(board) ? board : main), circuit: c };
  };
}

/** Whether the plan has more than one consumer unit, or circuits of its own: then a device says which of them it hangs on. */
export const asksWhere = (b: Building): boolean => !!b.energy.circuits?.length || boardsOf(b).length > 1;
