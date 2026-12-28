// The bar and the ring at an item (#911) and the colours for walls and floors (#913): their pure parts, and the bottom bar.

import assert from "node:assert/strict";
import { test } from "node:test";
import { nothing } from "lit";
import type { Floor, Room } from "../../model.ts";
import { makeEditor, square } from "../editor-harness.ts";
import { ringPoints, turnStop, turnThings } from "./bar.ts";
import { paintRoom } from "./paint.ts";

test("the ring stops at each quarter turn, between them every 15 degrees, freely at each degree", () => {
  assert.deepEqual([80, 101, 60, 38, -5, 355, 185].map((d) => turnStop(d, false)), [90, 90, 60, 45, 0, 0, 180]);
  assert.deepEqual([80.4, -5, 361].map((d) => turnStop(d, true)), [80, 355, 1]);
});

test("one thing turns on the spot, several about their middle", () => {
  const floor = { furniture: [{ id: "a", x: 1.234, z: 1, rotation: 0 }, { id: "b", x: 3, z: 1, rotation: 90 }, { id: "c", x: 9, z: 9, rotation: 5 }], placements: [{ entity_id: "light.x", x: 2, z: 2 }] } as unknown as Floor;
  turnThings(floor, "furniture", ["a"], [1.234, 1], 90);
  assert.deepEqual([floor.furniture[0].x, floor.furniture[0].z, floor.furniture[0].rotation], [1.234, 1, 90]);
  Object.assign(floor.furniture[0], { x: 1, rotation: 0 });
  turnThings(floor, "furniture", ["a", "b"], [2, 1], 90);
  assert.deepEqual(floor.furniture.map((f) => [f.x, f.z, f.rotation]), [[2, 0, 90], [2, 2, 180], [9, 9, 5]]);
  turnThings(floor, "device", ["light.x"], [2, 2], -90);
  assert.equal(floor.placements[0].rotation, 270);
});

test("the ring's knob stands in front of the item, as the plan's handle does", () => {
  const near = (p: readonly number[], q: number[]) => assert.ok(p.every((v, i) => Math.abs(v - q[i]) < 1e-9), `${p}`);
  near(ringPoints([5, 5], 2, 0, 0)[0], [5, 0, 7]);
  near(ringPoints([5, 5], 2, 90, 1)[0], [3, 1, 5]);
});

test("paint: a room's walls lose their own colours, a new floor loses the old one's colour, the same again is no change", () => {
  const room = { floor_material: "wood", floor_color: "#111111", wall_colors: [null, "#222222"] } as unknown as Room;
  assert.equal(paintRoom(room, { wall: "#c9785a" }), true);
  assert.equal(room.wall_color, "#c9785a");
  assert.equal("wall_colors" in room, false);
  assert.equal(paintRoom(room, { wall: "#c9785a" }), false);
  assert.equal(paintRoom(room, { material: "oak" }), true);
  assert.deepEqual([room.floor_material, room.floor_color], ["oak", undefined]);
  paintRoom(room, { floor: "#333333" });
  assert.deepEqual([room.floor_material, room.floor_color], ["oak", "#333333"]);
  paintRoom(room, { floor: null });
  paintRoom(room, { wall: null });
  assert.equal("floor_color" in room || "wall_color" in room, false);
  // tiles (#923) lie on every wall and leave its colour alone
  const tiled = { wall_color: "#c9785a", points: [[0, 0], [1, 0], [1, 1]] } as unknown as Room;
  const tiles = { height: 1.2, w: 0.2, h: 0.1, color: "#ffffff", grout: "#999999" };
  assert.equal(paintRoom(tiled, { tiles }), true);
  assert.deepEqual([tiled.wall_tiles, tiled.wall_color], [[tiles, tiles, tiles], "#c9785a"]);
  assert.equal(paintRoom(tiled, { tiles }), false);
  assert.equal(paintRoom(tiled, { tiles: null }), true);
  assert.equal("wall_tiles" in tiled, false);
});

test("the bar at the bottom of the 3D view shows no second time beside the one at the item", async () => {
  const el = await makeEditor([square("r", 0, 0, 8, 6)], [{ id: "s", type: "sofa", x: 2, z: 2, rotation: 0, w: 2, d: 1, h: 0.8 } as never]);
  el.selectItem("furniture", "s");
  el._split = el._solo3d = true;
  assert.equal(el.render3dBar(), nothing);
  el._solo3d = false;
  assert.equal(el.render3dBar(), nothing);
  el.setTool("energy");
  el.selectItem("furniture", "s");
  assert.ok(JSON.stringify(el.render3dBar()).includes("45°"), "the energy tool keeps its bar");
});
