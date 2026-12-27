// Who hangs where and how many watts that makes at every board (#871): the one sum behind the cables in the house, the
// sheets and the editor's tree. A device, an inverter, a battery or a panel hangs on a circuit (named, or by its room) or
// straight on a board; what a circuit carries is what all of them take less what they give. Pure code, in watts.

import { boardsOf, circuitsOf, hangs, SPOT, type Board, type CircuitOf, type Hanging } from "./boards.ts";
import { unreadOf, type Consumer, type EnergySummary, type Source, type Unread } from "./energy.ts";
import { batteryNow, homeSums, LEAST_WATTS, through, type Sums } from "./fit-power.ts";
import { houseUse, isCar } from "./house-use.ts";
import { pointInPolygon, type Building } from "./model.ts";
import { energyRole, type EnergyRole } from "./packs.ts";
import { BATTERY_LEAST, BATTERY_LOSS, circuitOwn, powerTree, unexplained, type Hung, type InverterNode, type PowerTree } from "./power-tree.ts";
import { fieldCenter, fieldFace, roofFaces, wallFaces } from "./solar.ts";

export interface BalanceInput {
  building: Building;
  consumers: readonly Consumer[];
  summary: EnergySummary;
  /** Position of a placed battery sensor (a plan without a battery item), if any. */
  battery?: { floorId: string; x: number; z: number } | null;
  /** The power of every solar field (W); none: the plan's sun is one figure. */
  fieldPower?: ReadonlyMap<string, number> | null;
  /** The energy devices' own sensors by item id (W; a battery positive = it gives). */
  devicePower?: ReadonlyMap<string, number> | null;
  /** A sensor's reading with its sign: the feeds of further boards and the circuits. */
  read?: (sensor: string, invert: boolean) => number | null;
  /** The sensor of a circuit that charges the car. */
  carSensor?: (sensor: string) => boolean;
  /** A plan without any board counts as well: all hangs on one that stands nowhere. */
  anywhere?: boolean;
}

export interface DevicePos {
  id: string;
  type: string;
  floorId: string;
  x: number;
  z: number;
  h: number;
  variant: string | null;
  mount_y?: number | null;
  rotation?: number;
}

/** Something that takes power (over 0) or gives it, and where it hangs. */
export interface Thing extends Hanging {
  kind: "device" | "inverter" | "battery" | "solar" | "rest";
  id: string;
  watts: number;
  source?: Source;
}

/** The sun's way from a field or a panel to what it feeds. */
export interface Ray {
  id: string;
  field: boolean;
  watts: number;
  /** What it ends at; null: the board. */
  to: DevicePos | null;
  board: string;
}

/** What every figure of the house comes from: the bar, "Power now", the key, the boards' lists and the editor. */
export interface HouseNow {
  /** What the house uses, without the car and the battery's charging, never less than what is measured; null: nothing tells it. */
  house: number | null;
  /** What devices and circuits measure of it. */
  measured: number;
  /** What nothing measures of it. */
  rest: number;
  /** What the car's charging takes. */
  car: number;
}

/** What the readings at one board leave open (W, each 0 or more). */
export interface Open {
  /** More comes in than is known to go out: something uses it that nothing measures. */
  rest: number;
  /** The house's own sensor counts less than what comes in: it stays on the way. */
  lost: number;
  /** More goes out than is known to come in. */
  gap: number;
}

export interface Balance {
  use: HouseNow;
  open: Map<string, Open>;
  /** The sources of the home that tell nothing now. */
  unread: readonly Unread[];
  /** On which board each of them hangs, as far as the plan says. */
  unreadAt: ReadonlyMap<string, readonly Unread[]>;
  boards: Board[];
  circuits: CircuitOf[];
  tree: PowerTree;
  things: Thing[];
  /** Watts of every consumer on its own cable, and where it hangs. */
  loads: number[];
  at: Hanging[];
  inverters: DevicePos[];
  nodes: InverterNode[];
  batteries: DevicePos[];
  /** The inverter a battery stands behind. */
  onInverter: Map<string, DevicePos>;
  /** Every battery's watts, + = it gives; no entry: nothing is known. */
  store: Map<string, number>;
  rays: Ray[];
  /** The sun of an older plan without fields and without an inverter, straight on the main board. */
  oldSun: boolean;
  /** The user whose reading counts the battery too, though nobody said so. */
  fed: string | null;
  /** Where something else would hang. */
  place: (x: { x: number; z: number; circuit?: string | null; board?: string | null }, floorId: string) => Hanging;
}

/** All energy devices of a role in the plan: built-in ones and pack items (#22). */
export function devicesOf(building: Building, role: EnergyRole | "grid_point"): DevicePos[] {
  const out: DevicePos[] = [];
  for (const floor of building.floors) for (const m of floor.furniture) if ((energyRole(m.type) ?? m.type) === role) out.push({ id: m.id, type: m.type, floorId: floor.id, x: m.x, z: m.z, h: m.h, variant: m.variant ?? null, mount_y: m.mount_y ?? null, rotation: m.rotation });
  return out;
}

const near = <T extends { x: number; z: number }>(list: readonly T[], x: number, z: number): T | null => list.reduce((best: T | null, p) => (!best || Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z) ? p : best), null);

/** What the ones without a reading of their own share of the total; `not`: nothing can be said of these. */
function shared(total: number | null, own: readonly (number | null)[], not: readonly boolean[] = []): (number | null)[] {
  const open = own.filter((w, i) => w === null && !not[i]).length;
  if (total === null || !open) return [...own];
  const left = total - own.reduce((n: number, w) => n + (w ?? 0), 0);
  return own.map((w, i) => w ?? (not[i] ? null : left / open));
}

/** The balance of the whole home; null: there is no board to start at. */
export function powerBalance({ building, consumers, summary, battery, fieldPower, devicePower, read = () => null, carSensor = () => false, anywhere }: BalanceInput): Balance | null {
  const boards = boardsOf(building).filter((b) => building.floors.some((f) => f.id === b.floorId));
  if (!boards.length && anywhere) boards.push({ id: SPOT, item: null, floorId: "", x: 0, z: 0, parent: null, sensor: null, invert: false });
  const main = boards[0];
  if (!main) return null;
  const circuits = circuitsOf(building, boards);
  for (const { circuit: id } of consumers) if (id && !circuits.some((c) => c.id === id || c.sensor === id)) circuits.push({ id, name: null, sensor: id, board: main.id, rooms: [], listed: false });
  const hang = hangs(boards, circuits);
  const items = new Map(building.floors.flatMap((f) => f.furniture.map((i) => [i.id, i] as const)));
  // only a home whose circuits name rooms has to look for the room
  const byRoom = circuits.some((c) => c.rooms.length);
  const place: Balance["place"] = (x, floorId) => {
    const floor = byRoom && !x.circuit && !x.board ? building.floors.find((f) => f.id === floorId) : null;
    return hang({ circuit: x.circuit, board: x.board, roomId: floor?.rooms.find((r) => pointInPolygon([x.x, x.z], r.points))?.id ?? null });
  };
  const placed = (d: DevicePos): Hanging => place({ x: d.x, z: d.z, circuit: items.get(d.id)?.circuit, board: items.get(d.id)?.board }, d.floorId);
  const says = (d: DevicePos) => !!(items.get(d.id)?.board || items.get(d.id)?.circuit);
  const own = (id: string) => devicePower?.get(id) ?? null;

  // ---- the batteries: behind the nearest inverter of their floor (a hybrid inverter), unless they say where they hang
  const inverters = devicesOf(building, "inverter");
  const batteries = devicesOf(building, "home_battery");
  // older plans: the battery sensor placed on its own stands for a battery
  if (!batteries.length && battery) batteries.push({ id: "battery", type: "home_battery", floorId: battery.floorId, x: battery.x, z: battery.z, h: 1.1, variant: null });
  const nearest = (p: { floorId: string; x: number; z: number }) => near(inverters.filter((i) => i.floorId === p.floorId), p.x, p.z);
  const onInverter = new Map<string, DevicePos>();
  for (const bat of batteries) {
    const inv = says(bat) ? null : nearest(bat);
    if (inv) onInverter.set(bat.id, inv);
  }
  // a further setup (#285) tied to a placed inverter brings its own readings for that inverter and its batteries
  const systemOf = (invId: string | undefined) => summary.systems?.find((x) => x.inverter === invId);
  const mute = (source: Source, id: string) => !!summary.unread?.some((u) => u.source === source && u.some?.ids.includes(id));
  const stored = shared(batteryNow(summary, !!building.energy.consumption), batteries.map((bat) => {
    const inv = onInverter.get(bat.id);
    const sys = systemOf(inv?.id);
    return own(bat.id) ?? (sys && sys.battery !== null ? sys.battery / batteries.filter((x) => onInverter.get(x.id) === inv).length : null);
  }), batteries.map((bat) => mute("battery", bat.id)));
  const store = new Map(batteries.flatMap((x, i) => (stored[i] === null ? [] : [[x.id, stored[i]!] as const])));

  // ---- the sun: each field to its string's inverter, else the nearest one, else the main board
  const rays: Ray[] = [];
  const fields = fieldPower ? (building.settings.roof.solar ?? []) : [];
  const strings = building.settings.roof.strings ?? [];
  const faces = fields.length && inverters.length > 1 ? [...roofFaces(building), ...wallFaces(building)] : [];
  for (const f of fields) {
    const named = f.string ? strings.find((x) => x.id === f.string)?.inverter : null;
    // a string may also end at a battery with its own solar input (a power station such as an EcoFlow, D410)
    const station = named ? (batteries.find((x) => x.id === named) ?? null) : null;
    let inv = named && !station ? (inverters.find((x) => x.id === named) ?? null) : null;
    if (!station && !inv && inverters.length) {
      const face = faces.length ? fieldFace(building, f, faces) : null;
      const c = face ? fieldCenter(face, f) : [f.u, f.v];
      inv = near(inverters, c[0]!, c[1]!);
    }
    rays.push({ id: f.id, field: true, watts: fieldPower!.get(f.id) ?? 0, to: station ?? inv, board: station ? placed(station).board : main.id });
  }
  // panels placed as items (a garden array, a panel on the shed, #22): each to the nearest inverter of its floor, else to
  // a battery there (a power station with its own solar input), else to where it hangs
  const panels = devicesOf(building, "solar");
  // one that hangs elsewhere has no part in what an inverter reads
  const elsewhere = inverters.reduce((n, x) => n + (own(x.id) ?? 0), 0);
  for (const panel of panels) {
    const inv = says(panel) ? null : nearest(panel);
    const station = inv || says(panel) ? null : near(batteries.filter((x) => x.floorId === panel.floorId), panel.x, panel.z);
    rays.push({ id: panel.id, field: false, watts: Math.max(0, own(panel.id) ?? (fields.length ? 0 : Math.max(0, (summary.solar ?? 0) - (inv ? 0 : elsewhere)) / panels.length)), to: inv ?? station, board: placed(station ?? panel).board });
  }
  const isInverter = (x: DevicePos | null | undefined) => !!x && inverters.includes(x);
  const sun = new Map<string, number>();
  const things: Thing[] = [];
  for (const r of rays) {
    const inv = isInverter(r.to) ? r.to! : onInverter.get(r.to?.id ?? "");
    if (inv) sun.set(inv.id, (sun.get(inv.id) ?? 0) + r.watts);
    else if (r.watts) {
      const at = r.to ? placed(r.to) : r.field ? { board: main.id, circuit: null } : placed(panels.find((p) => p.id === r.id)!);
      things.push({ kind: "solar", id: r.id, watts: -r.watts, source: "solar", ...at });
    }
  }
  const oldSun = !fields.length && summary.solar !== null && !inverters.length && !panels.length;
  if (oldSun && summary.solar) things.push({ kind: "solar", id: "sun", watts: -summary.solar, source: "solar", board: main.id, circuit: null });

  // ---- the inverters: their sun and their batteries behind them, a board before them
  const suns = shared(sun.size || summary.solar === null ? null : summary.solar - things.reduce((n, x) => n - x.watts, 0), inverters.map((inv) => sun.get(inv.id) ?? own(inv.id) ?? systemOf(inv.id)?.solar ?? null), inverters.map((inv) => mute("solar", inv.id)));
  const nodes: InverterNode[] = inverters.map((inv, i) => ({
    id: inv.id,
    board: placed(inv).board,
    sun: Math.max(0, suns[i] ?? 0),
    battery: batteries.reduce((n, bat) => n + (onInverter.get(bat.id) === inv ? (store.get(bat.id) ?? 0) : 0), 0),
  }));
  nodes.forEach((n, i) => things.push({ kind: "inverter", id: n.id, watts: -(n.sun + n.battery), source: n.sun >= n.battery ? "solar" : "battery", ...placed(inverters[i]!) }));
  for (const bat of batteries) if (!onInverter.has(bat.id) && store.has(bat.id)) things.push({ kind: "battery", id: bat.id, watts: -store.get(bat.id)!, source: "battery", ...placed(bat) });

  // ---- the users. A circuit's own sensor counts all that hangs on it: only what is left is its own (#43)
  const measured = new Map(circuits.flatMap((c) => (c.sensor ? [[c.sensor, c] as const] : [])));
  const at = consumers.map((c): Hanging => {
    const self = measured.get(c.powerEntity);
    return self && !c.circuit ? { board: self.board, circuit: self } : place(c, c.floorId);
  });
  const loads = consumers.map((c) => c.power);
  for (const c of circuits) {
    if (!c.sensor) continue;
    const self = consumers.findIndex((x) => x.powerEntity === c.sensor);
    const said = read(c.sensor, false) ?? (self < 0 ? null : consumers[self]!.power);
    if (said === null) continue;
    const users = consumers.reduce((n, x, i) => n + (at[i]!.circuit === c && i !== self ? x.power : 0), 0);
    const giving = things.reduce((n, x) => n + (x.circuit === c && x.kind !== "rest" ? x.watts : 0), 0);
    // (a car on it is part of what it can take)
    const most = houseUse(building, summary, consumers);
    let { rest, lost } = circuitOwn(said, users, giving, most === null ? null : most + consumers.reduce((n, x, i) => n + (at[i]!.circuit === c && isCar(x) ? x.power : 0), 0));
    // the house as the rest of sun, battery and grid has that loss in it: then it is the circuit's own
    if (!building.energy.consumption && lost > 0) [rest, lost] = [rest + lost, 0];
    if (self >= 0) loads[self] = rest;
    else if (rest) things.push({ kind: "rest", id: c.id, watts: rest, board: c.board, circuit: c });
    if (lost) things.push({ kind: "rest", id: c.id, watts: lost, source: "battery", board: c.board, circuit: c });
  }
  const house = summary.grid !== null || building.energy.consumption ? houseUse(building, summary, consumers) : null;
  const free = consumers.map((c, i) => (isCar(c) ? -1 : i)).filter((i) => i >= 0);
  const sum = () => free.reduce((n, i) => n + loads[i]!, 0);
  // nobody named the battery's circuit, but the numbers give it away: more than the house, or less than nothing
  const told = [...inverters, ...batteries].some((x) => says(x) || placed(x).circuit);
  let fedBy: string | null = null;
  const cells = told || house === null ? 0 : -(batteryNow(summary, !!building.energy.consumption) ?? 0);
  if (Math.abs(cells) > BATTERY_LEAST) {
    const cable = cells * (1 + BATTERY_LOSS);
    const over = cells > 0 && (free.some((i) => loads[i]! > house!) || sum() > house! * 1.1);
    const raw = (i: number) => read(consumers[i]!.powerEntity, false) ?? consumers[i]!.power;
    const fed = over ? free.filter((i) => loads[i]! >= cable * 0.9).sort((x, y) => loads[x]! - loads[y]!)[0] : cells < 0 ? free.find((i) => raw(i) < -BATTERY_LEAST) : undefined;
    if (fed !== undefined) {
      fedBy = consumers[fed]!.id;
      const users = consumers[fed]!.power - loads[fed]!;
      loads[fed] = circuitOwn(raw(fed), users, cells, house).rest;
    }
  }
  consumers.forEach((c, i) => things.push({ kind: "device", id: c.id, watts: loads[i]!, ...at[i]! }));

  const hung = things.flatMap((x): Hung[] => (x.kind === "inverter" ? [] : [{ board: x.board, watts: x.watts, source: x.source }]));
  const tree = powerTree(boards, hung, nodes, (b) => (b.sensor ? read(b.sensor, b.invert) : null), summary.grid);

  // ---- the house: what is measured of it, and what the boards leave open
  const cars = things.filter((x) => (x.kind === "rest" && !x.source && carSensor(x.circuit?.sensor ?? "")));
  const car = consumers.reduce((n, c, i) => n + (isCar(c) ? loads[i]! : 0), 0) + cars.reduce((n, x) => n + x.watts, 0);
  const seen = sum() + things.reduce((n, x) => n + (x.kind === "rest" && !x.source && !cars.includes(x) ? x.watts : 0), 0);
  const { use, open } = houseNow(tree, boards, summary, building.energy.consumption ? summary.consumption : null, { measured: seen, car, told: consumers.length > 0 });
  // (a battery without a sensor of its own whose watts the house's figures tell is known)
  const unread = unreadOf(summary).filter((u) => u.dead || u.some || u.source !== "battery" || batteryNow(summary, !!building.energy.consumption) === null);
  const unreadAt = new Map<string, Unread[]>();
  const boardOf = new Map([...[...batteries, ...inverters, ...panels].map((x) => [x.id, placed(onInverter.get(x.id) ?? x).board] as const), ...rays.filter((r) => r.field).map((r) => [r.id, r.to ? placed(r.to).board : r.board] as const)]);
  for (const u of unread) {
    // (the ones that tell something hang there too)
    const all = u.source === "grid" ? [] : u.source === "battery" ? batteries : u.some?.ids.some((id) => rays.some((r) => r.field && r.id === id)) ? rays.filter((r) => r.field) : [...inverters, ...panels];
    const not = all.filter((x) => (u.some ? u.some.ids.includes(x.id) : u.source !== "battery" || !store.has(x.id))).map((x) => x.id);
    const on = new Set(not.map((id) => boardOf.get(id)!));
    for (const id of on.size ? on : [main.id]) {
      const here = all.filter((x) => boardOf.get(x.id) === id).length, ids = not.filter((x) => boardOf.get(x) === id);
      const { some, ...none } = u;
      unreadAt.set(id, [...(unreadAt.get(id) ?? []), some && ids.length < here ? { ...none, some: { ids, all: here } } : none]);
    }
  }
  return { use, open, unread, unreadAt, boards, circuits, tree, things, loads, at, inverters, nodes, batteries, onInverter, store, rays, oldSun, fed: fedBy, place };
}

/**
 * The house from its boards. `own`: what a sensor of the house says; it stands in for a grid without a reading, and what
 * comes in beyond it stays on the way. The balance of the main board takes up the difference.
 */
function houseNow(tree: PowerTree, boards: readonly Board[], summary: EnergySummary, own: number | null, { measured, car, told }: { measured: number; car: number; told: boolean }): { use: HouseNow; open: Map<string, Open> } {
  const open = new Map(boards.map((b): [string, Open] => {
    const { rest } = tree.boards.get(b.id)!;
    return [b.id, { rest: Math.max(0, rest), lost: 0, gap: Math.max(0, -rest) }];
  }));
  const all = [...tree.boards.values()].reduce((n, b) => n + b.rest, 0);
  if (own === null) {
    const rest = Math.max(0, all);
    const known = told || summary.grid !== null || measured + rest > 0;
    return { use: { house: known ? measured + rest : null, measured, rest, car }, open };
  }
  // a sensor that counts the car too
  const free = car > 0 && summary.grid !== null && Math.abs(all - car - (own - car - measured)) > Math.abs(all - (own - car - measured)) ? own - car : own;
  const house = Math.max(measured, free);
  const main = tree.boards.get(boards[0]!.id)!;
  const others = all - main.rest;
  const rest = Math.max(0, house - measured - others);
  if (summary.grid === null) {
    // what the house uses tells what comes from the street, or goes there
    main.feed += rest - main.rest;
    main.rest = rest;
  }
  main.other = unexplained(rest);
  open.set(main.board.id, { rest, lost: Math.max(0, main.rest - rest), gap: Math.max(0, rest - main.rest) });
  return { use: { house, measured, rest: house - measured, car }, open };
}

/** One line of what comes into a board or goes out of it. */
export interface BoardPart {
  /** "grid": over the feed from the street; "rest": what nothing measures; "lost": what stays on the way; "unread": sources that tell nothing. */
  kind: "grid" | "board" | "circuit" | "device" | "inverter" | "battery" | "solar" | "rest" | "lost" | "unread";
  id: string;
  /** Over 0: the list says which way. 0: a source of which nothing is known. */
  watts: number;
  /** The sources that tell nothing. */
  of?: readonly Unread[];
  /** What it is made of, where one source gives it. */
  source?: Source;
}

export interface BoardSum {
  /** What runs through it. */
  watts: number;
  from: BoardPart[];
  to: BoardPart[];
}

/** A circuit's watts as its board sees them: what hangs on it takes, less what gives there. */
export const circuitNet = (plan: Balance, id: string): number => plan.things.reduce((n, x) => n + (x.circuit?.id === id ? x.watts : 0), 0);

/** What comes into every board and what goes out, the most first and what nothing measures last, in figures that add up. */
export function boardSums(plan: Balance, building: Building, summary: EnergySummary): { sums: Sums; boards: Map<string, BoardSum> } {
  const battery = batteryNow(summary, !!building.energy.consumption);
  const sums = homeSums(summary, battery);
  // the batteries make up the battery's figure first, and the board they hang on takes theirs
  if (battery !== null && plan.store.size > 1) sums.fit(battery, [...plan.store.values()].filter((w) => w));
  type Part = BoardPart & { own?: boolean; rest?: boolean };
  const out = new Map<string, BoardSum>();
  const up = (b: Board): number => (b.parent ? 1 + up(plan.boards.find((x) => x.id === b.parent)!) : 0);
  // from the far end in: a feed follows what its board says of it
  for (const b of [...plan.boards].sort((x, y) => up(y) - up(x))) {
    const { feed } = plan.tree.boards.get(b.id)!;
    const { rest, lost, gap } = plan.open.get(b.id)!;
    const silent = plan.unreadAt.get(b.id) ?? [];
    // a street without a reading: what comes from there is worked out
    const street = !b.parent && b === plan.boards[0] && summary.grid === null;
    const parts: Part[] = street ? [{ kind: "unread", id: "", watts: -feed, of: plan.unread }] : [{ kind: b.parent ? "board" : "grid", id: b.parent ?? "", watts: -feed }];
    for (const c of plan.boards) if (c.parent === b.id) parts.push({ kind: "board", id: c.id, watts: plan.tree.boards.get(c.id)!.feed });
    for (const c of plan.circuits) {
      if (c.board !== b.id) continue;
      const watts = circuitNet(plan, c.id);
      const gives = plan.things.filter((x) => x.circuit?.id === c.id && x.kind !== "rest" && x.source && x.watts < 0).sort((x, y) => x.watts - y.watts)[0];
      parts.push({ kind: "circuit", id: c.id, watts, own: !gives, ...(watts < 0 && gives ? { source: gives.source } : {}) });
    }
    for (const x of plan.things) {
      if (x.board !== b.id || x.circuit) continue;
      const inv = x.kind === "inverter" ? plan.nodes.find((n) => n.id === x.id)! : null;
      // an inverter gives what the sun brings and what the battery adds
      if (inv && inv.sun >= LEAST_WATTS && inv.battery >= LEAST_WATTS) parts.push({ kind: "solar", id: x.id, watts: -inv.sun, source: "solar" }, { kind: "battery", id: x.id, watts: -inv.battery, source: "battery" });
      else if (inv) parts.push({ kind: x.watts < 0 && inv.sun >= LEAST_WATTS ? "solar" : "battery", id: x.id, watts: x.watts, source: x.watts < 0 && inv.sun >= LEAST_WATTS ? "solar" : "battery" });
      else parts.push({ kind: x.kind, id: x.id, watts: x.watts, own: x.kind === "device", ...(x.source ? { source: x.source } : {}) });
    }
    if (unexplained(rest)) parts.push({ kind: "rest", id: "", watts: rest, rest: true });
    if (unexplained(lost)) parts.push({ kind: "lost", id: "", watts: lost, rest: true });
    const why = b.parent ? silent : plan.unread;
    if (unexplained(gap)) parts.push(why.length ? { kind: "unread", id: "", watts: -gap, of: why, rest: true } : { kind: "rest", id: "", watts: -gap, rest: true });
    const all = through(parts, LEAST_WATTS, sums);
    // a source that tells nothing is named, though nothing can be said of its watts
    const missing = silent.filter((u) => ![...all.from, ...all.to].some((p) => p.of?.some((x) => x.source === u.source)));
    if (missing.length) all.from.push({ kind: "unread", id: "", watts: 0, of: missing, rest: true });
    const told = (l: readonly Part[]) => [...l].sort((p, q) => Number(!!p.rest) - Number(!!q.rest) || q.watts - p.watts).map(({ own: _own, rest: _rest, ...x }): BoardPart => x);
    out.set(b.id, { watts: all.watts, from: told(all.from), to: told(all.to) });
  }
  return { sums, boards: out };
}
