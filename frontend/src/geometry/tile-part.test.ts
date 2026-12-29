import assert from "node:assert/strict";
import { test } from "node:test";
import type { Floor, Room, WallTiles } from "../model.ts";
import { newFloor } from "../model.ts";
import { insertCorner } from "./room-corners.ts";
import { tilePart, tilesAlong } from "./tile-part.ts";

const T: WallTiles = { w: 0.2, h: 0.1, color: "#ffffff", grout: "#888888" };

test("a limit at the wall's own end is none, and nothing left is no tiles", () => {
  assert.deepEqual(tilesAlong({ ...T, start: 1, end: 2 }, 0, 4, 4), T);
  assert.deepEqual(tilesAlong(T, 1, 9, 4), { ...T, start: 1 });
  assert.equal(tilesAlong(T, 2, 2, 4), null);
  assert.equal(tilePart({ ...T, start: 3 }, 0, 2), null);
});

test("a new corner leaves the tiles where they are: each piece of the wall has its own part", () => {
  const room: Room = { id: "r", name: "r", area_id: null, points: [[0, 0], [4, 0], [4, 3], [0, 3]], floor_material: "wood", wall_tiles: [{ ...T, start: 1, end: 3 }, T] };
  const floor: Floor = { ...newFloor("f", "Floor", 0), rooms: [room], openings: [] };
  insertCorner(floor, "r", 0, [1.5, 0]);
  assert.deepEqual(floor.rooms[0].wall_tiles, [{ ...T, start: 1 }, { ...T, end: 1.5 }, T]);
  insertCorner(floor, "r", 0, [0.5, 0]);
  assert.deepEqual(floor.rooms[0].wall_tiles, [null, { ...T, start: 0.5 }, { ...T, end: 1.5 }, T]);
});
