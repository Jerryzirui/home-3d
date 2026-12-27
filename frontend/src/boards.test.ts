// The tree of consumer units and circuits (#871), and the power at every one of them: what comes in is what goes out, by
// night, in the evening and by day, whichever way the feed between two of them runs.

import assert from "node:assert/strict";
import { test } from "node:test";
import { boardsOf, circuitsOf, hangs, mayFeed, openBoards } from "./boards.ts";
import { deviceSensors, energySummary, findConsumers, type Consumer } from "./energy.ts";
import { flowScene } from "./flow-kit.ts";
import { flowPlan, type FlowInput, type FlowPlan } from "./energy-routes.ts";
import { emptyBuilding, newFloor, type Building, type Furniture, type Room } from "./model.ts";
import { PURE } from "./power-tree.ts";
import { boardSums } from "./power-balance.ts";
import type { HassEntity, HomeAssistant } from "./types.ts";

const rect = (id: string, x0: number, z0: number, x1: number, z1: number): Room => ({ id, name: id, area_id: null, points: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] }) as Room;
const item = (id: string, type: string, x: number, z: number, more: Partial<Furniture> = {}): Furniture => ({ id, type, x, z, rotation: 0, w: 0.5, d: 0.2, h: 0.65, variant: null, ...more });
const watts = (states: Record<string, number>): HomeAssistant => ({
  language: "en",
  connection: {} as HomeAssistant["connection"],
  callWS: async () => undefined as never,
  callService: async () => undefined,
  entities: {},
  states: Object.fromEntries(Object.entries(states).map(([id, w]) => [id, { entity_id: id, state: String(w), attributes: { device_class: "power", unit_of_measurement: "W" } } as HassEntity])),
});

/** A house with its main board, and a garage beside it with a second one: the inverter, the battery and the car hang there. */
function home(feed: Partial<Furniture> = {}): Building {
  const b = emptyBuilding();
  const g = { ...newFloor("g", "Ground", 0), rooms: [rect("hall", 0, 0, 4, 3), rect("garage", 4, 0, 8, 3)] };
  g.furniture = [
    item("main", "meter", 0.5, 0.2, { power: "sensor.grid" }),
    item("sub", "meter", 7.5, 0.2, { fed_by: "main", ...feed }),
    item("inv", "inverter", 6, 0.2, { board: "sub" }),
    item("bat", "home_battery", 5.4, 0.2),
  ];
  const up = { ...newFloor("u", "Upper", 2.8), rooms: [rect("bed", 0, 0, 4, 3)] };
  b.floors = [g, up];
  return b;
}

interface State {
  grid: number;
  sun: number;
  /** + = it gives. */
  battery: number;
  car: number;
  /** What the main board's own users take. */
  house: number;
}

function run(b: Building, s: State, more: Partial<FlowInput> = {}, extra: Consumer[] = []): FlowPlan {
  const consumers: Consumer[] = [
    { id: "heat", powerEntity: "sensor.heat", floorId: "u", x: 3, z: 2, power: s.house },
    { id: "car", powerEntity: "sensor.car", floorId: "g", x: 5, z: 2.5, power: s.car, wallbox: true, board: "sub" },
    ...extra,
  ];
  const summary = { grid: s.grid, solar: s.sun, battery: s.battery, soc: null, tariff: null, consumption: null };
  return flowPlan({ building: b, consumers, summary, devicePower: new Map([["inv", s.sun], ["bat", s.battery]]), ...more })!;
}

/** At a board: all that hangs on it and the boards behind it, less what comes over its feed; what is not named is its rest. */
function balance(plan: FlowPlan, id: string): number {
  const { feed, rest } = plan.tree.boards.get(id)!;
  const down = plan.boards.filter((x) => x.parent === id).reduce((n, x) => n + plan.tree.boards.get(x.id)!.feed, 0);
  return plan.things.reduce((n, x) => n + (x.board === id ? x.watts : 0), 0) + down - feed + rest;
}

const NIGHT: State = { grid: 10_600, sun: 0, battery: -3000, car: 7000, house: 600 };
const EVENING: State = { grid: 0, sun: 0, battery: 3000, car: 0, house: 3000 };
const NOON: State = { grid: -1500, sun: 5000, battery: -2000, car: 0, house: 1500 };

test("night: the grid feeds the house, and through the main board the car and the battery in the garage", () => {
  const plan = run(home(), NIGHT);
  const { feed, mix } = plan.tree.boards.get("sub")!;
  assert.equal(feed, 10_000);
  assert.deepEqual(mix, PURE.grid);
  const cable = plan.segments.filter((s) => s.key === "feed:sub");
  assert.ok(cable.length > 0 && cable.every((s) => s.power === 10_000 && s.mix.grid === 1));
  // it runs from the main board to the garage's
  assert.deepEqual([cable[0].a[0], cable.at(-1)!.b[0]], [0.5, 7.5]);
  // the battery charges on what the garage has: the grid
  assert.ok(plan.segments.filter((s) => s.kind === "battery").every((s) => s.mix.grid === 1 && s.power === 3000));
  // and the inverter's cable runs towards the inverter
  const inv = plan.segments.filter((s) => s.kind === "inverter");
  assert.deepEqual([inv[0].a[0], inv.at(-1)!.b[0], inv[0].power], [7.5, 6, 3000]);
});

test("evening: the battery in the garage carries the house, the feed runs the other way and is green", () => {
  const plan = run(home(), EVENING);
  assert.equal(plan.tree.boards.get("sub")!.feed, -3000);
  const cable = plan.segments.filter((s) => s.key === "feed:sub");
  assert.ok(cable.every((s) => s.power === 3000 && s.mix.battery === 1));
  assert.deepEqual([cable[0].a[0], cable.at(-1)!.b[0]], [7.5, 0.5]);
  // so does what the heating upstairs takes
  assert.deepEqual(plan.tree.boards.get("main")!.mix, PURE.battery);
  assert.ok(plan.segments.filter((s) => s.kind === "consumer" && s.power > 0).every((s) => s.mix.battery === 1));
});

test("noon: the sun fills the battery, what is left goes to the house and out to the street", () => {
  const plan = run(home(), NOON);
  assert.equal(plan.tree.boards.get("sub")!.feed, -3000);
  assert.ok(plan.segments.filter((s) => s.power > 0).every((s) => s.mix.solar === 1));
  assert.equal(plan.segments.find((s) => s.kind === "export")!.power, 1500);
});

test("a part of each: the garage gives sun and battery, the house takes some grid on top", () => {
  const plan = run(home(), { grid: 1000, sun: 1000, battery: 2000, car: 0, house: 4000 });
  assert.deepEqual(plan.tree.boards.get("sub")!.mix, { solar: 1 / 3, battery: 2 / 3, grid: 0 });
  assert.deepEqual(plan.tree.boards.get("main")!.mix, { solar: 0.25, battery: 0.5, grid: 0.25 });
});

test("at every board as much comes in as goes out", () => {
  for (const state of [NIGHT, EVENING, NOON])
    for (const read of [() => null, (id: string) => (id === "sensor.feed" ? run(home(), state).tree.boards.get("sub")!.feed + 180 : null)]) {
      const plan = run(home({ power: "sensor.feed" }), state, { read });
      for (const b of plan.boards) assert.ok(Math.abs(balance(plan, b.id)) < 1e-6, `${b.id}: ${balance(plan, b.id)}`);
    }
});

test("a feed with its own sensor keeps its sign; what no user explains is the board's rest, noise is not", () => {
  const read = (w: number) => (_: string, invert: boolean) => (invert ? -w : w);
  const b = home({ power: "sensor.feed" });
  const night = run(b, NIGHT, { read: read(10_400) }).tree.boards.get("sub")!;
  assert.deepEqual([night.feed, night.other], [10_400, 400]);
  // the house's rest is less by what the garage's sensor explains
  assert.equal(run(b, { ...NIGHT, grid: 11_000 }, { read: read(10_400) }).tree.boards.get("main")!.rest, 0);
  assert.equal(run(b, EVENING, { read: read(-2990) }).tree.boards.get("sub")!.other, 0);
  assert.equal(run(home({ power: "sensor.feed", feed_invert: true }), EVENING, { read: read(3000) }).tree.boards.get("sub")!.feed, -3000);
  // less than its users say: nothing to name
  assert.equal(run(b, NIGHT, { read: read(9900) }).tree.boards.get("sub")!.other, 0);
});

test("a feed's sensor is neither the grid nor a user", () => {
  const b = home({ power: "sensor.feed" });
  b.floors[0].placements = [{ entity_id: "sensor.feed", x: 7, z: 1, y: null }];
  const devices = deviceSensors(b);
  assert.equal(devices.grid, "sensor.grid");
  assert.deepEqual(devices.feeds, ["sensor.feed"]);
  const hass = watts({ "sensor.grid": 500, "sensor.feed": 200 });
  assert.deepEqual(findConsumers(hass, b, devices), []);
  assert.equal(energySummary(hass, b, [], devices).grid, 500);
});

test("three boards on two floors: each feed carries what hangs behind it", () => {
  const b = home();
  b.floors[1].furniture.push(item("attic", "meter", 3.5, 0.2, { fed_by: "sub" }));
  const fan: Consumer = { id: "fan", powerEntity: "sensor.fan", floorId: "u", x: 2, z: 2, power: 250, board: "attic" };
  const plan = run(b, { ...NIGHT, grid: 10_850 }, {}, [fan]);
  assert.deepEqual(plan.boards.map((x) => [x.id, x.parent]), [["main", null], ["sub", "main"], ["attic", "sub"]]);
  assert.equal(plan.tree.boards.get("attic")!.feed, 250);
  assert.equal(plan.tree.boards.get("sub")!.feed, 10_250);
  const cable = plan.segments.filter((s) => s.key === "feed:attic");
  assert.deepEqual([...new Set(cable.map((s) => s.floorId))].sort(), ["g", "u"]);
  for (const x of plan.boards) assert.ok(Math.abs(balance(plan, x.id)) < 1e-6);
});

test("boards that feed each other in a circle hang on the main one, and the editor refuses the circle", () => {
  const b = home({ fed_by: "third" });
  b.floors[0].furniture.push(item("third", "meter", 3, 0.2, { fed_by: "sub" }));
  const up = new Map(boardsOf(b).map((x) => [x.id, x.parent]));
  assert.deepEqual([up.get("main"), up.get("sub"), up.get("third")], [null, "main", "sub"]);
  assert.equal(mayFeed(home(), "main", "sub"), false);
  assert.equal(mayFeed(home(), "sub", "sub"), false);
  assert.equal(mayFeed(home(), "sub", "main"), true);
  // everybody fed by another: the first is the main one all the same
  const round = home();
  round.floors[0].furniture[0].fed_by = "sub";
  assert.deepEqual(boardsOf(round).map((x) => [x.id, x.parent]), [["main", null], ["sub", "main"]]);
});

test("an isolator is no part of the power, and an old plan's second unit waits until it is set", () => {
  assert.deepEqual(boardsOf(home({ fed_by: "none" })).map((x) => x.id), ["main"]);
  assert.deepEqual(boardsOf(home({ fed_by: null })).map((x) => x.id), ["main", "sub"], "the inverter names it");
  const old = home({ fed_by: undefined });
  delete old.floors[0].furniture[2].board;
  assert.deepEqual(boardsOf(old).map((x) => x.id), ["main"]);
  // a meter beside the board only measures: nobody is asked about it
  assert.deepEqual(openBoards(old), []);
  // the first unit is no part of it: the next one is the main board
  const b = home();
  b.floors[0].furniture[0].fed_by = "none";
  assert.deepEqual(boardsOf(b).map((x) => [x.id, x.parent]), [["sub", null]]);
});

test("circuits: listed ones with their board and rooms, the others as their devices name them", () => {
  const b = home();
  b.energy.circuits = [{ id: "c1", name: "Garage sockets", power: "sensor.sockets", board: "sub", rooms: ["garage"] }, { id: "c2", name: "Lights" }, { id: "c3", board: "gone" }];
  b.floors[0].placements = [{ entity_id: "switch.kettle", x: 1, z: 1, y: null, circuit: "sensor.kitchen" }, { entity_id: "switch.drill", x: 6, z: 2, y: null, circuit: "sensor.sockets" }];
  const boards = boardsOf(b);
  const all = circuitsOf(b, boards);
  assert.deepEqual(all.map((c) => [c.id, c.board, c.listed]), [["c1", "sub", true], ["c2", "main", true], ["c3", "main", true], ["sensor.kitchen", "main", false]]);
  const where = hangs(boards, all);
  // by its sensor, by its id, by its room, by its own board, and by nothing
  assert.equal(where({ circuit: "sensor.sockets" }).circuit?.id, "c1");
  assert.equal(where({ circuit: "c1" }).board, "sub");
  assert.equal(where({ roomId: "garage" }).circuit?.id, "c1");
  assert.deepEqual([where({ board: "sub", roomId: "hall" }).board, where({ board: "sub" }).circuit], ["sub", null]);
  assert.deepEqual([where({}).board, where({ board: "gone" }).board, where({ circuit: "none" }).board], ["main", "main", "main"]);
});

test("a circuit's sensor counts once: its users, then what is left of it", () => {
  const b = home();
  b.energy.circuits = [{ id: "c1", name: "Sockets", power: "sensor.sockets", board: "sub" }];
  const drill: Consumer = { id: "drill", powerEntity: "sensor.drill", floorId: "g", x: 7, z: 2, power: 300, circuit: "c1" };
  const plan = run(b, { ...NIGHT, grid: 11_100 }, { read: (id) => (id === "sensor.sockets" ? 500 : null) }, [drill]);
  assert.equal(plan.tree.boards.get("sub")!.feed, 10_500);
  const sub = boardSums(plan, b, { grid: 11_100, solar: 0, battery: -3000, soc: null, tariff: null, consumption: null }).boards.get("sub")!;
  assert.deepEqual(sub, { watts: 10_500, from: [{ kind: "board", id: "main", watts: 10_500 }], to: [{ kind: "device", id: "car", watts: 7000 }, { kind: "battery", id: "inv", watts: 3000, source: "battery" }, { kind: "circuit", id: "c1", watts: 500 }] });
});

test("a feed laid by hand goes its own way, up and down as its points say", () => {
  const b = home();
  b.settings.roof.cables = [{ id: "feed:sub", floor_id: "g", height: 0.1, points: [[0.5, 4], [7.5, 4]], heights: [3.4, null] }];
  const cable = run(b, NIGHT).segments.filter((s) => s.key === "feed:sub");
  assert.ok(cable.some((s) => s.b[0] === 0.5 && s.b[2] === 4 && s.floorId === "u"), "3.4 m up is the upper floor's");
  assert.ok(cable.some((s) => s.b[0] === 7.5 && s.b[1] === 0.1 && s.b[2] === 4));
});

test("the rows of a board's list know their own label in the picture, a circuit for one device too", () => {
  const b = home();
  b.energy.circuits = [{ id: "c-car", name: "Car charger", board: "sub" }];
  const consumers: Consumer[] = [
    { id: "heat", powerEntity: "sensor.heat", floorId: "u", x: 3, z: 2, power: 600 },
    { id: "car", powerEntity: "sensor.car", floorId: "g", x: 5, z: 2.5, power: 7000, wallbox: true, circuit: "c-car" },
  ];
  const summary = { grid: 10_600, solar: 0, battery: -3000, soc: null, tariff: null, consumption: null };
  const { points } = flowScene({ hass: watts({}), b, consumers, summary, battery: null, fieldPower: new Map(), devicePower: new Map([["inv", 0], ["bat", -3000]]), named: null, floorId: null, roomId: null });
  const sub = points.find((p) => p.key === "board:sub")!;
  assert.ok(sub.kind === "board");
  assert.deepEqual([sub.from, sub.to].map((l) => l.map((x) => x.key)), [["board:main"], ["car", "source:battery"]]);
  for (const x of [...sub.from, ...sub.to]) assert.ok(points.some((p) => p.key === x.key), `${x.name} has a label`);
});

test("what nobody measures is said as soon as the figures show it, not only from a part of a big feed", () => {
  const gap = (w: number) => run(home({ power: "sensor.feed" }), NIGHT, { read: (id) => (id === "sensor.feed" ? 10_000 + w : null) }).tree.boards.get("sub")!.other;
  assert.equal(gap(100), 100);
  assert.equal(gap(20), 0, "sensors are never that exact");
});
