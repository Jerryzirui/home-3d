import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec2 } from "../../model.ts";
import { clearTheta } from "./look.ts";

const room: Vec2[] = [[0, 0], [4, 0], [4, 3], [0, 3]];
const walls = room.map((p, i) => [p, room[(i + 1) % 4]] as const);

test("the camera keeps its side where no wall is before the place, and turns as little as it must where one is", () => {
  assert.equal(clearTheta(walls, [2, 1.5], 0.3), 0.3);
  // theta 0 looks from +z: something at the wall z = 3 has that wall before it
  const t = clearTheta(walls, [2, 2.7], 0);
  assert.ok(Math.cos(t) <= 0.01 && Math.abs(t) <= Math.PI / 2 + 0.01, String(t));
  // in a corner only the inside of the room is left
  const c = clearTheta(walls, [3.7, 2.7], 0.4);
  assert.ok(Math.sin(c) < 0 && Math.cos(c) < 0, String(c));
});
