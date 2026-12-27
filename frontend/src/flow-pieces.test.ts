// What of the power's cables a picture shows (#871): the whole house, one floor, one room.

import assert from "node:assert/strict";
import { test } from "node:test";
import type { FlowSegment } from "./energy-routes.ts";
import { dressCables } from "./flow-pieces.ts";
import { emptyBuilding, newFloor, type Building, type Room } from "./model.ts";

const room = (id: string, x0: number, z0: number, x1: number, z1: number): Room => ({ id, name: id, area_id: null, points: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] }) as Room;
const home = (): Building => {
  const b = emptyBuilding();
  b.floors = [{ ...newFloor("g", "Ground", 0), rooms: [room("hall", 0, 0, 4, 4), room("kitchen", 4, 0, 8, 4)] }, { ...newFloor("u", "Upper", 2.8), rooms: [room("bed", 0, 0, 4, 4)] }];
  return b;
};
const mix = { solar: 0, battery: 0, grid: 1 };
type V3 = [number, number, number];
const piece = (cable: string, a: V3, b: V3, power: number, more: Partial<FlowSegment> = {}): FlowSegment => ({ floorId: "g", a, b, dist: 0, power, kind: "tree", mix, cable, oa: [0, 0], ob: [0, 0], ...more }) as FlowSegment;
const whole = { floorId: null, roomId: null };

test("a cable that carries nothing is not there: a few watts of the grid are nothing, those of a user are", () => {
  const { pieces } = dressCables(home(), [piece("grid", [0, 0, -3], [0, 0, 0], 12, { key: "grid" }), piece("solar:a", [0, 0, 0], [1, 0, 0], 0, { key: "solar:a" }), piece("tree:a", [0, 0, 0], [3, 0, 0], 12)], whole);
  assert.deepEqual(pieces.map((p) => p.cable), ["tree:a"]);
});

test("floors pulled apart: a cable up the wall stays whole, a run along the floor gets a piece that goes down", () => {
  const up = piece("tree:a", [0, 2.7, 0], [2, 2.7, 0], 500, { floorId: "g" });
  const on = piece("tree:a", [2, 0.03, 0], [3, 0.03, 0], 500, { floorId: "u" });
  const { pieces } = dressCables(home(), [up, on], whole);
  assert.equal(pieces.length, 3);
  // the runs themselves stay level
  assert.ok(pieces.slice(0, 2).every((p) => !p.ja && !p.jb));
  const riser = pieces[2]!;
  assert.deepEqual([riser.a[0], riser.b[0], riser.floorId, riser.ja], [2, 2, "u", { floorId: "g", y: 2.7 }]);
  const wall = dressCables(home(), [up, piece("tree:a", [2, 0, 0], [2, 1, 0], 500, { floorId: "u" })], whole).pieces;
  assert.equal(wall.length, 2);
  assert.deepEqual(wall[1]!.ja, { floorId: "g", y: 2.7 });
});

test("an open floor shows its own cables; what goes up from it fades", () => {
  const { pieces } = dressCables(home(), [piece("tree:a", [2, 0, 0], [2, 2.7, 0], 500), piece("tree:a", [2, 0.03, 0], [3, 0.03, 0], 500, { floorId: "u" })], { floorId: "g", roomId: null });
  assert.equal(pieces.length, 1);
  assert.deepEqual([pieces[0]!.sb, pieces[0]!.jb], [0, undefined]);
});

test("an open room: its cables end a little outside of it, and there is a point that says where they lead", () => {
  const { pieces, exits } = dressCables(home(), [piece("tree:a", [6, 0, 2], [1, 0, 2], 500, { to: ["lamp"] })], { floorId: "g", roomId: "kitchen" });
  assert.equal(pieces.length, 2);
  assert.deepEqual([pieces[0]!.b[0], pieces[0]!.sb ?? 1], [4, 1]);
  assert.ok(Math.abs(pieces[1]!.b[0] - 2.9) < 1e-6);
  assert.deepEqual([pieces[1]!.sa, Math.round((pieces[1]!.sb ?? 1) * 100)], [1, 0]);
  assert.deepEqual(exits.map((e) => ({ at: e.at[0], into: e.into, to: e.to })), [{ at: 4, into: false, to: ["lamp"] }]);
  // the same cable the other way round comes in there
  assert.equal(dressCables(home(), [piece("tree:a", [1, 0, 2], [6, 0, 2], 500)], { floorId: "g", roomId: "kitchen" }).exits[0]!.into, true);
});
