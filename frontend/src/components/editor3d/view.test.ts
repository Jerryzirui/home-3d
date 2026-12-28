import assert from "node:assert/strict";
import { test } from "node:test";
import { makeEditor, square } from "../editor-harness.ts";
import { spotOf } from "./view.ts";

test("where a chosen thing stands: an item, a room, a door in its wall", async () => {
  const ed = (await makeEditor([square("r", 0, 0, 8, 6)], [{ id: "a", type: "sofa", x: 2, z: 3, rotation: 0, w: 2, d: 0.9, h: 0.8, variant: null }])) as any;
  const floor = { ...ed.floor, openings: [{ id: "d", type: "door", room_id: "r", edge: 0, offset: 2, width: 0.9, height: 2, sill: 0 }] };
  assert.deepEqual(spotOf(floor, "a"), [2, 3]);
  assert.deepEqual(spotOf(floor, "r"), [4, 3]);
  const [p, q] = floor.rooms[0].points;
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  assert.deepEqual(spotOf(floor, "d"), [p[0] + ((q[0] - p[0]) * 2) / len, p[1] + ((q[1] - p[1]) * 2) / len]);
  assert.equal(spotOf(floor, "gone"), null);
});
