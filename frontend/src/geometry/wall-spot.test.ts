// Where a thing for a wall hangs, and its copy (#917).
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Floor, Furniture } from "../model.ts";
import { besideOnWall, hangInView, nearestSide, onFace, poseOn, sidesOf, wallOf } from "./wall-spot.ts";

const floor = (furniture: unknown[] = [], openings: unknown[] = []) => ({ rooms: [{ id: "a", points: [[0, 0], [5, 0], [5, 4], [0, 4]] }, { id: "b", points: [[5, 0], [9, 0], [9, 4], [5, 4]] }], furniture, openings, height: 2.5, placements: [] }) as unknown as Floor;
const picture = (id: string, x: number, more = {}) => ({ id, type: "picture", x, z: 0.015, rotation: 0, w: 1, d: 0.03, h: 0.8, mount_y: 1.2, variant: null, ...more }) as unknown as Furniture;
const y = (f: Furniture) => f.mount_y ?? 0;

test("flush with the face of its wall, turned to the room; on the outer face turned away from it", () => {
  const sides = sidesOf(floor(), 0.12);
  const { side, s } = nearestSide(sides, [2, 0.4])!;
  assert.deepEqual([side.roomId, side.edge, s], ["a", 0, 2]);
  const { x, z, rotation } = poseOn(side, { w: 1, d: 0.1 }, 0.2);
  assert.deepEqual([x, z, rotation], [0.5, 0.05, 0], "held at the wall's end");
  const out = poseOn(sidesOf(floor(), 0.12, 0.24).find((q) => q.out && q.roomId === "a" && q.edge === 0)!, { w: 1, d: 0.1 }, 2);
  assert.deepEqual([out.x, out.z, out.rotation], [2, -0.29, 180]);
  // a wall between two rooms: half of it stands in each
  const mid = poseOn(sides.find((q) => q.roomId === "b" && q.edge === 3)!, { w: 1, d: 0.1 }, 2);
  assert.deepEqual([mid.x, mid.z, mid.rotation], [5.11, 2, 270]);
  assert.equal(wallOf(sides, { ...mid, w: 1, d: 0.1 })?.side.roomId, "b");
  assert.equal(wallOf(sides, { x: 2, z: 2, w: 1, d: 0.1, rotation: 0 }), null);
});

test("a pointer level with the eye meets the wall", () => {
  const [side] = sidesOf(floor(), 0.12);
  const at = onFace(side, [2, 1.6, 3], [0, -0.1, -1])!;
  assert.deepEqual([at.s, at.y, at.t].map((v) => Math.round(v * 100) / 100), [2, 1.3, 3]);
  assert.equal(onFace(side, [2, 1.6, 3], [0, 0, 1]), null);
});

test("a copy hangs beside the first one, past what hangs there and past a window", () => {
  const f = picture("p", 1);
  const x = (all: unknown[], openings: unknown[] = []) => besideOnWall(floor(all, openings), f, { wall_interior: 0.12, wall_exterior: 0.24 }, y)?.x ?? null;
  assert.equal(x([f]), 2.05);
  assert.equal(x([f, picture("q", 2.1)]), 3.15);
  assert.equal(x([f, picture("low", 2.1, { mount_y: 0.1 })]), 2.05, "what hangs lower is not in its way");
  assert.equal(x([f], [{ id: "w", room_id: "a", edge: 0, offset: 2.2, width: 1, type: "window", sill: 1, height: 1 }]), 3.25);
  assert.equal(x([f], [{ id: "w", room_id: "a", edge: 0, offset: 3, width: 4, type: "window", sill: 1, height: 1 }]), 0.015, "its wall is full: round the corner");
});

test("a tapped card for a wall hangs on a free wall that looks at who looks, never outside (#917)", () => {
  const f = picture("p", 0);
  const at = (from: [number, number], eye: [number, number], all: unknown[] = [], openings: unknown[] = [], more = {}) => {
    const p = hangInView(floor(all, openings), { ...f, ...more } as Furniture, { wall_interior: 0.12, wall_exterior: 0.24 }, y, from, from[0] < 5 ? "a" : "b", eye);
    return p && [p.roomId, p.edge, p.x, p.z];
  };
  assert.deepEqual(at([2, 2], [2, 9]), ["a", 0, 2, 0.015], "looked at from the south: the north wall");
  assert.deepEqual(at([2, 2], [2, -9]), ["a", 2, 2, 3.985], "and from the north the south one");
  // the look goes through the wall to a point behind it: the room before it
  assert.deepEqual(at([2, -2], [2, 4]), ["a", 0, 2, 0.015]);
  // beside what hangs there, and over no window; a full wall is left for the next one
  assert.deepEqual(at([2, 2], [2, 9], [picture("tv", 2)])?.slice(0, 2), ["a", 0]);
  assert.ok(Math.abs(at([2, 2], [2, 9], [picture("tv", 2)])![2] as number - 2) >= 1);
  assert.notEqual(at([2, 2], [2, 9], [], [{ id: "w", room_id: "a", edge: 0, offset: 2.5, width: 4.6, type: "window", sill: 1, height: 1 }])![1], 0);
  // the picture shows the right part of the wall: there, whole
  const whole = hangInView(floor([picture("tv", 2)]), f, { wall_interior: 0.12, wall_exterior: 0.24 }, y, [2, 2], "a", [2, 9], (p) => (p.x - 0.5 > 1.4 ? 2 : p.x > 1.4 ? 1 : 0))!;
  assert.deepEqual([whole.edge, whole.x], [0, 3.05]);
  // a lamp for outdoors goes on the outer face that is seen
  assert.deepEqual(at([2, 2], [2, 9], [], [], { type: "lamp_outdoor" }), ["a", 2, 2, 4.255]);
});
