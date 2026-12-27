// Every source with a reading, with none, silent, at zero and the other way round, wherever the battery hangs and however
// many boards there are (#871): what goes out of a board comes into it, a source that tells nothing is named, no device is
// changed to make a sum fit, and the bar, "Power now", the picture and the editor say one figure for the house.

import assert from "node:assert/strict";
import { test } from "node:test";
import { unreadName } from "./board-names.ts";
import { boardTree, type BoardNode } from "./board-tree.ts";
import { flowScene } from "./flow-kit.ts";
import type { FlowPoint } from "./flow-view.ts";
import { homeInput } from "./home-power.ts";
import { emptyBuilding, newFloor, type Building, type Furniture } from "./model.ts";
import { boardSums, powerBalance } from "./power-balance.ts";
import { powerUsers } from "./power-users.ts";
import type { HassEntity, HomeAssistant } from "./types.ts";

const LINKS = new Map<string, never>();
const DEVICES = { hob: 900, washer: 450, fridge: 110, oven: 110, tv: 95 };
const HIDDEN = 135;
const CAR = 6400;
const STATES = ["reads", "no sensor", "silent", "zero", "other way"] as const;
type State = (typeof STATES)[number];
const SOURCES = ["grid", "battery", "solar"] as const;
type Source = (typeof SOURCES)[number];

/** A home in which the grid gives what is missing. `state`: what each source's sensor does. */
function home(boards: number, battery: "inverter" | "circuit" | "board", state: Partial<Record<Source, State>>, more: { car?: boolean; house?: boolean } = {}): { b: Building; hass: HomeAssistant; watts: Record<Source, number> } {
  const b = emptyBuilding();
  const g = newFloor("g", "Ground", 0);
  b.floors = [g];
  const ids = ["b0", "b1", "b2"].slice(0, boards);
  const last = ids.at(-1)!;
  let x = 0;
  const add = (id: string, type: string, more: Partial<Furniture> = {}) => g.furniture.push({ id, type, x: (x += 0.6), z: 1, rotation: 0, w: 0.5, d: 0.3, h: 0.6, variant: null, name: id, ...more } as Furniture);
  const at = (s: Source) => state[s] ?? "reads";
  const base = { battery: 1500, solar: 700 };
  const real = (s: "battery" | "solar") => (at(s) === "zero" ? 0 : at(s) === "other way" ? (s === "battery" ? -base.battery : 0) : base[s]);
  const uses = Object.values(DEVICES).reduce((n, w) => n + w, 0) + HIDDEN + (more.car ? CAR : 0);
  // (a street that is at zero or sold to: the sun brings the rest)
  const sun = real("solar") + (at("grid") === "zero" ? uses - real("solar") - real("battery") : at("grid") === "other way" ? uses - real("solar") - real("battery") + 800 : 0);
  const watts = { battery: real("battery"), solar: sun, grid: uses - real("battery") - sun };
  const sensor = (s: Source) => (at(s) === "no sensor" ? null : `sensor.${s}`);
  ids.forEach((id, i) => add(id, "meter", i ? { fed_by: ids[i - 1]! } : { power: sensor("grid") }));
  b.energy.circuits = [{ id: "c0", name: "Kitchen", board: "b0" }, { id: "c1", name: "Garage", board: last }];
  add("inv", "inverter", { board: last, power: sensor("solar") });
  add("bat", "home_battery", { power: sensor("battery"), ...(battery === "circuit" ? { circuit: "c1" } : battery === "board" ? { board: last } : {}) });
  add("panel", "solar", { board: last });
  g.furniture.at(-1)!.power = "none";
  Object.keys(DEVICES).forEach((id, i) => add(id, "washer", { power: `sensor.${id}`, ...(i < 2 ? { circuit: "c0" } : i === 2 ? { circuit: "c1" } : i === 3 ? { board: last } : {}) }));
  if (more.car) add("car", "wallbox", { power: "sensor.car", circuit: "c1" });
  const values: Record<string, number | string> = { ...DEVICES, car: CAR, house: uses - (more.car ? CAR : 0) };
  if (more.house) b.energy.consumption = "sensor.house";
  for (const s of SOURCES) if (at(s) !== "no sensor") values[s] = at(s) === "silent" ? "unavailable" : watts[s];
  const states = Object.fromEntries(Object.entries(values).map(([id, w]) => [`sensor.${id}`, { entity_id: `sensor.${id}`, state: String(w), attributes: { device_class: "power", unit_of_measurement: "W", friendly_name: id } } as unknown as HassEntity]));
  states["sun.sun"] = { entity_id: "sun.sun", state: "above_horizon", attributes: {} } as unknown as HassEntity;
  return { b, hass: { language: "en", states, entities: {}, devices: {} } as unknown as HomeAssistant, watts };
}

const flat = (list: readonly BoardNode[]): BoardNode[] => list.flatMap((n) => [n, ...flat(n.boards)]);
const total = (l: readonly { watts: number }[]) => l.reduce((n, x) => n + x.watts, 0);
/** As far as figures with one decimal of a kilowatt can lie apart, for so many of them. */
const off = (n: number) => 60 + 55 * n;
/** Below this what a board leaves open is no line of its own (power-tree.ts). */
const NOISE = 40;

function check(name: string, { b, hass, watts }: ReturnType<typeof home>, silent: ReadonlySet<Source>): void {
  const input = homeInput(hass, b, LINKS);
  const plan = powerBalance(input)!;
  const lists = boardSums(plan, b, input.summary).boards;
  const flow = flowScene({ ...input, b, hass, battery: null, named: null, roomId: null, floorId: null });
  const tree = flat(boardTree(hass, b, LINKS));
  const now = powerUsers(hass, b, input.consumers, input.summary, 20, null, input);
  // ---- no device is changed
  for (const p of flow.points) if (p.kind === "user") assert.equal(p.watts, p.id === "car" ? CAR : DEVICES[p.id as keyof typeof DEVICES], `${name}: ${p.id}`);
  for (const u of now.users) assert.equal(u.watts, DEVICES[u.id as keyof typeof DEVICES], `${name}: ${u.id} in "Power now"`);
  // ---- one house: the bar's, the sheet's, the editor's
  const measured = Object.values(DEVICES).reduce((n, w) => n + w, 0);
  assert.equal(plan.use.house, now.house, `${name}: bar and sheet`);
  assert.ok(now.house! >= measured, `${name}: the house uses ${now.house} W, ${measured} W are measured`);
  assert.ok(Math.abs(now.house! - total(now.users) - (now.rest ?? 0)) < NOISE, `${name}: the list adds up to the house`);
  assert.equal(now.rest ?? 0, tree.reduce((n, x) => n + x.unknown, 0), `${name}: not measured, sheet and editor`);
  if (!silent.size) assert.equal(now.rest, HIDDEN, `${name}: what is hidden, to the watt`);
  // ---- every board: what comes in goes out
  for (const [id, x] of lists) {
    for (const list of [x.from, x.to]) assert.ok(Math.abs(total(list) - x.watts) <= off(list.length), `${name}: ${id} ${JSON.stringify(x)}`);
    const point = flow.points.find((p): p is Extract<FlowPoint, { kind: "board" }> => p.key === `board:${id}`)!;
    const node = tree.find((n) => n.board.id === id)!;
    assert.deepEqual([point.watts, total(point.from), total(point.to)], [x.watts, total(x.from), total(x.to)], `${name}: ${id} in the picture`);
    assert.deepEqual([node.watts, total(node.from)], [x.watts, total(x.from)], `${name}: ${id} in the editor`);
  }
  // ---- one board carries all of it
  if (lists.size === 1) {
    const out = total(lists.get("b0")!.to);
    const reads = (s: Source) => (silent.has(s) ? 0 : watts[s]);
    const charge = plan.onInverter.size ? -reads("battery") - reads("solar") : -reads("battery");
    const takes = Math.max(0, charge) + now.car + Math.max(0, -(b.energy.consumption ? watts.grid : reads("grid")));
    if (!plan.things.some((t) => t.circuit?.id === "c1" && t.watts < 0)) assert.ok(Math.abs(out - now.house! - takes) <= off(5), `${name}: devices and not measured are what the board gives: ${out}, ${now.house} + ${takes}`);
  }
  // ---- a source without a reading is named, and no other one
  const named = [...lists.values()].flatMap((x) => [...x.from, ...x.to]).filter((p) => p.kind === "unread").flatMap((p) => p.of!.map((u) => u.source));
  assert.deepEqual(new Set(named), silent, `${name}: which sources tell nothing`);
  assert.deepEqual(new Set(flow.rows.filter((r) => r.why).map((r) => r.source)), silent, `${name}: in the key`);
}

const dumb = (x: Partial<Record<Source, State>>) => new Set(SOURCES.filter((s) => x[s] === "no sensor" || x[s] === "silent"));

for (const boards of [1, 2, 3])
  for (const battery of ["inverter", "circuit", "board"] as const)
    test(`${boards} board(s), the battery on ${battery === "inverter" ? "an inverter" : `a ${battery}`}: every source in every state`, () => {
      for (const grid of STATES) for (const cells of STATES) for (const solar of STATES) {
        if (solar === "other way") continue;
        const state = { grid, battery: cells, solar };
        for (const more of [{}, { car: true }]) check(`grid ${grid}, battery ${cells}, sun ${solar}${more.car ? ", a car" : ""}`, home(boards, battery, state, more), dumb(state));
      }
    });

test("a sensor of the house stands in for a grid that tells nothing", () => {
  for (const boards of [1, 2, 3]) for (const grid of ["no sensor", "silent"] as const) {
    const h = home(boards, "inverter", { grid }, { house: true });
    check(`${boards} boards, grid ${grid}`, h, new Set(["grid"]));
    const input = homeInput(h.hass, h.b, LINKS);
    const plan = powerBalance(input)!;
    assert.equal(plan.use.house, 1665 + HIDDEN);
    assert.ok(Math.abs(plan.tree.boards.get("b0")!.feed - h.watts.grid) < 1, "what comes from the street is worked out");
  }
});

test("a sensor of the house that says less than what comes in: the difference is lost on the way, and named", () => {
  const h = home(1, "inverter", {}, { house: true });
  h.hass.states["sensor.house"]!.state = "1700";
  const input = homeInput(h.hass, h.b, LINKS);
  const plan = powerBalance(input)!;
  assert.deepEqual([plan.use.house, plan.use.rest, plan.open.get("b0")], [1700, 35, { rest: 35, lost: 100, gap: 0 }]);
  h.hass.states["sensor.house"]!.state = "2100";
  assert.deepEqual(powerBalance(homeInput(h.hass, h.b, LINKS))!.open.get("b0"), { rest: 435, lost: 0, gap: 300 }, "more than what comes in");
});

test("a solar field with a sensor of its own is the sun's reading, where nothing else tells it (round 6, 1)", () => {
  const h = home(2, "board", { solar: "no sensor" });
  h.b.floors[0]!.furniture = h.b.floors[0]!.furniture.filter((f) => f.id !== "panel");
  const field = (id: string, entity: string | null) => ({ id, face: "main:a", u: 0, v: 0, rows: 2, cols: 4, portrait: true, entity });
  h.b.settings.roof.solar = [field("south", "sensor.south"), field("west", "sensor.west")] as never;
  const say = (id: string, state: string) => (h.hass.states[id] = { entity_id: id, state, attributes: { device_class: "power", unit_of_measurement: "W" } } as never);
  say("sensor.south", "500"), say("sensor.west", "200");
  const input = homeInput(h.hass, h.b, LINKS);
  assert.equal(input.summary.solar, 700);
  check("two fields", h, new Set());
  // one field is silent: the figure stands, and says that it is not all
  say("sensor.west", "unavailable");
  const { summary } = homeInput(h.hass, h.b, LINKS);
  assert.deepEqual([summary.solar, summary.unread], [500, [{ source: "solar", dead: true, some: { ids: ["west"], all: 2 } }]]);
  // both are: no reading, rather than "not measured"
  say("sensor.south", "unavailable");
  assert.deepEqual(homeInput(h.hass, h.b, LINKS).summary.unread, [{ source: "solar", dead: true }]);
  // two fields on one sensor count once
  h.b.settings.roof.solar = [field("south", "sensor.south"), field("west", "sensor.south")] as never;
  say("sensor.south", "700");
  const both = homeInput(h.hass, h.b, LINKS);
  assert.deepEqual([both.summary.solar, [...both.fieldPower.values()]], [700, [350, 350]]);
});

test("one of two batteries is silent: the key, the sheet and the board it hangs on say so (round 6, 2)", () => {
  const h = home(2, "board", {});
  const second = (more: object) => h.b.floors[0]!.furniture.push({ id: "bat2", type: "home_battery", x: 9, z: 1, rotation: 0, w: 0.5, d: 0.3, h: 0.6, variant: null, power: "sensor.bat2", ...more } as Furniture);
  second({ board: "b0" });
  h.hass.states["sensor.bat2"] = { entity_id: "sensor.bat2", state: "unavailable", attributes: { device_class: "power", unit_of_measurement: "W" } } as never;
  const input = homeInput(h.hass, h.b, LINKS);
  const plan = powerBalance(input)!;
  assert.equal(plan.store.has("bat2"), false, "nothing is said of its watts");
  assert.equal(plan.store.get("bat"), 1500, "the other one keeps its own");
  const row = flowScene({ ...input, b: h.b, hass: h.hass, battery: null, named: null, roomId: null, floorId: null }).rows.find((r) => r.source === "battery")!;
  assert.deepEqual([row.watts, row.why, row.note], [1500, "1 of 2 measured", "Battery: 1 of 2 measured"]);
  const lists = boardSums(plan, h.b, input.summary).boards;
  const silent = (id: string) => [...lists.get(id)!.from, ...lists.get(id)!.to].filter((p) => p.kind === "unread").map((p) => unreadName(h.hass, p.of!));
  assert.deepEqual([silent("b0"), silent("b1")], [["Battery: no reading"], []]);
  // both on one board: its list says how many of them are measured
  Object.assign(h.b.floors[0]!.furniture.at(-1)!, { board: "b1" });
  const next = homeInput(h.hass, h.b, LINKS);
  const on = boardSums(powerBalance(next)!, h.b, next.summary).boards.get("b1")!;
  assert.deepEqual(on.from.filter((p) => p.kind === "unread").map((p) => unreadName(h.hass, p.of!)), ["Battery: 1 of 2 measured"]);
});

test("a battery without a sensor beside one that has its own is named too (#882)", () => {
  const h = home(2, "board", {});
  h.b.floors[0]!.furniture.push({ id: "bat2", type: "home_battery", x: 9, z: 1, rotation: 0, w: 0.5, d: 0.3, h: 0.6, variant: null, board: "b0" } as Furniture);
  const input = homeInput(h.hass, h.b, LINKS);
  assert.deepEqual(input.summary.unread, [{ source: "battery", dead: false, some: { ids: ["bat2"], all: 2 } }]);
  const plan = powerBalance(input)!;
  assert.deepEqual([plan.store.get("bat"), plan.store.has("bat2")], [1500, false]);
  const row = flowScene({ ...input, b: h.b, hass: h.hass, battery: null, named: null, roomId: null, floorId: null }).rows.find((r) => r.source === "battery")!;
  assert.deepEqual([row.watts, row.note], [1500, "Battery: 1 of 2 measured"]);
  const at = boardSums(plan, h.b, input.summary).boards.get("b0")!;
  assert.deepEqual([...at.from, ...at.to].filter((p) => p.kind === "unread").map((p) => unreadName(h.hass, p.of!)), ["Battery: not measured"]);
  // the plan's own battery sensor tells the watts of all of them
  h.b.energy.battery = "sensor.battery";
  assert.equal(homeInput(h.hass, h.b, LINKS).summary.unread, undefined);
});

test("panels that are silent at night only rest", () => {
  const h = home(1, "inverter", { solar: "silent" });
  (h.hass.states["sun.sun"] as { state: string }).state = "below_horizon";
  assert.equal(homeInput(h.hass, h.b, LINKS).summary.unread, undefined);
});
