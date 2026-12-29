// The pure parts of the editor in the 3D house (#907) and its live change over a real editor without a page.

import assert from "node:assert/strict";
import { test } from "node:test";
import { makeEditor, square } from "../editor-harness.ts";
import type { Building, Floor } from "../../model.ts";
import { House, turnArrow } from "./house.ts";
import { placeBox } from "./labels.ts";
import { shift } from "./lifts.ts";
import { Live } from "./live.ts";
import { markTriangles } from "./marks.ts";
import { badgeOver, CATCH, isSmallMark, missed, openingUnder, thinBeside, wallFace } from "./pick.ts";
import { TOOLS } from "./tools.ts";
import type { Hit, HouseTool } from "./types.ts";

const near = (a: number, b: number, what = "") => assert.ok(Math.abs(a - b) < 1e-6, `${what} ${a} != ${b}`);
const sofa = (id: string, x: number, z: number, more = {}) => ({ id, type: "sofa", x, z, rotation: 0, w: 2, d: 0.9, h: 0.8, variant: null, ...more });

test("each tool is registered once; handles are asked before moving, moving before choosing", () => {
  const ids = TOOLS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids.slice(-2), ["move", "select"]);
  for (const id of ["walls", "openings", "bar"]) assert.ok(ids.indexOf(id) < ids.indexOf("move"), id);
});

test("a drawn thing goes to its new place and turn without being modelled anew", () => {
  const from = { x: 2, z: 1, rotation: 0 };
  const to = { x: 5, z: 4, rotation: 90 };
  const s = shift(from, to);
  // three.js turns (x, z) by rotation.y to (x cos + z sin, -x sin + z cos)
  const put = (x: number, z: number) => [s.x + x * Math.cos(s.turn) + z * Math.sin(s.turn), s.z - x * Math.sin(s.turn) + z * Math.cos(s.turn)];
  const mid = put(2, 1);
  near(mid[0], 5);
  near(mid[1], 4);
  // its right side (local +x) as the plan turns it: rotation 90 looks along +z (corner() in viewer3d.ts)
  const right = put(3, 1);
  near(right[0], 5);
  near(right[1], 5);
});

test("a wall's face belongs to the room it looks into, an outer face to the room behind it", () => {
  const floor = { rooms: [square("a", 0, 0, 4, 3), square("b", 4, 0, 8, 3)] } as unknown as Floor;
  // the wall between them at x = 4, pressed from b's side: the face looks to +x
  assert.equal(wallFace(floor, [4.05, 1], [1, 0])?.roomId, "b");
  assert.equal(wallFace(floor, [3.95, 1], [-1, 0])?.roomId, "a");
  const outer = wallFace(floor, [1, -0.3], [0, -1]);
  assert.equal(outer?.roomId, "a");
  near(outer!.offset, 1);
  assert.equal(wallFace(floor, [2, 1.5], [1, 0]), null, "nothing within reach");
  assert.equal(wallFace(floor, [4.05, 1], [0, 0.1]), null, "a top is no face");
});

test("a mark: a ribbon along each side and a filled inside; dashes; an upright frame", () => {
  const box = { points: [[0, 0], [2, 0], [2, 1], [0, 1]] as [number, number][], fill: 0.2 };
  const m = markTriangles(box, 0.1);
  assert.equal(m.line.length, 4 * 18);
  assert.equal(m.fill.length, 2 * 9);
  for (let i = 1; i < m.fill.length; i += 3) near(m.fill[i], 0.015, "on the floor");
  assert.equal(markTriangles({ ...box, open: true, fill: 0 }, 0.1).line.length, 3 * 18);
  // 2 m in dashes of 0.25 with gaps as long: four
  assert.equal(markTriangles({ points: [[0, 0], [2, 0]], open: true }, 0.02, 0.25).line.length, 4 * 18);
  const up = markTriangles({ points: [[0, 0, 3], [1, 0, 3], [1, 2, 3], [0, 2, 3]], fill: 0.1 }, 0.1);
  assert.equal(up.fill.length, 18);
  for (let i = 2; i < up.line.length; i += 3) near(up.line[i], 3, "in the wall's plane");
});

test("a label sits at its point; a bar stays whole in the picture", () => {
  const pic = { w: 400, h: 300 };
  const box = { w: 100, h: 20 };
  assert.deepEqual(placeBox({ x: 200, y: 100 }, box, pic, {}), { x: 150, y: 72 });
  assert.deepEqual(placeBox({ x: 200, y: 100 }, box, pic, { side: "on" }), { x: 150, y: 90 });
  assert.equal(placeBox({ x: 500, y: 100 }, box, pic, {}), null);
  assert.deepEqual(placeBox({ x: 500, y: 10 }, box, pic, { keep: true }), { x: 292, y: 18 });
});

test("the arrow keys go where they point on the screen, by quarters", () => {
  assert.deepEqual(turnArrow([1, 0], [0.9, 0.1]), [1, 0]);
  assert.deepEqual(turnArrow([1, 0], [0.1, 0.9]), [0, 1]);
  assert.deepEqual(turnArrow([1, 0], [-0.9, 0.1]), [-1, 0]);
  assert.deepEqual(turnArrow([0, -1], [0.1, 0.9]), [1, 0], "up is a quarter against right");
});

// ---------------------------------------------------------------- the live change, over a real editor

async function live() {
  const el = await makeEditor([square("r", 0, 0, 8, 6)]);
  const doc = structuredClone(el._doc) as Building;
  doc.floors[0].furniture = [sofa("s", 2, 2), sofa("t", 5, 4)] as never;
  el._doc = el.building = doc;
  el.history.adopt(doc, el.home);
  el._split = el._solo3d = true;
  el.toggleAttribute ??= () => undefined;
  const steps: unknown[] = [];
  const followed: (readonly string[] | undefined)[] = [];
  const h = { ed: el, plan: el.floor, lifts: { follow: (_: unknown, ids?: string[]) => followed.push(ids) }, tell: (s: unknown) => steps.push(s) } as unknown as House;
  const l = new Live(h);
  const move = (x: number) => l.set((f) => void (f.furniture.find((m) => m.id === "s")!.x = x), ["s"]);
  return { el, doc, l, move, steps, followed };
}

test("a drag in the house alone changes the draft once, as one step of Undo", async () => {
  const { el, doc, l, move, followed } = await live();
  l.begin();
  move(3);
  move(3.5);
  assert.equal(el._doc, doc, "nothing is stored on the way: no plan to draw");
  assert.deepEqual(followed, [["s"], ["s"]]);
  assert.equal(l.drop(), true);
  assert.equal(el.floor.furniture[0].x, 3.5);
  assert.equal(doc.floors[0].furniture[0].x, 2, "the plan before is untouched");
  el.undo();
  assert.equal(el.floor.furniture[0].x, 2);
  assert.equal(el._canUndo, false);
  clearTimeout(el.doc3dTimer);
});

test("beside the plan every step shows there too, and a cancel leaves no trace", async () => {
  const { el, doc, l, move, steps } = await live();
  el._solo3d = false;
  l.begin();
  move(3);
  assert.equal(el.floor.furniture[0].x, 3);
  l.cancel();
  assert.equal(el._doc, doc);
  assert.equal(el._canUndo, false);
  assert.equal(steps.at(-1), null);
  // a press without a move is no change
  l.begin();
  assert.equal(l.drop(), false);
  assert.equal(el._canUndo, false);
  clearTimeout(el.doc3dTimer);
});

test("no rebuild of the 3D pane while a thing is held", async () => {
  const { el, l } = await live();
  el.house3d = { live: l };
  l.begin();
  el.doc3dTimer = undefined;
  el.queue3d();
  assert.equal(el.doc3dTimer, undefined);
  l.drop();
  assert.ok(el.doc3dTimer);
  clearTimeout(el.doc3dTimer);
});

// ---------------------------------------------------------------- who gets a press

function house(tools: HouseTool[], ed: Record<string, unknown> = {}) {
  const had = globalThis.document;
  const node = () => ({ textContent: "", replaceChildren() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }), addEventListener() {} });
  (globalThis as Record<string, unknown>).document = { createElement: node };
  const viewer = { floorMap: new Map(), host: node(), controls: { cancelGrab: () => log.push("let go") }, invalidate() {}, moveGhost() {}, devices: [], ghostIds: [] };
  const log: string[] = [];
  const h = new House({ _doc: {}, _floorId: "f", _snapOn: true, sheetSelection: () => null, selection: () => [], ...ed } as never, viewer as never, {} as never, node() as never, tools);
  (globalThis as Record<string, unknown>).document = had;
  return { h, log, viewer };
}

test("the first tool that takes a press has the drag; 5 px are no drag; Escape and a second finger take it back", () => {
  const log: string[] = [];
  const drag = { move: () => log.push("move"), drop: (m: boolean) => log.push(`drop ${m}`), cancel: () => log.push("cancel") };
  const { h, log: view } = house([{ id: "a", press: () => null }, { id: "b", press: () => drag }, { id: "c", press: () => assert.fail("not asked") }]);
  assert.equal(h.grab(10, 10, "mouse", null), true);
  h.drag(13, 12, false);
  assert.equal(h.drop(), true);
  assert.deepEqual(log.splice(0), ["drop false"]);
  h.grab(10, 10, "mouse", null);
  h.drag(20, 10, false);
  assert.equal(h.key({ key: "Delete" } as KeyboardEvent), true, "no other key edits the plan meanwhile");
  h.key({ key: "Escape" } as KeyboardEvent);
  assert.deepEqual(log.splice(0), ["move", "cancel"]);
  assert.deepEqual(view, ["let go"]);
  assert.equal(h.drop(), false);
  h.grab(10, 10, "touch", null);
  assert.equal(h.yield(), true);
  assert.deepEqual(log, ["cancel"]);
});

test("a tool may leave the press to the view at once; the roof and energy tools keep their own grab", () => {
  assert.equal(house([{ id: "a", press: () => "view" }, { id: "b", press: () => assert.fail("not asked") }]).h.grab(1, 1, "touch", null), false);
  assert.equal(house([{ id: "a", press: () => assert.fail("not asked") }], { houseTool: true }).h.grab(1, 1, "mouse", null), undefined);
});

test("a room's name gives its press to what stands under it, and has it over a rug or a bare floor", () => {
  const chosen: string[] = [];
  const seen: string[] = [];
  let hit: Hit | null = null;
  const { h } = house([{ id: "a", press: (_h, p) => (seen.push(p.hit()?.kind ?? ""), null), tap: (_h, p) => !!seen.push(`tap ${p.hit()?.kind}`) }], { selectFrom3d: (_: string, id: string) => chosen.push(id), floor: { furniture: [{ id: "table", h: 0.7 }, { id: "rug", h: 0.01 }] } });
  const any = h as unknown as Record<string, any>;
  any.point = () => ({ type: "mouse", hit: () => hit });
  const press = (on: Hit | null) => {
    hit = on;
    any.nextName = "lounge";
    seen.length = 0;
    h.grab(1, 1, "mouse", null);
    h.tap(1, 1);
    return seen.join();
  };
  assert.equal(press({ kind: "furniture", id: "table", y: 0.7 }), "furniture,tap furniture");
  assert.equal(press({ kind: "furniture", id: "rug", y: 0 }), "furniture,tap room");
  assert.equal(press({ kind: "room", id: "lounge", y: 0 }), "room,tap room");
});

test("a press that just misses a small or thin thing takes it, and leaves the floor beside a large one (#920)", () => {
  const post = { id: "post", x0: 100, y0: 50, x1: 110, y1: 120 };
  const pot = { id: "pot", x0: 125, y0: 90, x1: 150, y1: 120 };
  assert.deepEqual(missed([post, pot], 115, 100, CATCH.mouse), ["post"]);
  assert.deepEqual(missed([post, pot], 115, 100, CATCH.touch), ["post", "pot"], "the nearest first");
  assert.deepEqual(missed([post, pot], 118, 100, CATCH.touch), ["pot", "post"]);
  assert.deepEqual(missed([post, pot], 80, 100, CATCH.touch), []);
  assert.deepEqual([isSmallMark(post), isSmallMark({ id: "sofa", x0: 0, y0: 0, x1: 200, y1: 90 })], [true, false]);
  // a lamp's pole, 4 px wide, and the edge of a sofa
  const pole = (x: number) => thinBeside((dx) => (Math.abs(x + dx) <= 2 ? "lamp" : null), CATCH.mouse);
  assert.deepEqual([pole(5), pole(-8), pole(30)], ["lamp", "lamp", null]);
  assert.equal(thinBeside((dx) => (dx >= 3 ? "sofa" : null), CATCH.mouse), null);
});

test("a finger takes the door it lies on, not what is seen beside it through the wall (#927)", () => {
  // the door's top edge runs `edge` px under the finger's middle; the car is behind it, a bin stands before it
  type At = { kind: "opening" | "furniture"; id: string; d: number };
  const car: At = { kind: "furniture", id: "car", d: 12 };
  const door: At = { kind: "opening", id: "gate", d: 10 };
  const over = (edge: number, mid: At | null = car) => openingUnder((_x, y) => (y >= edge ? door : mid));
  assert.equal(over(5), "gate");
  assert.equal(over(11), null, "only just touched");
  assert.equal(over(30), null);
  assert.equal(over(5, { ...car, d: 8 }), null, "what stands before the door stays");
  assert.equal(over(5, null), null, "beside the house nothing is meant");
  assert.equal(over(-20), null, "the middle has it already");
});

test("a finger on a badge that covers a door takes the door, a second tap the device (#929)", () => {
  const door = { kind: "opening", id: "front" } as const;
  assert.equal(badgeOver("camera.porch", door, null).id, "front");
  assert.equal(badgeOver("camera.porch", door, "front").id, "camera.porch");
  assert.equal(badgeOver("camera.porch", { kind: "room", id: "hall" }, null).id, "camera.porch");
  assert.equal(badgeOver("camera.porch", null, null).id, "camera.porch");
});
