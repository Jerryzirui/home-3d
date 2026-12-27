// The watts at every board are one sum wherever they are said (#871): in the house, in the sheet "Power now" and in the
// editor's tree. Many made-up homes with any tree of boards, circuits by name, by room and with a sensor of their own.

import assert from "node:assert/strict";
import { test } from "node:test";
import { boardTree, type BoardNode } from "./board-tree.ts";
import { flowScene } from "./flow-kit.ts";
import type { FlowPoint } from "./flow-view.ts";
import { homeInput } from "./home-power.ts";
import { emptyBuilding, newFloor, type Building, type Circuit, type Furniture, type Room } from "./model.ts";
import { powerTree } from "./power-tree.ts";
import { powerBalance } from "./power-balance.ts";
import { powerUsers } from "./power-users.ts";
import type { HassEntity, HomeAssistant } from "./types.ts";

type Board = Extract<FlowPoint, { kind: "board" }>;
const NONE = new Map<string, never>();
/** The same row of numbers for the same seed. */
function dice(seed: number) {
  let a = seed * 0x9e3779b1;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { chance: (p: number) => next() < p, upTo: (n: number) => Math.floor(next() * n), of: <T>(l: readonly T[]): T => l[Math.floor(next() * l.length)]! };
}
type Dice = ReturnType<typeof dice>;

interface Home {
  b: Building;
  hass: HomeAssistant;
  /** What really runs into every board. */
  feed: Map<string, number>;
  /** All that nothing measures. */
  hidden: number;
  car: number;
}

/** Where a thing hangs, said in one of the ways a plan can say it; the circuit counts it. */
function home(seed: number): Home {
  const d: Dice = dice(seed);
  const b = emptyBuilding();
  const rooms = ["r0", "r1", "r2", "r3"].map((id, i): Room => ({ id, name: `Room ${i}`, area_id: null, points: [[i * 3, 0], [i * 3 + 3, 0], [i * 3 + 3, 4], [i * 3, 4]] }) as Room);
  const g = { ...newFloor("g", "Ground", 0), rooms };
  b.floors = [g];
  const states: Record<string, number> = {};
  const item = (id: string, type: string, room: number, more: Partial<Furniture> = {}): Furniture => ({ id, type, x: room * 3 + 0.5 + d.upTo(20) / 10, z: 0.5 + d.upTo(30) / 10, rotation: 0, w: 0.5, d: 0.3, h: 0.6, variant: null, name: id, ...more });
  const boards = ["b0", "b1", "b2", "b3"].slice(0, 1 + d.upTo(4));
  const parent = new Map<string, string | null>(boards.map((id, i) => [id, i ? boards[d.upTo(i)]! : null]));
  for (const id of boards) g.furniture.push(item(id, "meter", d.upTo(4), parent.get(id) ? { fed_by: parent.get(id)! } : { power: "sensor.grid" }));
  const free = [0, 1, 2, 3];
  const circuits: Circuit[] = Array.from({ length: d.upTo(5) }, (_, i) => ({ id: `c${i}`, name: `Circuit ${i}`, board: d.of(boards), ...(d.chance(0.5) && free.length ? { rooms: [`r${free.splice(d.upTo(free.length), 1)[0]}`] } : {}), ...(d.chance(0.35) ? { power: `sensor.c${i}` } : {}) }));
  if (circuits.length) b.energy.circuits = circuits;
  const direct = new Map(boards.map((id) => [id, 0]));
  const onCircuit = new Map(circuits.map((c) => [c.id, 0]));
  /** Hangs it somewhere and counts its watts there. */
  const hang = (f: Furniture, watts: number): Furniture => {
    const way = d.upTo(4);
    const said = way === 0 && circuits.length ? d.of(circuits) : null;
    if (said) f.circuit = said.id;
    else if (way === 1) f.board = d.of(boards);
    const c = said ?? (f.board ? null : circuits.find((x) => x.rooms?.includes(`r${Math.floor(f.x / 3)}`)));
    if (c) onCircuit.set(c.id, onCircuit.get(c.id)! + watts);
    else direct.set(f.board ?? "b0", direct.get(f.board ?? "b0")! + watts);
    return f;
  };
  let car = 0;
  for (let i = 0; i < 2 + d.upTo(8); i++) {
    const w = d.chance(0.2) ? 0 : 20 + d.upTo(2500);
    states[`sensor.d${i}`] = w;
    g.furniture.push(hang(item(`d${i}`, "washer", d.upTo(4), { power: `sensor.d${i}` }), w));
  }
  if (d.chance(0.5)) {
    car = d.chance(0.5) ? 7000 : 0;
    states["sensor.car"] = car;
    g.furniture.push(hang(item("car", "wallbox", d.upTo(4), { power: "sensor.car" }), car));
  }
  const sun = d.chance(0.5) ? d.upTo(6000) : 0;
  const cells = Array.from({ length: d.upTo(3) }, (_, i) => ({ id: `bat${i}`, w: 0 }));
  const way = d.of([-1, 0, 1]);
  for (const c of cells) (c.w = way * d.upTo(3000)), (states[`sensor.${c.id}`] = c.w);
  const inverter = d.chance(0.7);
  if (inverter) {
    states["sensor.sun"] = sun;
    g.furniture.push(hang(item("inv", "inverter", d.upTo(4), { power: "sensor.sun" }), -sun - cells.reduce((n, c) => n + c.w, 0)));
  }
  for (const c of cells) {
    const f = item(c.id, "home_battery", d.upTo(4), { power: `sensor.${c.id}` });
    g.furniture.push(inverter ? f : hang(f, -c.w));
  }
  // what the sensors of circuits and the meter count, and what stays hidden
  let hidden = 0;
  for (const c of circuits) if (c.power) states[c.power] = onCircuit.get(c.id)!;
  if (d.chance(0.5)) (hidden = 100 + d.upTo(900)), direct.set("b0", direct.get("b0")! + hidden);
  const feed = new Map<string, number>();
  const into = (id: string): number => {
    const w = direct.get(id)! + circuits.reduce((n, c) => n + (c.board === id ? onCircuit.get(c.id)! : 0), 0) + boards.reduce((n, x) => n + (parent.get(x) === id ? into(x) : 0), 0);
    feed.set(id, w);
    return w;
  };
  states["sensor.grid"] = into("b0");
  const state = (id: string, w: number) => ({ entity_id: id, state: String(w), attributes: { device_class: "power", unit_of_measurement: "W", friendly_name: id.slice(7) } }) as unknown as HassEntity;
  return { b, hass: { language: "en", states: Object.fromEntries(Object.entries(states).map(([id, w]) => [id, state(id, w)])), entities: {}, devices: {} } as unknown as HomeAssistant, feed, hidden, car };
}

const flat = (list: readonly BoardNode[]): BoardNode[] => list.flatMap((n) => [n, ...flat(n.boards)]);
/** A figure as it is written. */
const said = (w: number) => (Math.abs(w) >= 999.5 ? `${(Math.round(w / 100) / 10).toFixed(1)} kW` : `${Math.round(w)} W`);
/** As far as figures with one decimal of a kilowatt can lie apart, for so many of them. */
const off = (n: number) => 60 + 55 * n;

for (const part of [0, 1, 2, 3])
  test(`any home, any moment: house, sheet and editor count the same, and every board adds up (${part + 1}/4)`, () => {
    for (let seed = part * 250; seed < part * 250 + 250; seed++) {
      const at = `home ${seed}`;
      const { b, hass, feed, hidden, car } = home(seed);
      const input = homeInput(hass, b, NONE);
      const plan = powerBalance(input)!;
      for (const [id, w] of feed) assert.ok(Math.abs(plan.tree.boards.get(id)!.feed - w) < 1, `${at}: ${id} takes ${w} W, not ${plan.tree.boards.get(id)!.feed}`);
      const flow = flowScene({ ...input, b, hass, battery: null, named: null, roomId: null, floorId: null });
      const tree = flat(boardTree(hass, b, NONE));
      const points = new Map(flow.points.filter((p): p is Board => p.kind === "board").map((p) => [p.key.slice(6), p]));
      assert.equal(points.size, tree.length, at);
      for (const node of tree) {
        const p = points.get(node.board.id)!;
        assert.equal(said(node.watts ?? 0), said(p.watts), `${at}: ${node.board.id}`);
        assert.deepEqual(node.from.map((x) => said(x.watts)), p.from.map((x) => said(x.watts)), `${at}: into ${node.board.id}`);
        for (const list of [p.from, p.to]) if (list.length) assert.ok(Math.abs(list.reduce((n, x) => n + x.watts, 0) - p.watts) <= off(list.length), `${at}: ${node.board.id} ${JSON.stringify([p.watts, list])}`);
        assert.equal(p.from.length > 0, p.to.length > 0, `${at}: what comes in goes out at ${node.board.id}`);
        assert.equal(node.unknown, p.to.find((x) => x.name === "Not measured")?.watts ?? 0, at);
        for (const c of node.circuits) {
          const row = [...p.from.map((x) => ({ ...x, watts: -x.watts })), ...p.to].find((x) => x.name.endsWith(c.circuit.name!));
          assert.equal(said(row?.watts ?? 0), said(Math.abs(c.watts ?? 0) < 5 ? 0 : c.watts!), `${at}: ${c.circuit.name}`);
        }
      }
      const now = powerUsers(hass, b, input.consumers, input.summary, 5, null, input);
      const known = now.users.reduce((n, u) => n + u.watts, 0) + (now.others?.watts ?? 0);
      assert.equal(Math.round(now.car), car, at);
      assert.equal(Math.round(now.house! + car), Math.round(input.summary.consumption!), `${at}: the house and the car`);
      assert.ok(Math.abs(known + hidden - now.house!) < 40, `${at}: ${known} W known and ${hidden} W hidden of ${now.house} W`);
      assert.equal(now.rest ?? 0, tree.reduce((n, x) => n + x.unknown, 0), `${at}: not measured`);
    }
  });

test("a home without a meter at the street: what the battery gives too much is not measured, not sent to the grid", () => {
  const boards = [{ id: "main", floorId: "g", x: 0, z: 0, parent: null, sensor: null, invert: false, item: null }] as never;
  const hung = [{ board: "main", watts: 600, source: undefined }] as never;
  const tree = powerTree(boards, hung, [{ id: "inv", board: "main", sun: 0, battery: 1000 }], () => null, null);
  const main = tree.boards.get("main")!;
  assert.deepEqual([main.feed, main.other], [0, 400]);
  assert.equal(powerTree(boards, hung, [{ id: "inv", board: "main", sun: 0, battery: 1000 }], () => null, -400).boards.get("main")!.feed, -400);
});
