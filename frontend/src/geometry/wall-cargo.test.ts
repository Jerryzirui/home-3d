// What a pulled wall takes along (#908).
import assert from "node:assert/strict";
import { test } from "node:test";
import { newFloor, type Floor, type Furniture, type Opening, type Placement, type Room } from "../model.ts";
import { applyWallStep, pullWall, type WallPull } from "./move-wall.ts";

const box = (id: string, x0: number, z0: number, x1: number, z1: number): Room => ({ id, name: id, area_id: null, points: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], floor_material: "wood" }) as Room;
const item = (id: string, type: string, x: number, z: number, rotation: number, w: number, d: number, h: number, more = {}): Furniture => ({ id, type, x, z, rotation, w, d, h, variant: null, ...more }) as unknown as Furniture;
const pin = (entity_id: string, x: number, z: number, more = {}): Placement => ({ entity_id, x, z, y: null, ...more }) as Placement;
const home = (rooms: Room[], furniture: Furniture[] = [], placements: Placement[] = [], openings: Opening[] = []): Floor => ({ ...newFloor("f", "F", 0), rooms, furniture, placements, openings });
/** The floor after wall `edge` of `room` went (dx, dz). */
function pulled(f: Floor, room: string, edge: number, dx: number, dz = 0): { next: Floor; pull: WallPull; x: (id: string) => number; z: (id: string) => number } {
  const pull = pullWall(f, room, edge)!;
  const next = structuredClone(f);
  applyWallStep(next, pull.step(dx * pull.normal[0] + dz * pull.normal[1])!);
  const of = (id: string) => (next.furniture.find((m) => m.id === id) ?? next.placements.find((p) => p.entity_id === id))!;
  return { next, pull, x: (id) => of(id).x, z: (id) => of(id).z };
}
// a wall at x = 4 between two rooms, 12 cm thick; a piece with its back to it looks along -x (90°) in a, along +x (-90°) in b
const two = () => [box("a", 0, 0, 4, 4), box("b", 4, 0, 8, 4)];

test("what stands against the wall goes along on both sides, with what stands on it and hangs above it", () => {
  const f = home(
    two(),
    [
      item("board", "sideboard", 3.72, 2, 90, 1.6, 0.4, 0.7),
      item("tv", "tv", 3.75, 2, 90, 1.2, 0.08, 0.7, { mount_y: 0.72 }),
      item("bed", "bed", 5.08, 2, -90, 1.6, 2, 0.5),
      item("table", "table", 2, 2, 0, 1, 1, 0.75),
    ],
    [pin("switch.wall", 3.9, 1), pin("light.middle", 2, 2)],
  );
  const kept = structuredClone(f);
  const { x, next } = pulled(f, "a", 1, 0.5);
  assert.equal(x("board"), 4.22);
  assert.equal(x("tv"), 4.25, "the TV on the board");
  assert.equal(x("bed"), 5.58, "the bed in the next room");
  assert.equal(x("switch.wall"), 4.4);
  assert.equal(x("table"), 2, "the table in the middle stays");
  assert.equal(x("light.middle"), 2);
  assert.deepEqual(next.rooms.map((r) => r.points[1][0]), [4.5, 8]);
  assert.deepEqual(f, kept, "the plan before is untouched");
});

test("a bowl on the coffee table goes with the table, not with the corner sofa whose box is round both", () => {
  const f = home(two(), [item("sofa", "sofa", 2.74, 2, 90, 2.4, 2.4, 0.85), item("table", "table", 2, 2, 0, 0.8, 0.8, 0.4), item("bowl", "decor_vase", 2, 2, 0, 0.2, 0.2, 0.2, { mount_y: 0.4 })]);
  const { x } = pulled(f, "a", 1, -0.8);
  assert.equal(x("sofa"), 1.94);
  assert.equal(x("table"), 2);
  assert.equal(x("bowl"), 2);
});

test("what is in the way is pushed as far as it must, and comes back within the same pull", () => {
  const f = home(two(), [item("table", "table", 2.5, 2, 0, 1, 1, 0.75), item("bowl", "decor_vase", 2.5, 2, 0, 0.2, 0.2, 0.2, { mount_y: 0.75 })]);
  // its side is at 3, the wall's face at 3.94
  assert.equal(pulled(f, "a", 1, -0.5).x("table"), 2.5);
  const { x } = pulled(f, "a", 1, -1.2);
  assert.ok(Math.abs(x("table") - 2.24) < 0.002, String(x("table")));
  assert.equal(x("bowl"), x("table"));
});

test("a locked piece, a staircase and a piece in a row along another wall stay", () => {
  const f = home(two(), [
    item("safe", "sideboard", 3.72, 1, 90, 0.6, 0.4, 0.7, { locked: true }),
    item("up", "stairs", 3.4, 3, 90, 0.9, 1, 2.5),
    // a kitchen along the wall z = 0: the last cabinet only ends at the pulled wall
    item("k1", "kitchen", 3.03, 0.3, 0, 0.6, 0.6, 0.9),
    item("k2", "kitchen", 3.63, 0.3, 0, 0.6, 0.6, 0.9),
  ]);
  const { x } = pulled(f, "a", 1, 0.5);
  assert.deepEqual(["safe", "up", "k1", "k2"].map(x), [3.72, 3.4, 3.03, 3.63]);
});

test("a plant alone in the corner goes with the wall, though its back looks elsewhere", () => {
  assert.equal(pulled(home(two(), [item("plant", "plant", 3.7, 0.3, 0, 0.4, 0.4, 1)]), "a", 1, 0.5).x("plant"), 4.2);
});

test("an outer wall takes the lamp outside along; things in a room that is not the wall's stay", () => {
  // the outer wall z = 0 of a; b is another room whose own wall stays
  const f = home(two(), [item("bench", "bench", 2, -0.5, 180, 1.2, 0.4, 0.5), item("shelf", "shelf", 6, 0.2, 0, 1, 0.3, 2)], [pin("light.porch", 1, -0.3, { mount: "wall" })]);
  const { z } = pulled(f, "a", 0, 0, -0.5);
  assert.equal(z("light.porch"), -0.8);
  assert.equal(z("bench"), -1);
  assert.equal(z("shelf"), 0.2);
});

test("an L-shaped room and a room at an angle: the wall goes straight, its things with it", () => {
  const l = { ...box("l", 0, 0, 1, 1), points: [[0, 0], [5, 0], [5, 2], [2, 2], [2, 5], [0, 5]] } as Room;
  // the inner wall x = 2 from z = 5 to z = 2, room on its left
  const { next, x } = pulled(home([l], [item("desk", "desk", 1.65, 3.5, 90, 1.2, 0.7, 0.75), item("sofa", "sofa", 4, 1.5, 180, 1.6, 0.9, 0.8)]), "l", 3, 0.4);
  assert.deepEqual(next.rooms[0].points, [[0, 0], [5, 0], [5, 2], [2.4, 2], [2.4, 5], [0, 5]]);
  assert.equal(x("desk"), 2.05);
  assert.equal(x("sofa"), 4);
  const c = Math.SQRT1_2;
  const turn = ([px, pz]: number[]): [number, number] => [c * (px - pz), c * (px + pz)];
  const slant = { ...box("s", 0, 0, 4, 3), points: [[0, 0], [4, 0], [4, 3], [0, 3]].map(turn) } as Room;
  const [dx, dz] = turn([3.8, 1.5]);
  const f = home([slant], [item("chest", "sideboard", dx, dz, 135, 1, 0.4, 0.7)]);
  const pull = pullWall(f, "s", 1)!;
  const out = structuredClone(f);
  applyWallStep(out, pull.step(pull.normal[0] * c > 0 ? 0.5 : -0.5)!);
  const [gx, gz] = [out.furniture[0].x - dx, out.furniture[0].z - dz];
  assert.ok(Math.abs(gx - 0.5 * c) < 0.002 && Math.abs(gz - 0.5 * c) < 0.002, `${gx} ${gz}`);
  const [p, q] = [out.rooms[0].points[0], out.rooms[0].points[1]];
  assert.ok(Math.abs(Math.hypot(q[0] - p[0], q[1] - p[1]) - 4.5) < 0.003);
});
