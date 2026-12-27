// The consumer units with their circuits and devices as the editor lists them (#871): what hangs where, the watts beside
// it, the changes one can make, and what Home Assistant already knows about it. Pure code; boards.ts has the model.

import { boardItems, boardsOf, circuitsOf, FED_BY_GRID, isUnit, NOT_FED, openBoards, type Board, type CircuitOf } from "./boards.ts";
import { deviceSensors, powerOfDevice, powerSensorFor } from "./energy.ts";
import { homeInput, powerOf, type PowerLinks } from "./home-power.ts";
import { uid, type Building, type Furniture, type Placement } from "./model.ts";
import { energyRole } from "./packs.ts";
import { boardSums, circuitNet, powerBalance, type BoardPart } from "./power-balance.ts";
import type { HomeAssistant } from "./types.ts";

export interface Leaf {
  /** "f:<item>" or "p:<entity>". */
  key: string;
  thing: Furniture | Placement;
  floorId: string;
  x: number;
  z: number;
  /** Its power sensor, null: none that is known. */
  sensor: string | null;
  /** What it takes now; under 0: it gives. An inverter: with all that stands behind it. */
  watts: number | null;
  /** The owner chose where it hangs; else its room or the main unit says so. */
  chosen: boolean;
  /** Behind an inverter: what its sun gives, and its batteries. */
  sun?: number;
  behind?: Leaf[];
}

export interface Branch {
  circuit: CircuitOf;
  /** What it takes from its board; under 0: it gives. */
  watts: number | null;
  leaves: Leaf[];
}

export interface BoardNode {
  board: Board;
  /** What runs through it now, null: nothing is known. */
  watts: number | null;
  /** Where that comes from. */
  from: BoardPart[];
  /** What leaves over its feed, towards the unit that feeds it (or the grid). */
  back: number;
  /** What no circuit and no device explains. */
  unknown: number;
  circuits: Branch[];
  /** Devices without a circuit. */
  loose: Leaf[];
  boards: BoardNode[];
}

const set = (v: string | null | undefined) => (v && v !== "none" ? v : null);
/** What is known of a list, null: nothing. */
export const sum = (list: readonly (number | null)[]): number | null => {
  const known = list.filter((w): w is number => w !== null);
  return known.length ? known.reduce((n, w) => n + w, 0) : null;
};

/** Everything with a power sensor, and what gives or takes much (inverter, battery, charger) without one too. */
export function leavesOf(hass: HomeAssistant, b: Building, links: PowerLinks, circuits: readonly CircuitOf[]): Leaf[] {
  const own = deviceSensors(b, (f) => powerOf(f, links));
  const not = new Set<string | null>([b.energy.grid, b.energy.consumption, own.grid, own.gridExport, ...own.feeds, ...circuits.map((c) => c.sensor)]);
  const seen = new Set<string>();
  const out: Leaf[] = [];
  for (const floor of b.floors) {
    for (const f of floor.furniture) {
      const role = energyRole(f.type);
      if (role === "meter" || role === "solar") continue;
      const sensor = powerOf(f, links);
      const store = role === "inverter" || role === "home_battery";
      if (sensor && !store ? not.has(sensor) || seen.has(sensor) : !store && role !== "wallbox") continue;
      if (sensor) seen.add(sensor);
      out.push({ key: `f:${f.id}`, thing: f, floorId: floor.id, x: f.x, z: f.z, sensor, watts: null, chosen: !!(f.board || set(f.circuit)) });
    }
    for (const p of floor.placements) {
      const sensor = powerSensorFor(hass, p.entity_id);
      if (!sensor || not.has(sensor) || seen.has(sensor) || own.solar.includes(sensor) || own.battery.includes(sensor) || own.charge.includes(sensor)) continue;
      seen.add(sensor);
      out.push({ key: `p:${p.entity_id}`, thing: p, floorId: floor.id, x: p.x, z: p.z, sensor, watts: null, chosen: !!(p.board || set(p.circuit)) });
    }
  }
  return out;
}

/** The tree from the main unit down, with the sums of the picture (power-balance.ts). */
export function boardTree(hass: HomeAssistant, b: Building, links: PowerLinks): BoardNode[] {
  const input = homeInput(hass, b, links);
  const plan = powerBalance(input);
  if (!plan) return [];
  const { sums, boards: lists } = boardSums(plan, b, input.summary);
  const by = new Map<string, BoardNode>(plan.boards.map((board) => [board.id, { board, watts: null, from: [], back: 0, unknown: 0, circuits: plan.circuits.filter((c) => c.board === board.id).map((circuit) => ({ circuit, watts: null, leaves: [] })), loose: [], boards: [] }]));
  const leaves = leavesOf(hass, b, links, plan.circuits);
  const inverters = new Map<string, Leaf>();
  const later: [Leaf, string][] = [];
  for (const leaf of leaves) {
    const id = leaf.key.slice(2);
    const i = input.consumers.findIndex((c) => (leaf.sensor ? c.powerEntity === leaf.sensor : false));
    if (i >= 0) leaf.watts = input.consumers[i]!.power;
    const node = plan.nodes.find((n) => n.id === id);
    if (node) (leaf.sun = sums.as(node.sun)), (leaf.watts = sums.as(-node.sun - node.battery)), (leaf.behind = []), inverters.set(id, leaf);
    if (plan.store.has(id)) leaf.watts = sums.as(-plan.store.get(id)!);
    const inv = plan.onInverter.get(id);
    if (inv) {
      later.push([leaf, inv.id]);
      continue;
    }
    const at = plan.things.find((x) => x.kind !== "rest" && x.kind !== "device" && x.id === id) ?? (i >= 0 ? plan.at[i]! : plan.place(leaf.thing, leaf.floorId));
    const on = by.get(at.board)!;
    (on.circuits.find((c) => c.circuit === at.circuit)?.leaves ?? on.loose).push(leaf);
  }
  for (const [leaf, inv] of later) inverters.get(inv)!.behind!.push(leaf);
  const most = (p: Leaf, q: Leaf) => Math.abs(q.watts ?? -1) - Math.abs(p.watts ?? -1);
  for (const n of by.values()) {
    // the figure of the board's own list, so that the two are one
    const said = lists.get(n.board.id)!;
    const listed = (id: string) => said.to.find((p) => p.kind === "circuit" && p.id === id)?.watts ?? -(said.from.find((p) => p.kind === "circuit" && p.id === id)?.watts ?? NaN);
    for (const c of n.circuits) {
      c.leaves.sort(most);
      if (plan.things.some((x) => x.circuit === c.circuit)) c.watts = listed(c.circuit.id) || Math.round(circuitNet(plan, c.circuit.id));
    }
    n.loose.sort(most);
    n.boards = plan.boards.filter((x) => x.parent === n.board.id).map((x) => by.get(x.id)!);
    const all = said;
    const up = (l: readonly BoardPart[]) => l.find((p) => p.kind === "grid" || (p.kind === "board" && p.id === n.board.parent))?.watts ?? 0;
    // nothing on it is measured: no figure is better than 0 W
    n.watts = all.watts || n.board.sensor || plan.things.some((x) => x.board === n.board.id) ? all.watts : null;
    n.from = all.from;
    n.back = up(all.to);
    n.unknown = all.to.find((p) => p.kind === "rest")?.watts ?? 0;
  }
  return plan.boards.filter((x) => !x.parent).map((x) => by.get(x.id)!);
}

/** Consumer units that take no part: said so, or a further one nobody has said anything about. */
export function idleBoards(b: Building): Furniture[] {
  const used = new Set(boardsOf(b).map((x) => x.id));
  return boardItems(b).filter(({ item }) => !used.has(item.id)).map(({ item }) => item);
}

/* ----- changes, on a draft of the plan ----- */

const things = (d: Building): (Furniture | Placement)[] => d.floors.flatMap((f) => [...f.furniture, ...f.placements]);
const list = (d: Building) => (d.energy.circuits ??= []);

export function addCircuit(d: Building, board: string, name: string, power: string | null = null): string {
  const id = uid("circuit");
  list(d).push({ id, name, board, ...(power ? { power } : {}) });
  return id;
}

/** Changes a circuit; one that only its devices named until now joins the list, with the same sensor. */
export function setCircuit(d: Building, c: CircuitOf, patch: Partial<{ name: string; power: string | null; board: string; rooms: string[] }>): string {
  let own = list(d).find((x) => x.id === c.id);
  if (!own) {
    own = { id: uid("circuit"), ...(c.name ? { name: c.name } : {}), power: c.sensor, board: c.board };
    list(d).push(own);
    for (const t of things(d)) if (t.circuit === c.id) t.circuit = own.id;
  }
  // a room hangs on one circuit
  if (patch.rooms) for (const o of list(d)) if (o !== own && o.rooms) o.rooms = o.rooms.filter((r) => !patch.rooms!.includes(r));
  Object.assign(own, patch);
  // devices that named it by its sensor go on with its id
  if (c.sensor) for (const t of things(d)) if (t.circuit === c.sensor) t.circuit = own.id;
  return own.id;
}

/** Takes a circuit away; its devices stay on the board. */
export function removeCircuit(d: Building, c: CircuitOf): void {
  d.energy.circuits = list(d).filter((x) => x.id !== c.id);
  for (const t of things(d)) if (t.circuit && (t.circuit === c.id || t.circuit === c.sensor)) hang(t, `b:${c.board}`);
}

/** Where a device hangs: "" (its room or the main unit says so), "b:<board>" or "c:<circuit>". */
export function hang(t: Furniture | Placement, to: string): void {
  delete t.circuit;
  delete t.board;
  if (to.startsWith("b:")) t.board = to.slice(2);
  else if (to.startsWith("c:")) t.circuit = to.slice(2);
}

/** What `hang` would be told for a device as it is. */
export const hangsAt = (t: Furniture | Placement, circuits: readonly CircuitOf[]): string => {
  const c = set(t.circuit) ? circuits.find((x) => x.id === t.circuit || x.sensor === t.circuit) : null;
  return c ? `c:${c.id}` : t.board ? `b:${t.board}` : "";
};

/** What feeds a unit: another one, the grid, or that it is no part of the flow. */
export function feedBy(d: Building, id: string, by: string): void {
  const item = d.floors.flatMap((f) => f.furniture).find((f) => f.id === id);
  if (item) item.fed_by = by;
}

/**
 * Takes a unit out of the plan: what hung on it hangs on the one that fed it, else on the next real one. Gives back the
 * new main board, null where none is left, and undefined where the main one stayed. A meter or a clamp that nobody made a
 * board does not become one.
 */
export function removeBoard(d: Building, id: string, links: PowerLinks = new Map()): string | null | undefined {
  const boards = boardsOf(d);
  const me = boards.find((x) => x.id === id);
  const main = boards[0]?.id === id;
  const heir = me?.parent ?? boards.find((x) => x.id !== id && (x.item?.fed_by || (x.item && isUnit(x.item))))?.id ?? openBoards(d).find((x) => x.id !== id)?.id ?? (main ? null : (boards[0]?.id ?? null));
  if (main) for (const { item } of boardItems(d)) if (item.id !== id && item.id !== heir && !item.fed_by && !isUnit(item)) item.fed_by = NOT_FED;
  // the sensor at the street goes to the board that is the main one from now on
  const [was, next] = [id, heir].map((x) => d.floors.flatMap((f) => f.furniture).find((f) => f.id === x));
  const grid = main && was ? powerOf(was, links) : null;
  if (main && next && (grid || set(was?.export))) {
    next.power = grid;
    if (was!.export) next.export = was!.export;
    else delete next.export;
    delete next.feed_invert;
  }
  for (const f of d.floors) {
    f.furniture = f.furniture.filter((x) => x.id !== id);
    for (const x of f.furniture) if (x.fed_by === id) x.fed_by = x.id === heir ? FED_BY_GRID : (heir ?? FED_BY_GRID);
  }
  if (heir && main) feedBy(d, heir, FED_BY_GRID);
  for (const x of [...things(d), ...list(d)]) if (x.board === id) heir ? (x.board = heir) : delete x.board;
  if (!list(d).length) delete d.energy.circuits;
  if (d.settings.roof.cables) d.settings.roof.cables = d.settings.roof.cables.filter((c) => c.id !== `feed:${id}`);
  return main ? heir : undefined;
}

/* ----- what Home Assistant knows ----- */

export interface DashboardPart {
  stat_consumption: string;
  name?: string | null;
  /** The device of the Energy dashboard this one is inside of. */
  included_in_stat?: string | null;
}

export interface BoardTip {
  kind: "inside" | "channels";
  n: number;
  name: string;
  use: (d: Building) => void;
}

/** A device with this many power sensors measures circuits, unless it is something else by its other sensors. */
const CHANNELS = 4;
const NO_CIRCUIT = /(total|phase|_l[123]\b|solar|_pv|grid|import|export|battery|apparent|reactive|voltage|balance)/i;

/** Devices the Energy dashboard counts inside another one, and circuit monitors no channel of which is used yet. */
export function boardTips(hass: HomeAssistant, b: Building, links: PowerLinks, parts: readonly DashboardPart[]): BoardTip[] {
  const boards = boardsOf(b);
  if (!boards.length) return [];
  const circuits = circuitsOf(b, boards);
  const power = (stat: string) => powerOfDevice(hass, stat);
  const leaves = leavesOf(hass, b, links, circuits);
  const tips: BoardTip[] = [];
  const moves: { key: string; sensor: string; name: string | null }[] = [];
  for (const p of parts) {
    const over = p.included_in_stat && parts.find((x) => x.stat_consumption === p.included_in_stat);
    if (!over) continue;
    const mine = power(p.stat_consumption);
    const sensor = power(over.stat_consumption);
    const leaf = mine && sensor && mine !== sensor ? leaves.find((l) => l.sensor === mine && !l.chosen) : null;
    if (leaf) moves.push({ key: leaf.key, sensor: sensor!, name: over.name ?? null });
  }
  if (moves.length)
    tips.push({
      kind: "inside",
      n: moves.length,
      name: "",
      use: (d) => {
        for (const m of moves) {
          const had = circuitsOf(d).find((c) => c.sensor === m.sensor);
          const id = had?.id ?? addCircuit(d, boards[0]!.id, m.name ?? String(hass.states[m.sensor]?.attributes.friendly_name ?? ""), m.sensor);
          for (const t of things(d)) if (("id" in t ? `f:${t.id}` : `p:${t.entity_id}`) === m.key) hang(t, `c:${id}`);
        }
      },
    });
  const used = new Set<string | null>([...circuits.map((c) => c.sensor), ...leaves.map((l) => l.sensor), ...things(b).flatMap((t) => ("id" in t ? [set(t.power), set(t.charge), set(t.export)] : [t.entity_id])), b.energy.grid, b.energy.solar, b.energy.battery]);
  const channels = new Map<string, string[]>();
  const other = new Set<string>();
  for (const [id, e] of Object.entries(hass.entities ?? {})) {
    const cls = hass.states[id]?.attributes.device_class;
    if (!e.device_id || !id.startsWith("sensor.")) continue;
    if (cls === "battery" || (cls === "power" && used.has(id))) other.add(e.device_id);
    else if (cls === "power" && !NO_CIRCUIT.test(id)) channels.set(e.device_id, [...(channels.get(e.device_id) ?? []), id]);
  }
  for (const [device, ids] of channels) {
    if (ids.length < CHANNELS || other.has(device)) continue;
    const dev = hass.devices?.[device];
    const name = dev?.name_by_user || dev?.name || "";
    const label = (id: string) => {
      const all = String(hass.states[id]?.attributes.friendly_name ?? id);
      return (name && all.startsWith(name) ? all.slice(name.length) : all).replace(/\bpower\b/i, "").trim() || all;
    };
    tips.push({ kind: "channels", n: ids.length, name, use: (d) => ids.forEach((id) => addCircuit(d, boards[0]!.id, label(id), id)) });
  }
  return tips;
}
