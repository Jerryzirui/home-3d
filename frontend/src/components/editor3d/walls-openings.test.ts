// The pure parts of pulling walls (#908), doors and windows (#909) in the 3D house, and both over a real editor.
import assert from "node:assert/strict";
import { test } from "node:test";
import { makeEditor, square } from "../editor-harness.ts";
import type { Building, Vec2 } from "../../model.ts";
import type { WallLine } from "../../geometry/wall-cargo.ts";
import { gapBend, wallBend } from "./bend.ts";
import { alongLine, layHandles, type Handle } from "./handles.ts";
import { pullSide, pullTop } from "./openings.ts";
import { acrossRoom, wallRuns } from "./walls.ts";

const near = (a: number, b: number, what = "") => assert.ok(Math.abs(a - b) < 1e-6, `${what} ${a} != ${b}`);

test("one arrow for each straight wall: a wall drawn in two parts is one, a stub has none", () => {
  const runs = wallRuns({ points: [[2, 0], [4, 0], [4, 3], [0, 3], [0, 0]] });
  assert.equal(runs.length, 4);
  const top = runs.find((r) => r.a[1] === 0 && r.b[1] === 0)!;
  assert.deepEqual([top.a, top.b], [[0, 0], [4, 0]]);
  // an L with a 10 cm step
  assert.equal(wallRuns({ points: [[0, 0], [4, 0], [4, 3], [2, 3], [2, 3.1], [0, 3.1]] }).length, 5);
  assert.equal(wallRuns({ points: [[0, 0], [4, 0]] }).length, 0);
});

test("the size across an L-shaped room is to the wall one looks at", () => {
  const l: Vec2[] = [[0, 0], [5, 0], [5, 2], [2, 2], [2, 5], [0, 5]];
  near(acrossRoom(l, [0, 1], [1, 0])!, 5);
  near(acrossRoom(l, [0, 3], [1, 0])!, 2);
  assert.equal(acrossRoom(l, [0, 1], [-1, 0]), null);
});

test("a side handle: the other side stays, the wall's end and the neighbour hold it, never under 30 cm", () => {
  const o = { offset: 2, width: 1 };
  const wall = { from: 0, to: 5 };
  assert.deepEqual(pullSide(o, 1, 3.02, wall, [], 0.05, 0.05), { width: 1.5, offset: 2.25 });
  assert.deepEqual(pullSide(o, -1, 0.9, wall, [], 0.05, 0.05), { width: 1.6, offset: 1.7 });
  assert.deepEqual(pullSide(o, 1, 9, wall, [], 0.05, 0.05), { width: 3.5, offset: 3.25 }, "the wall ends");
  assert.deepEqual(pullSide(o, 1, 3.33, wall, [3.37], 0.05, 0.05), { width: 1.87, offset: 2.435 }, "flush with its neighbour");
  assert.deepEqual(pullSide(o, -1, 4, wall, [], 0.05, 0.05), { width: 0.3, offset: 2.35 });
});

test("the top handle: level with the others, not over the ceiling, never under 30 cm", () => {
  assert.equal(pullTop({ sill: 0.9 }, 2.13, 2.5, [2.1], 0.05, 0.05), 1.2);
  assert.equal(pullTop({ sill: 0.9 }, 3, 2.5, [], 0.05, 0.05), 1.6);
  assert.equal(pullTop({ sill: 0.9 }, 0.2, 2.5, [], 0.05, 0.05), 0.3);
});

// a camera straight above: x to the right, z down, 50 px a metre
const above = (p: readonly number[]) => ({ x: p[0] * 50, y: p[2] * 50 });
const handle = (key: string, x: number, z: number, more: Partial<Handle> = {}): Handle => ({ key, at: [x, 0, z], way: [1, 0, 0], ...more });

test("handles: side handles stand clear of the middle one, a wall seen too short has none, one seen from its end none", () => {
  const spots = layHandles([handle("mid", 4, 4), handle("left", 3.7, 4, { beside: "mid" }), handle("right", 4.3, 4, { beside: "mid" }), handle("close", 4, 4.2), handle("short", 9, 9, { span: [[9, 0, 9], [9, 0, 9.4]] }), handle("up", 8, 2, { way: [0, 1, 0] })], above);
  assert.deepEqual([...spots.keys()], ["mid", "left", "right"]);
  near(spots.get("left")!.x, 200 - 46);
  near(spots.get("right")!.x, 200 + 46);
  near(spots.get("mid")!.turn, 0);
});

test("the pointer's place on a line in the house", () => {
  const ray = (x: number) => ({ origin: { x, y: 5, z: 1 }, direction: { x: 0, y: -1, z: 0 } });
  near(alongLine(ray(3), [1, 0, 0], [1, 0, 0])!, 2);
  assert.equal(alongLine(ray(3), [1, 0, 0], [0, 1, 0]), null, "it looks along the line");
});

test("a bent wall: its points go along, walls beside it stretch, what it runs over is folded, a wall that goes on in line stays", () => {
  const line: WallLine = { a: [4, 0], d: [0, 1], normal: [-1, 0], t0: 0, t1: 3, faces: [0.06, 0.06] };
  let s = -0.5; // towards +x
  const b = wallBend(line, [0.28, 0.28], () => s, new Map<string, -1 | 0 | 1 | "step">([["a", 0], ["hall", "step"], ["left", 1]]));
  const walls = { kind: "walls" } as const;
  near(b.to([3.94, 1, 1], walls)[0], 4.44);
  near(b.to([4.06, 1, 1], walls)[0], 4.56);
  near(b.to([4.3, 0, 1], walls)[0], 4.62, "folded onto the skin of the face");
  assert.deepEqual(b.to([5, 0, 1], walls), [5, 0, 1]);
  assert.deepEqual(b.to([3.5, 0, 1], walls), [3.5, 0, 1]);
  assert.ok(b.takes(walls, [[4, 0, 2.9], [7, 0, 2.9], [7, 2, 2.9]]), "the wall beside it");
  assert.ok(!b.takes(walls, [[4, 0, 3], [4, 0, 6], [4, 2, 6]]), "the next wall in the same line");
  assert.ok(!b.takes({ kind: "layer" }, [[4, 0, 3], [7, 0, 3], [4, 0, 6]]), "the pattern of the next room's floor");
  assert.ok(!b.takes({ kind: "floor", room: "other" }, [[4, 0, 0], [4, 0, 3], [7, 0, 3]]));
  near(b.to([4, 0, 0], { kind: "floor", room: "a" })[0], 4.5);
  near(b.to([4, 0, 0], { kind: "floor", room: "hall" })[1], -0.006);
  near(b.to([4, 0, 0], { kind: "floor", room: "left" })[0], 4, "it only grows");
  s = 0;
  near(b.to([4.06, 1, 1], walls)[0], 4.06);
});

test("a bent hole: jambs and lintel go with it, the corners of the wall stay", () => {
  const was = { l: 1, r: 2, low: 0.9, top: 2.1 };
  let g = { ...was, l: 2.5, r: 3.5 };
  const b = gapBend([0, 0], [1, 0], 0.3, was, () => g);
  const walls = { kind: "walls" } as const;
  assert.deepEqual(b.to([1, 0.9, 0.1], walls), [2.5, 0.9, 0.1]);
  assert.deepEqual(b.to([2, 2.1, 0.1], walls), [3.5, 2.1, 0.1]);
  assert.deepEqual(b.to([0, 0, 0.1], walls), [0, 0, 0.1]);
  assert.deepEqual(b.to([5, 2.5, 0.1], walls), [5, 2.5, 0.1]);
  g = { ...was, top: 2.3 };
  near(b.to([1.5, 2.1, 0], walls)[1], 2.3);
  near(b.to([1.5, 2.5, 0], walls)[1], 2.5);
  near(b.to([1.5, 1.5, 0], { kind: "own" })[1], 1.6);
  assert.ok(!b.takes(walls, [[1, 0, 0], [1, 0, 2], [1, 2, 2]]), "a wall that meets it there");
});

test("on the plan too the wall takes its things along, says how many, and 'Outline only' leaves them", async () => {
  const el = await makeEditor([square("a", 0, 0, 4, 4), square("b", 4, 0, 8, 4)]);
  const doc = structuredClone(el._doc) as Building;
  doc.floors[0].furniture = [{ id: "s", type: "sideboard", x: 3.72, z: 2, rotation: 90, w: 1.6, d: 0.4, h: 0.7, variant: null }] as never;
  el._doc = el.building = doc;
  el.history.adopt(doc, el.home);
  const { pullWall, applyWallStep } = await import("../../geometry/move-wall.ts");
  const pull = pullWall(doc.floors[0], "a", 1)!;
  el.changeFloor((f: never) => applyWallStep(f, pull.step(pull.normal[0] * 0.5)!), doc);
  el.pushHistory(doc);
  el.noteWall("a", doc, pull);
  assert.equal(el.floor.furniture[0].x, 4.22);
  assert.equal(doc.floors[0].furniture[0].x, 3.72);
  assert.deepEqual(el.resizeNote().carried, { furniture: 1, devices: 0, walls: 1 });
  el.outlineOnly();
  assert.equal(el.floor.furniture[0].x, 3.72);
  assert.equal(el.floor.rooms[0].points[1][0], 4.5);
  assert.equal(el.floor.rooms[1].points[0][0], 4);
  el.undo();
  assert.equal(el.floor.rooms[0].points[1][0], 4);
  assert.equal(el._canUndo, false, "one step");
});

test("a door stops at the next opening in its wall, whichever room that belongs to; two over each other come apart", async () => {
  const door = (id: string, room_id: string, edge: number, offset: number, more = {}) => ({ id, room_id, edge, offset, width: 1, type: "door", sill: 0, height: 2, ...more });
  const el = (await makeEditor([square("a", 0, 0, 8, 4), square("b", 0, -4, 8, 0)])) as any;
  // both rooms have the wall z = 0: a's edge 0 runs to the right, b's edge 2 to the left
  const slide = (id: string, t: number) => {
    const o = el.floor.openings.find((x: { id: string }) => x.id === id);
    const room = el.floor.rooms.find((r: { id: string }) => r.id === o.room_id);
    return el.slideOnEdge(room, o.edge, t, o.width, [], true, 0, el.reachOf(el.floor, o, room, o.edge)).offset;
  };
  el.floor.openings = [door("d", "a", 0, 2), door("same", "a", 0, 5), door("other", "b", 2, 1), door("over", "a", 0, 3.4, { sill: 2.1, height: 0.4 })];
  assert.equal(slide("d", 6), 4, "at the next one's side, under the window over it");
  assert.equal(slide("same", 7.4), 6, "at the door of the room behind");
  el.floor.openings = [door("d", "a", 0, 2), door("on", "a", 0, 2.4)];
  assert.equal(slide("d", 2.2), 2.2);
  assert.equal(slide("d", 6), 6);
});
