// The editor's list of consumer units, circuits and devices (#871): what stands where, what a change does to the plan,
// and what is proposed from Home Assistant's own knowledge.

import assert from "node:assert/strict";
import { test } from "node:test";
import { addCircuit, boardTips, boardTree, feedBy, hang, hangsAt, idleBoards, removeBoard, removeCircuit, setCircuit } from "./board-tree.ts";
import { asksWhere, boardsOf, circuitsOf, NOT_FED } from "./boards.ts";
import { emptyBuilding, newFloor, type Building, type Furniture, type Placement, type Room } from "./model.ts";
import { setPacks } from "./packs.ts";
import type { HassEntity, HomeAssistant } from "./types.ts";

const rect = (id: string, x0: number, x1: number): Room => ({ id, name: id, area_id: null, points: [[x0, 0], [x1, 0], [x1, 3], [x0, 3]] }) as Room;
const item = (id: string, type: string, x: number, more: Partial<Furniture> = {}): Furniture => ({ id, type, x, z: 1, rotation: 0, w: 0.5, d: 0.2, h: 0.65, variant: null, ...more });
const plug = (id: string, x: number, more: Partial<Placement> = {}): Placement => ({ entity_id: `sensor.${id}`, x, z: 1, y: null, ...more }) as Placement;
const W: Record<string, number> = { grid: -200, kettle: 1800, heater: 900, freezer: 80, sun: 3000, bat: -500, car: 0, ring: 2100, ch1: 1, ch2: 2, ch3: 3, ch4: 4 };
const hass = (more: Partial<HomeAssistant> = {}): HomeAssistant => ({
  language: "en",
  connection: {} as HomeAssistant["connection"],
  callWS: async () => undefined as never,
  callService: async () => undefined,
  entities: {},
  states: Object.fromEntries(Object.entries(W).map(([id, w]) => [`sensor.${id}`, { entity_id: `sensor.${id}`, state: String(w), attributes: { device_class: "power", unit_of_measurement: "W", friendly_name: id } } as HassEntity])),
  ...more,
});
const LINKS = new Map<string, never>();

/** The kitchen and the shed: one unit in each, the shed's fed by the other. */
function home(): Building {
  const b = emptyBuilding();
  const g = { ...newFloor("g", "Ground", 0), rooms: [rect("kitchen", 0, 4), rect("shed", 4, 8)] };
  g.furniture = [item("main", "meter", 0.5, { power: "sensor.grid" }), item("sub", "meter", 7.5, { fed_by: "main" }), item("inv", "inverter", 6, { board: "sub", power: "sensor.sun" }), item("bat", "home_battery", 5.4, { power: "sensor.bat" })];
  g.placements = [plug("kettle", 1), plug("heater", 2, { circuit: "sensor.ring" }), plug("freezer", 6.5)];
  b.floors = [g];
  b.energy.circuits = [{ id: "c-shed", name: "Shed", board: "sub", rooms: ["shed"] }];
  return b;
}
const copy = (b: Building) => structuredClone(b);
const all = (b: Building) => b.floors[0]!.placements;

test("the tree: units under the one that feeds them, their circuits, and every device once", () => {
  const [main, ...rest] = boardTree(hass(), home(), LINKS);
  assert.equal(rest.length, 0);
  assert.equal(main!.board.id, "main");
  assert.equal(main!.watts, 1800 + 2100 + 200, "what runs through it: its users and what goes to the grid");
  assert.deepEqual([main!.from, main!.back, main!.unknown], [[{ kind: "board", id: "sub", watts: 2400 }, { kind: "rest", id: "", watts: 1700 }], 200, 0], "these readings do not meet: it says so");
  assert.deepEqual(main!.loose.map((l) => l.key), ["p:sensor.kettle"]);
  assert.deepEqual(main!.circuits.map((c) => [c.circuit.sensor, c.watts, c.leaves.length]), [["sensor.ring", 2100, 1]], "a circuit only its device names is one too");
  const sub = main!.boards[0]!;
  assert.deepEqual(sub.circuits.map((c) => [c.circuit.id, c.watts]), [["c-shed", 80]], "the room says where the freezer hangs");
  assert.deepEqual(sub.loose.map((l) => [l.key, l.watts, l.sun, l.behind!.map((x) => [x.key, x.watts])]), [["f:inv", -2500, 3000, [["f:bat", 500]]]], "the battery stands behind the inverter beside it; what gives is under 0");
  assert.equal(sub.watts, 2500, "a unit without a sensor: what is known of it");
  assert.deepEqual([sub.from, sub.back], [[{ kind: "solar", id: "inv", watts: 2500, source: "solar" }], 2400]);
});

test("a circuit that only devices named joins the list when it is changed, and they stay on it", () => {
  const b = home();
  const ring = circuitsOf(b).find((c) => c.sensor === "sensor.ring")!;
  const id = setCircuit(b, ring, { name: "Sockets", board: "sub" });
  assert.deepEqual(b.energy.circuits!.at(-1), { id, name: "Sockets", power: "sensor.ring", board: "sub" });
  assert.equal(all(b)[1]!.circuit, id);
  // another sensor, and they are still on it
  setCircuit(b, circuitsOf(b).find((c) => c.id === id)!, { power: null });
  assert.equal(hangsAt(all(b)[1]!, circuitsOf(b)), `c:${id}`);
});

test("a room hangs on one circuit", () => {
  const b = home();
  const id = addCircuit(b, "main", "Kitchen");
  setCircuit(b, circuitsOf(b).find((c) => c.id === id)!, { rooms: ["kitchen", "shed"] });
  assert.deepEqual(b.energy.circuits!.map((c) => c.rooms), [[], ["kitchen", "shed"]]);
});

test("a deleted circuit leaves its devices on its unit", () => {
  const b = home();
  removeCircuit(b, circuitsOf(b).find((c) => c.sensor === "sensor.ring")!);
  assert.equal(all(b)[1]!.circuit, undefined);
  assert.equal(all(b)[1]!.board, "main");
});

test("a deleted unit hands what hung on it to the one that fed it", () => {
  const b = home();
  b.floors[0]!.furniture.push(item("third", "meter", 7, { fed_by: "sub" }));
  b.settings.roof.cables = [{ id: "feed:sub", floor_id: "g", points: [[1, 1]], height: 0.5 }];
  removeBoard(b, "sub");
  assert.deepEqual(boardsOf(b).map((x) => [x.id, x.parent]), [["main", null], ["third", "main"]]);
  assert.equal(b.energy.circuits![0]!.board, "main");
  assert.equal(b.floors[0]!.furniture.find((f) => f.id === "inv")!.board, "main");
  assert.deepEqual(b.settings.roof.cables, []);
  // the main one goes: the next takes its place, fed by the grid
  assert.equal(removeBoard(b, "main"), "third", "and it says which one");
  assert.deepEqual(boardsOf(b).map((x) => [x.id, x.parent]), [["third", null]]);
});

test("the board that takes over gets the sensor at the street, not the one of its own feed", () => {
  const b = home();
  const sub = b.floors[0]!.furniture.find((f) => f.id === "sub")!;
  Object.assign(sub, { power: "sensor.ring", feed_invert: true });
  removeBoard(b, "main");
  assert.deepEqual([sub.power, sub.feed_invert], ["sensor.grid", undefined]);
  // a plan that names the grid itself keeps it
  const other = home();
  Object.assign(other.floors[0]!.furniture[0]!, { power: null });
  other.energy.grid = "sensor.grid";
  removeBoard(other, "main");
  assert.equal(other.energy.grid, "sensor.grid");
});

test("a device moves with one choice, and a unit that is an isolator only takes no part", () => {
  const b = home();
  hang(all(b)[0]!, "c:c-shed");
  assert.equal(hangsAt(all(b)[0]!, circuitsOf(b)), "c:c-shed");
  hang(all(b)[0]!, "b:sub");
  assert.deepEqual([all(b)[0]!.circuit, all(b)[0]!.board], [undefined, "sub"]);
  hang(all(b)[0]!, "");
  assert.equal(hangsAt(all(b)[0]!, circuitsOf(b)), "");
  feedBy(b, "sub", NOT_FED);
  assert.deepEqual(boardsOf(b).map((x) => x.id), ["main"]);
  assert.deepEqual(idleBoards(b).map((x) => x.id), ["sub"]);
});

test("an old plan is asked nothing new", () => {
  const b = home();
  b.floors[0]!.furniture.splice(1, 1);
  delete b.energy.circuits;
  assert.equal(asksWhere(b), false);
  assert.equal(boardTree(hass(), b, LINKS)[0]!.circuits.length, 1);
});

test("the only battery without a sensor of its own shows the home's reading", () => {
  const b = home();
  b.floors[0]!.furniture.find((f) => f.id === "bat")!.power = null;
  b.energy.battery = "sensor.bat";
  assert.equal(boardTree(hass(), b, LINKS)[0]!.boards[0]!.loose[0]!.behind![0]!.watts, 500);
});

test("proposals: what the Energy dashboard counts inside something, and a monitor's channels; used once, they are gone", () => {
  const b = home();
  const own = ["ring", "kettle", "heater"].flatMap((id) => [id, `${id}_energy`].map((x) => [`sensor.${x}`, { entity_id: `sensor.${x}`, device_id: id }]));
  const h = hass({
    entities: Object.fromEntries([...["ch1", "ch2", "ch3", "ch4"].map((id) => [`sensor.${id}`, { entity_id: `sensor.${id}`, device_id: "clamp" }]), ...own]) as HomeAssistant["entities"],
    devices: { clamp: { id: "clamp", name: "Clamp" } } as unknown as HomeAssistant["devices"],
  });
  const parts = [{ stat_consumption: "sensor.ring_energy", name: "Ring" }, { stat_consumption: "sensor.kettle_energy", included_in_stat: "sensor.ring_energy" }, { stat_consumption: "sensor.heater_energy", included_in_stat: "sensor.ring_energy" }];
  const tips = boardTips(h, b, LINKS, parts);
  assert.deepEqual(tips.map((t) => [t.kind, t.n, t.name]), [["inside", 1, ""], ["channels", 4, "Clamp"]], "the heater is there already");
  const next = copy(b);
  for (const t of tips) t.use(next);
  assert.equal(circuitsOf(next).find((c) => c.id === hangsAt(all(next)[0]!, circuitsOf(next)).slice(2))!.sensor, "sensor.ring");
  assert.equal(next.energy.circuits!.length, 5);
  assert.deepEqual(boardTips(h, next, LINKS, parts), []);
});

test("two batteries add up to the battery's figure, beside each and at their unit", () => {
  const b = home();
  b.floors[0]!.furniture.push(item("bat2", "home_battery", 5.9, { power: "sensor.bat2" }));
  const h = hass();
  const put = (id: string, w: number) => (h.states[`sensor.${id}`] = { ...h.states["sensor.bat"]!, entity_id: `sensor.${id}`, state: String(w) } as HassEntity);
  put("sun", 0), put("bat", 1850), put("bat2", 1650);
  const shown = (w: number) => Math.round(Math.abs(w) / 100) / 10;
  const sub = boardTree(h, b, LINKS)[0]!.boards[0]!;
  const inv = sub.loose.find((l) => l.key === "f:inv")!;
  const own = inv.behind!.map((l) => shown(l.watts!));
  assert.equal(own.length, 2);
  assert.equal(Math.round((own[0]! + own[1]!) * 10) / 10, 3.5);
  assert.equal(shown(inv.watts!), 3.5);
  assert.deepEqual(sub.from.map((f) => [f.source, shown(f.watts)]), [["battery", 3.5]]);
});

test("without the main board the next real one takes its place; a meter or a clamp beside it never does by itself", () => {
  setPacks([{ id: "test.boards", name: "Boards", publisher: "test", items: (["consumer_unit", "energy_monitor"] as const).map((family) => ({ id: family, name: { en: family }, size: [0.3, 0.1, 0.3], group: "energy", family, electric: true, parts: [] })) }] as never);
  try {
    const plan = (...items: Furniture[]): Building => ({ ...emptyBuilding(), floors: [{ ...newFloor("g", "Ground", 0), rooms: [rect("hall", 0, 9)], furniture: items }] });
    const unit = (id: string, x: number, more: Partial<Furniture> = {}) => item(id, "pack:test.boards:consumer_unit", x, more);
    const clamp = item("clamp", "pack:test.boards:energy_monitor", 2);
    // nobody has said yet what the second unit is fed by: it is still the one to take over
    const two = plan(unit("main", 1), clamp, unit("later", 5));
    assert.equal(removeBoard(two, "main"), "later");
    assert.deepEqual(boardsOf(two).map((x) => x.id), ["later"]);
    const alone = plan(unit("main", 1), clamp);
    assert.equal(removeBoard(alone, "main"), null, "none is left, and that is said");
    assert.deepEqual(boardsOf(alone), []);
    const fed = plan(unit("main", 1), unit("sub", 5, { fed_by: "main" }));
    assert.equal(removeBoard(fed, "sub"), undefined, "the main one stays");
    assert.deepEqual(boardsOf(fed).map((x) => x.id), ["main"]);
  } finally {
    setPacks([]);
  }
});
