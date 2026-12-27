// A car charger that hangs on a wall (#885): its cable goes up to it, its name stands there, and what is asked for is
// shown where it hangs, not under it or over it.

import assert from "node:assert/strict";
import { test } from "node:test";
import { flowPlan, type FlowInput } from "./energy-routes.ts";
import { emptyBuilding, newFloor, type Building, type Furniture, type Room } from "./model.ts";
import { mountBase } from "./packs.ts";
import { searchIndex } from "./search.ts";
import type { HomeAssistant } from "./types.ts";

const item = (id: string, type: string, x: number, z: number, more: Partial<Furniture> = {}): Furniture => ({ id, type, x, z, rotation: 0, w: 0.3, d: 0.15, h: 0.44, variant: null, ...more });
function home(more: Partial<Furniture> = {}): Building {
  const b = emptyBuilding();
  b.floors = [{ ...newFloor("g", "Ground", 0), rooms: [{ id: "r", name: "Garage", area_id: null, points: [[0, 0], [6, 0], [6, 4], [0, 4]] } as Room] }];
  b.floors[0]!.furniture = [item("main", "meter", 0.5, 0.2), item("box", "wallbox", 5, 0.2, { entity: "sensor.box", power: "sensor.box", ...more })];
  return b;
}
const run = (b: Building, y?: number, power = 7000) =>
  flowPlan({ building: b, consumers: [{ id: "sensor.box", powerEntity: "sensor.box", floorId: "g", x: 5, z: 0.2, power, wallbox: true, y }], summary: { grid: power, solar: null, battery: null, soc: null, tariff: null, consumption: null } } as FlowInput)!.segments;

test("the cable of a charger on the wall goes up to it, and ends there", () => {
  const up = run(home(), 0.75).filter((s) => Math.abs(s.b[1] - s.a[1]) > 0.1 && Math.abs(s.a[0] - 5) < 0.01);
  assert.equal(up.length, 1);
  assert.deepEqual(up[0]!.b, [5, 0.75, 0.2]);
  assert.equal(up[0]!.power, 7000);
});

test("one that stands on the floor is met at its foot", () => {
  assert.ok(run(home(), 0).every((s) => !(Math.abs(s.a[0] - 5) < 0.01 && s.b[1] > 0.1)));
});

test("the lowest point: where it was hung, else where the item is drawn", () => {
  const b = home();
  const f = b.floors[0]!;
  assert.equal(mountBase(f, f.furniture[1]!), 1);
  assert.equal(mountBase(f, item("t", "table", 1, 1)), 0);
});

test("looked for, it is shown at its own middle", () => {
  const hass = { language: "en", entities: {}, states: { "sensor.box": { entity_id: "sensor.box", state: "0", attributes: { device_class: "power" } } } } as unknown as HomeAssistant;
  const at = searchIndex(hass, home()).find((x) => x.entity === "sensor.box")!;
  assert.ok(Math.abs(at.y - 1.22) < 0.001, String(at.y));
});
