import test from "node:test";
import assert from "node:assert/strict";
import { FLOOR_DEPTH, NEAR_PLANE, nearPlane } from "./depth.ts";
import { LIFT } from "./lighting.ts";

/** The smallest step in depth `z` m away with a buffer of `bits` (the far plane hardly counts). */
const step = (z: number, near: number, bits: number) => (z * z) / (near * 2 ** bits);

test("a phone's camera, 74 m from the house, tells the lawn from the ground 2 cm under it (#852)", () => {
  assert.ok(step(74, nearPlane(74), 16) < 0.01, "even with the smallest buffer a phone has");
  assert.ok(step(74, NEAR_PLANE, 16) > 0.5, "as it was");
});

test("in a room nothing changes: what stands close to the camera stays whole", () => {
  for (const r of [0.5, 3, 8, 12]) assert.equal(nearPlane(r), NEAR_PLANE);
  // never more than a small part of the way to the house
  for (let r = 1; r < 300; r += 7) assert.ok(nearPlane(r) <= Math.max(NEAR_PLANE, r * 0.15));
});

test("a rug covers its floor from far and at a low angle: the pattern, the shade and the light are not drawn through it (#869)", () => {
  const RUG = 0.012;
  // what a material's depth is moved by at `z` m, seen `angle` degrees above the floor, on a screen of 900 px (35 degrees high)
  const moved = (p: { polygonOffsetFactor: number; polygonOffsetUnits: number }, z: number, angle: number) => {
    const px = (z * 2 * Math.tan((17.5 * Math.PI) / 180)) / 900;
    return p.polygonOffsetFactor * (px / Math.tan((angle * Math.PI) / 180)) + p.polygonOffsetUnits * step(z, nearPlane(z), 24);
  };
  for (const z of [4, 8, 12, 22, 43]) for (const angle of [15, 30, 60]) {
    // the rug is in the walls' mesh, moved like the floor; along the line of sight it lies this far before the floor
    const before = RUG / Math.sin((angle * Math.PI) / 180) + moved(FLOOR_DEPTH.floor, z, angle);
    for (const k of ["floor", "pattern", "shadow"] as const) assert.ok(moved(FLOOR_DEPTH.floor, z, angle) - moved(FLOOR_DEPTH[k], z, angle) < before - moved(FLOOR_DEPTH.floor, z, angle), `${k} at ${z} m, ${angle} degrees`);
  }
  // each layer still comes before the one under it
  const u = (k: keyof typeof FLOOR_DEPTH) => FLOOR_DEPTH[k].polygonOffsetUnits;
  assert.ok(u("floor") > u("pattern") && u("pattern") > u("shadow") && u("shadow") > u("glow"));
  assert.ok(LIFT > 0.015 + 0.002, "the light lies over a rug and a bath mat, not in their surface");
});
