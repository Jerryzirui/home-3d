// The made-up homes of the power flow's pictures (scripts/flow-cases.mjs) as their cables lie on the screen (#871): between
// two that share a way there is a gap one can see, on a phone as well, and a feed keeps its light rim on both sides.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, PerspectiveCamera, ShaderMaterial, Vector2, Vector3 } from "three";
import { deviceSensors, energySummary, fieldPowers, findConsumers, isLoad, readPower } from "./energy.ts";
import { energyRole, setPlanRecipes } from "./packs.ts";
import { flowScene, FlowCables, type FlowScene } from "./flow-kit.ts";
import { numbered } from "./board-names.ts";
import { formatPower } from "./format-power.ts";
import { normalizeBuilding, type Building } from "./model.ts";
import type { HassEntity, HomeAssistant } from "./types.ts";
import type { CableLine } from "./viewer/flow-style.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const dir = mkdtempSync(join(tmpdir(), "flow-homes-"));
execFileSync(process.execPath, [join(ROOT, "tools/demo-scene.mjs"), join(dir, "scene.json")], { stdio: "ignore" });
const SCENE = readFileSync(join(dir, "scene.json"), "utf8");
rmSync(dir, { recursive: true });
const cases = "../scripts/flow-cases.mjs";
const { flowCase } = (await import(cases)) as { flowCase(name: string, plan: unknown, root: string): { plan: Partial<Building>; states: Record<string, number> } };

/** The readings of a case as the view's flow takes them. */
function sceneOf(name: string): { b: Building; flow: FlowScene } {
  const made = flowCase(name, JSON.parse(SCENE), ROOT);
  const b = normalizeBuilding(made.plan as Building);
  setPlanRecipes(b.recipes);
  const state = (id: string, w: number) => ({ entity_id: id, state: String(w), attributes: { unit_of_measurement: /_soc$/.test(id) ? "%" : "W", device_class: /_soc$/.test(id) ? "battery" : "power" }, last_changed: "", last_updated: "" }) as unknown as HassEntity;
  const hass = { language: "en", states: Object.fromEntries(Object.entries(made.states).map(([id, w]) => [id, state(id, w)])), entities: {}, devices: {} } as unknown as HomeAssistant;
  const links = new Map(b.floors.flatMap((f) => f.furniture).filter((i) => i.power && i.power !== "none").map((i) => [i.id, i.power!]));
  const devices = deviceSensors(b, (f) => links.get(f.id) ?? null);
  const consumers = findConsumers(hass, b, devices);
  // the plan's things with a power sensor, as the view adds them
  for (const f of b.floors) for (const i of f.furniture) {
    const w = i.power && isLoad(i.type) ? readPower(hass.states[i.power]) : null;
    if (w !== null) consumers.push({ id: i.id, powerEntity: i.power!, floorId: f.id, x: i.x, z: i.z, power: Math.max(0, w), wallbox: energyRole(i.type) === "wallbox" || undefined, circuit: i.circuit ?? undefined, ...(i.board ? { board: i.board } : {}) });
  }
  const summary = energySummary(hass, b, consumers, devices);
  const items = b.floors.flatMap((f) => f.furniture.map((i) => ({ f, i })));
  const bat = items.find(({ i }) => energyRole(i.type) === "home_battery");
  const devicePower = new Map(items.filter(({ i }) => ["inverter", "home_battery", "solar"].includes(energyRole(i.type) ?? "") && links.has(i.id)).flatMap(({ i }) => {
    const w = readPower(hass.states[links.get(i.id)!]);
    return w === null ? [] : [[i.id, w] as const];
  }));
  const flow = flowScene({ hass, b, consumers, summary, battery: bat ? { floorId: bat.f.id, x: bat.i.x, z: bat.i.z } : null, fieldPower: fieldPowers(hass, b, summary.solar), devicePower, named: null, floorId: null, roomId: null });
  return { b, flow };
}

/** The whole house as the app opens it: how far away the camera stands on each screen. */
interface View {
  w: number;
  h: number;
  radius: number;
}
const VIEWS: Record<string, View> = { phone: { w: 390, h: 764, radius: 60.33 }, fold: { w: 344, h: 802, radius: 71.79 }, "open fold": { w: 884, h: 1104, radius: 46.97 }, computer: { w: 1150, h: 900, radius: 32.07 } };
const LIB = { Group, Mesh, BufferGeometry, Float32BufferAttribute, ShaderMaterial, Vector2, Vector3, DoubleSide };

/** Where every cable lies on that picture. */
function onScreen({ b, flow }: { b: Building; flow: FlowScene }, { w, h, radius }: View) {
  const { theta, phi, target, fov } = { theta: -0.15, phi: 0.85, target: new Vector3(7.154, -0.36, 4.164), fov: 38 };
  const camera = new PerspectiveCamera(fov, w / h, 0.1, 400);
  camera.position.set(target.x + radius * Math.sin(phi) * Math.sin(theta), target.y + radius * Math.cos(phi), target.z + radius * Math.sin(phi) * Math.cos(theta));
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const pxPerMetre = h / (2 * Math.tan((fov * Math.PI) / 360) * radius);
  const floors = new Map(b.floors.map((floor) => {
    const group = new Group();
    group.position.y = floor.elevation;
    return [floor.id, { floor, group, o: 1 }];
  }));
  const out: { cable: string; floorId: string; line: CableLine }[] = [];
  for (const p of flow.pieces) {
    const one = new FlowCables(LIB);
    one.set([{ ...p, speed: 0, offset: 0 }]);
    one.step(0, 0, true, floors, { w, h, ratio: 1, pxPerMetre, theta, phi });
    floors.forEach((f) => f.group.updateMatrixWorld(true));
    for (const line of one.lines(camera, w, h)) out.push({ cable: p.cable, floorId: p.floorId, line });
    one.dispose();
  }
  return out;
}

/** The gaps between cables that run along each other for a while: what is free between their outer edges (px). */
function gaps(lines: ReturnType<typeof onScreen>) {
  const out: { between: string; gap: number; along: number }[] = [];
  for (const [i, p] of lines.entries())
    for (const q of lines.slice(i + 1)) {
      if (p.cable === q.cable || p.floorId !== q.floorId) continue;
      const [a, b] = [p.line, q.line];
      const la = Math.hypot(a.x1 - a.x0, a.y1 - a.y0);
      const lb = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
      if (la < 12 || lb < 12) continue;
      const u = [(a.x1 - a.x0) / la, (a.y1 - a.y0) / la] as const;
      const v = [(b.x1 - b.x0) / lb, (b.y1 - b.y0) / lb] as const;
      if (Math.abs(u[0] * v[1] - u[1] * v[0]) > 0.12) continue;
      const s = [[b.x0, b.y0], [b.x1, b.y1]].map(([x, y]) => (x! - a.x0) * u[0] + (y! - a.y0) * u[1]).sort((m, n) => m - n);
      const along = Math.min(la, s[1]!) - Math.max(0, s[0]!);
      if (along < 12) continue;
      const mid = (Math.min(la, s[1]!) + Math.max(0, s[0]!)) / 2;
      const [mx, my] = [a.x0 + u[0] * mid, a.y0 + u[1] * mid];
      const off = Math.abs((mx - b.x0) * v[1] - (my - b.y0) * v[0]);
      out.push({ between: [p.cable, q.cable].sort().join(" | "), gap: off - a.half - b.half, along });
    }
  return out.sort((x, y) => x.gap - y.gap);
}
/** The least that has to stay free between two cables (px). */
const LEAST = 3;

for (const name of ["boardsnight", "boardsevening", "boardsnoon"])
  test(`${name}: cables on one way leave a gap between their edges, on every screen`, () => {
    const home = sceneOf(name);
    for (const [what, view] of Object.entries(VIEWS)) {
      const found = gaps(onScreen(home, view));
      assert.ok(found.some((g) => g.between.startsWith("feed:")), `${what}: the feed runs beside another cable here`);
      const tight = found.filter((g) => g.gap < LEAST).map((g) => `${g.between}: ${g.gap.toFixed(1)} px over ${g.along.toFixed(0)} px`);
      assert.deepEqual(tight, [], what);
    }
  });

test("a feed is drawn after everything else, so that no edge cuts its light rim", () => {
  const { flow, b } = sceneOf("boardsnight");
  const one = new FlowCables(LIB);
  const ground = flow.pieces.filter((p) => p.floorId === b.floors[0]!.id).map((p) => ({ ...p, speed: 0, offset: 0 }));
  one.set(ground);
  const floor = new Group();
  one.step(0, 0, true, new Map([[b.floors[0]!.id, { floor: b.floors[0]!, group: floor, o: 1 }]]), { w: 390, h: 764, ratio: 1, pxPerMetre: 18, theta: 0, phi: 0.8 });
  const { geometry } = floor.getObjectByName("power-flow") as Mesh;
  const [index, mix, kind] = [geometry.getIndex()!, geometry.getAttribute("cMix"), geometry.getAttribute("cKind")];
  const order = Array.from({ length: index.count / 6 }, (_, q) => index.getX(q * 6)).map((v) => ({ feed: mix.getW(v) > 0, layer: kind.getZ(v) }));
  const first = order.findIndex((o) => o.feed);
  assert.ok(first > 0 && order.slice(first).every((o) => o.feed));
  const layers = order.slice(first).map((o) => o.layer);
  assert.deepEqual(layers, [...layers].sort((x, y) => y - x), "its dark line, its rim, its edge, its core");
  assert.equal(order.length, ground.filter((p) => !p.feed).length * 2 + ground.filter((p) => p.feed).length * 4);
});

test("two batteries carry the same dot, and the second one is no user", () => {
  const { flow } = sceneOf("atticevening");
  const dots = flow.points.filter((p) => p.kind === "dot");
  assert.equal(dots.length, 1);
  assert.equal(flow.points.filter((p) => p.kind === "source" && p.source === "battery").length, 1);
});

test("the sun's cable ends at the inverter and carries the sun's name where one sees it", () => {
  const { flow, b } = sceneOf("atticnoon");
  const inverter = b.floors.flatMap((f) => f.furniture).find((i) => energyRole(i.type) === "inverter")!;
  const ends = flow.pieces.filter((p) => p.cable.startsWith("solar")).flatMap((p) => [p.a, p.b]).map((q) => Math.hypot(q[0] - inverter.x, q[2] - inverter.z));
  assert.ok(Math.min(...ends) < 0.5, `${Math.min(...ends)}`);
  assert.ok(flow.points.some((p) => p.kind === "source" && p.source === "solar"));
});

test("equal things are counted, and kilowatts have one decimal everywhere", () => {
  assert.deepEqual([...numbered([{ id: "a", n: "Battery" }, { id: "b", n: "Meter" }, { id: "c", n: "Battery" }], (x) => x.n)], [["a", "Battery 1"], ["c", "Battery 2"], ["b", "Meter"]]);
  assert.deepEqual([999, 1000, 10_980, -2000].map((w) => formatPower({ language: "en" } as HomeAssistant, w)), ["999 W", "1.0 kW", "11.0 kW", "-2.0 kW"]);
});

test("a floor says that no power is measured on it only where none is seen, not beside the sun's cable", () => {
  const live = (name: string) => {
    const { b, flow } = sceneOf(name);
    return b.floors.map((f) => flow.live.includes(f.id));
  };
  assert.deepEqual(live("atticnight"), [true, false]);
  assert.deepEqual(live("atticnoon"), [true, true]);
  assert.deepEqual(live("evening"), [true, true]);
});

test("inverter, battery and car on a circuit: the board says the same whether the circuit names them or their room", () => {
  type Row = { name: string; watts: number };
  const board = (name: string, key: string) => sceneOf(name).flow.points.find((p) => p.kind === "board" && p.key === key) as unknown as { watts: number; from: Row[]; to: Row[] };
  const lines = (l: Row[]) => l.map((x) => `${x.name} ${x.watts}`);
  // at night the battery charges once
  for (const name of ["roomcircnight", "expcircnight", "feedsensor"]) {
    const garage = board(name, "board:sample_garage_board");
    assert.equal(garage.watts, name === "feedsensor" ? 10200 : 10100, `${name}: ${JSON.stringify(garage)}`);
    assert.deepEqual(garage.from.map((x) => x.name), ["Main board"], name);
  }
  for (const name of ["roomcirc", "expcirc"]) {
    const garage = board(name, "board:sample_garage_board");
    assert.deepEqual(lines(garage.from), ["Battery · Garage circuit 2300"], "no sun in the evening");
    assert.deepEqual(lines(garage.to), ["Main board 2300"], name);
  }
  assert.ok(sceneOf("roomcircnoon").flow.points.some((p) => p.kind === "source" && p.source === "solar"));
});

test("two batteries beside their inverter share one flat cable that meets the inverter's own, and every piece runs their way", () => {
  for (const [name, gives] of [["atticevening", true], ["atticnight", false]] as const) {
    const { b, flow } = sceneOf(name);
    const items = b.floors.flatMap((f) => f.furniture);
    const inv = items.find((i) => energyRole(i.type) === "inverter")!;
    const bus = flow.pieces.filter((p) => p.cable.startsWith("bus:"));
    assert.ok(bus.length >= 2, `${name}: ${bus.length} pieces`);
    for (const p of bus) assert.ok(Math.abs(p.a[0] - p.b[0]) < 0.01 || Math.abs(p.a[2] - p.b[2]) < 0.01, `${name}: square to the walls`);
    const near = (q: readonly number[], x: { x: number; z: number }) => Math.hypot(q[0]! - x.x, q[2]! - x.z) < 0.05;
    // where the inverter's cable passes between the two: no piece goes back beside it, which would draw an arrow's head
    const own = flow.pieces.filter((p) => p.cable === `inv:${inv.id}`);
    const inner = bus.map((p) => (gives ? p.b : p.a));
    for (const q of inner) assert.ok(own.some((p) => q[0] === p.a[0] && q[2]! >= Math.min(p.a[2], p.b[2]) && q[2]! <= Math.max(p.a[2], p.b[2])), `${name}: it meets the inverter's cable`);
    assert.equal(new Set(bus.flatMap((p) => [p.a[2], p.b[2]]).map((z) => z.toFixed(2))).size, 1, `${name}: flat`);
    for (const bat of items.filter((i) => energyRole(i.type) === "home_battery")) assert.equal(bus.filter((p) => near(gives ? p.a : p.b, bat)).length, 1, `${name}: ${bat.id}`);
  }
});
