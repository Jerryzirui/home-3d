import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { BufferGeometry } from "three";
import type { Floor, Opening, Room, WallTiles } from "../model.ts";
import { newFloor } from "../model.ts";
import { buildFloorGeometry } from "./build.ts";
import { hasWallColours, setWallTints, WALL_TINT } from "./palette.ts";
import { jointMaterial } from "./tile-joints.ts";
import { tilesOf } from "./wall-tiles.ts";

afterEach(() => void setWallTints(false));

const TILES: WallTiles = { height: 1.2, w: 0.2, h: 0.1, color: "#ff2222", grout: "#2222ff" };
const room = (id: string, x0: number, x1: number, extra: Partial<Room> = {}): Room => ({ id, name: id, area_id: null, points: [[x0, 0], [x1, 0], [x1, 4], [x0, 4]], floor_material: "wood", ...extra });
const floorOf = (rooms: Room[], openings: Opening[] = []): Floor => ({ ...newFloor("f", "Floor", 0), rooms, openings });
const build = (f: Floor) => buildFloorGeometry(f, 0.24, 0.12);

/** Every triangle: its corners and the first one's colour. */
function triangles(g: BufferGeometry): { p: number[][]; c: number[]; area: number }[] {
  const p = g.getAttribute("position");
  const c = g.getAttribute("color");
  return Array.from({ length: p.count / 3 }, (_, t) => {
    const q = [0, 1, 2].map((k) => [p.getX(t * 3 + k), p.getY(t * 3 + k), p.getZ(t * 3 + k)]);
    const [u, v] = [1, 2].map((k) => q[k].map((x, i) => x - q[0][i]));
    const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    return { p: q, c: [c.getX(t * 3), c.getY(t * 3), c.getZ(t * 3)], area };
  });
}
const area = (list: { area: number }[]) => list.reduce((n, t) => n + t.area, 0);
const red = (t: { c: number[] }) => t.c[0] > WALL_TINT && t.c[0] % WALL_TINT > 3 * (t.c[2] % WALL_TINT);

test("a plan without tiles builds what it built, with no joints", () => {
  setWallTints(true);
  assert.equal(build(floorOf([room("a", 0, 4)])).tileJoints, undefined);
  assert.equal(build(floorOf([room("a", 0, 4, { wall_tiles: [null, null, null, null] })])).tileJoints, undefined);
});

test("tiles colour their wall only, on the room's side, up to their height", () => {
  setWallTints(true);
  const f = floorOf([room("a", 0, 4, { wall_tiles: [TILES, null, null, null] }), room("b", 4, 8)]);
  const geo = build(f);
  const laid = triangles(geo.walls).filter(red);
  assert.ok(laid.length > 0);
  for (const t of laid) for (const [x, y, z] of t.p) {
    assert.ok(y <= 1.2 + 1e-6, `not above: ${y}`);
    assert.ok(x > -0.3 && x < 4.3 && z > -0.01 && z < 0.2, `on wall 1 inside: ${x} ${z}`);
  }
  // 4 m long, from the foot of the wall 20 cm under the floor up to 1.2 m
  assert.ok(Math.abs(area(laid) - 4 * 1.4) < 0.1, String(area(laid)));
  assert.ok(Math.abs(area(triangles(geo.tileJoints!)) - area(laid)) < 1e-6, "the joints lie on the tiles");
  // the wall as a whole did not grow or shrink
  assert.ok(Math.abs(area(triangles(geo.walls)) - area(triangles(build(floorOf([room("a", 0, 4), room("b", 4, 8)])).walls))) < 1e-4);
});

test("tiles stand beside, under and over an opening, not in its reveals", () => {
  setWallTints(true);
  const window = { id: "w", room_id: "a", edge: 0, offset: 2, width: 1, type: "window", sill: 0.9, height: 1.2, hinge: "left", leaves: 1, swing: "in", cover: null, contact: null, contact2: null, tilt: null } as unknown as Opening;
  const full = [{ ...TILES, height: null }, null, null, null];
  const whole = area(triangles(build(floorOf([room("a", 0, 4, { wall_tiles: full })])).walls).filter(red));
  const holed = area(triangles(build(floorOf([room("a", 0, 4, { wall_tiles: full })], [window])).walls).filter(red));
  assert.ok(Math.abs(whole - holed - 1.2) < 0.02, `${whole} ${holed}`);
});

test("the joints' grid is measured along the wall from the room's corner and up from the floor", () => {
  const g = build(floorOf([room("a", 0, 4, { wall_tiles: [null, TILES, null, null] })])).tileJoints!;
  const [p, uv, tile] = ["position", "uv", "tile"].map((n) => g.getAttribute(n));
  for (let i = 0; i < p.count; i++) {
    assert.ok(Math.abs(uv.getX(i) - p.getZ(i)) < 1e-5, "wall 2 runs along z");
    assert.ok(Math.abs(uv.getY(i) - p.getY(i)) < 1e-5);
    assert.deepEqual([tile.getX(i), tile.getY(i)].map((v) => Math.round(v * 1000) / 1000), [0.2, 0.1]);
  }
});

test("the same triangles with and without the looks' own colours: a style can fade into the next", () => {
  const f = floorOf([room("a", 0, 4, { wall_tiles: [TILES, TILES, TILES, TILES] })]);
  setWallTints(false);
  const plain = build(f);
  assert.ok(triangles(plain.walls).filter(red).length > 0, "the tiles keep their colour in every look (#927)");
  setWallTints(true);
  const own = build(f);
  assert.deepEqual([...plain.walls.getAttribute("position").array], [...own.walls.getAttribute("position").array]);
  assert.deepEqual([...plain.tileJoints!.getAttribute("position").array], [...own.tileJoints!.getAttribute("position").array]);
});

test("tiles count as wall colours; sizes nothing can be laid with are no tiles", () => {
  assert.equal(hasWallColours({ floors: [{ rooms: [room("a", 0, 4, { wall_tiles: [null, TILES] })] }] }), true);
  assert.equal(tilesOf({ wall_tiles: [{ ...TILES, w: 0 }] }, 0), null);
  assert.equal(tilesOf({ wall_tiles: [{ ...TILES, grout: "grey" }] }, 0), null);
});

test("the joints' material folds and fades like a wall and draws only the grid", () => {
  const m = jointMaterial({ uGlass: { value: 0 } } as never, { value: 0 } as never);
  assert.equal(m.transparent, true);
  assert.equal(m.depthWrite, false);
  assert.ok("FP3D_WALL" in m.defines!);
});

test("a splashback begins over the worktop: the wall under it stays, and its joints start with a whole tile (#923)", () => {
  setWallTints(true);
  const geo = build(floorOf([room("a", 0, 4, { wall_tiles: [{ ...TILES, from: 0.9, height: 1.5 }, null, null, null] })]));
  const laid = triangles(geo.walls).filter(red);
  for (const t of laid) for (const [, y] of t.p) assert.ok(y >= 0.9 - 1e-6 && y <= 1.5 + 1e-6, String(y));
  assert.ok(Math.abs(area(laid) - 4 * 0.6) < 0.05, String(area(laid)));
  assert.ok(Math.abs(area(triangles(geo.tileJoints!)) - area(laid)) < 1e-6);
  assert.ok(Math.abs(area(triangles(geo.walls)) - area(triangles(build(floorOf([room("a", 0, 4)])).walls))) < 1e-4);
  const uv = geo.tileJoints!.getAttribute("uv");
  assert.ok(Math.abs(Math.min(...Array.from({ length: uv.count }, (_, i) => uv.getY(i)))) < 1e-6, "the grid counts from there");
  // "from" 0 is no start: the same as tiles that say nothing
  const at0 = build(floorOf([room("a", 0, 4, { wall_tiles: [{ ...TILES, from: 0 }, null, null, null] })]));
  const none = build(floorOf([room("a", 0, 4, { wall_tiles: [TILES, null, null, null] })]));
  assert.deepEqual([...at0.walls.getAttribute("position").array], [...none.walls.getAttribute("position").array]);
});

test("tiles on a part of a wall: from start to end, with a height, beside a window; the rest of the wall stays (#927)", () => {
  setWallTints(true);
  const part = { ...TILES, from: 0.9, height: 1.5, start: 1, end: 2.2 };
  const geo = build(floorOf([room("a", 0, 4, { wall_tiles: [part, null, null, null] })]));
  const laid = triangles(geo.walls).filter(red);
  for (const t of laid) for (const [x, y] of t.p) assert.ok(x >= 1 - 1e-6 && x <= 2.2 + 1e-6 && y >= 0.9 - 1e-6 && y <= 1.5 + 1e-6, `${x} ${y}`);
  assert.ok(Math.abs(area(laid) - 1.2 * 0.6) < 1e-4, String(area(laid)));
  assert.ok(Math.abs(area(triangles(geo.tileJoints!)) - area(laid)) < 1e-6);
  assert.ok(Math.abs(area(triangles(geo.walls)) - area(triangles(build(floorOf([room("a", 0, 4)])).walls))) < 1e-4, "no hole and nothing twice");
  const uv = geo.tileJoints!.getAttribute("uv");
  assert.ok(Math.abs(Math.min(...Array.from({ length: uv.count }, (_, i) => uv.getX(i)))) < 1e-5, "a whole tile at the start");
  // a window from 1.5 to 2.5 m over a sill of 1.2 m takes its corner
  const window = { id: "w", room_id: "a", edge: 0, offset: 2, width: 1, type: "window", sill: 1.2, height: 1, hinge: "left", leaves: 1, swing: "in", cover: null, contact: null, contact2: null, tilt: null } as unknown as Opening;
  const holed = area(triangles(build(floorOf([room("a", 0, 4, { wall_tiles: [part, null, null, null] })], [window])).walls).filter(red));
  assert.ok(Math.abs(area(laid) - holed - 0.7 * 0.3) < 0.01, String(holed));
});

test("start counts from the wall's first corner on every wall, a slanting one too (#927)", () => {
  setWallTints(true);
  const points: [number, number][] = [[0, 0], [4, 0], [3, 3], [0, 4]];
  points.forEach((a, edge) => {
    const b = points[(edge + 1) % 4];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const wall_tiles = points.map((_, i) => (i === edge ? { ...TILES, start: 0.5, end: 1.3 } : null));
    const laid = triangles(build(floorOf([{ ...room("a", 0, 4), points, wall_tiles }])).walls).filter(red);
    const way = laid.flatMap((t) => t.p.map(([x, , z]) => ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / long));
    assert.ok(Math.abs(Math.min(...way) - 0.5) < 1e-4 && Math.abs(Math.max(...way) - 1.3) < 1e-4, `${edge}: ${Math.min(...way)} ${Math.max(...way)}`);
  });
});
