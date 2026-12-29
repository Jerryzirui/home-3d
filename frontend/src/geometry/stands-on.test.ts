// What stands on an item goes with it (#907).
import assert from "node:assert/strict";
import { test } from "node:test";
import { makeEditor, square } from "../components/editor-harness.ts";
import type { Floor } from "../model.ts";
import { carryRiders, ridersOf, underCloth } from "./stands-on.ts";

const item = (id: string, type: string, x: number, z: number, w: number, d: number, h: number, more = {}) => ({ id, type, x, z, rotation: 0, w, d, h, variant: null, ...more });
const furniture = () => [
  item("table", "table", 2, 2, 1.6, 0.9, 0.75),
  item("book", "books", 2.5, 2.2, 0.3, 0.2, 0.05, { mount_y: 0.75 }),
  item("lamp", "lamp_table", 2.5, 2.2, 0.2, 0.2, 0.4, { mount_y: 0.8 }),
  item("fixed", "vase", 1.5, 2, 0.1, 0.1, 0.2, { mount_y: 0.75, locked: true }),
  item("pendant", "lamp_pendant", 2, 2, 0.4, 0.4, 0.8),
  item("chair", "chair", 2, 2.4, 0.45, 0.5, 0.9),
  item("board", "sideboard", 5, 0.3, 1.8, 0.45, 0.8),
  item("tv", "tv_wall", 5, 0.05, 1.2, 0.08, 0.7, { mount_y: 0.85 }),
];
const at = (f: Floor, id: string) => { const m = f.furniture.find((x) => x.id === id)!; return [m.x, m.z, m.rotation]; };

test("a lamp on a book on a table, locked or not; not what hangs over it or stands under it", () => {
  const floor = { rooms: [], furniture: furniture(), height: 2.6, placements: [{ entity_id: "media_player.box", x: 1.8, z: 2, y: 0.75 }, { entity_id: "light.over", x: 2, z: 2, y: 0.8 }, { entity_id: "sensor.x", x: 2, z: 2, y: null }] } as unknown as Floor;
  assert.deepEqual(ridersOf(floor, ["table"]).sort(), ["book", "fixed", "lamp", "media_player.box"]);
  assert.deepEqual(ridersOf(floor, ["board"]), [], "a television on the wall stays there");
  const to = structuredClone(floor);
  Object.assign(to.furniture[0], { x: 4, z: 3, rotation: 90 });
  carryRiders(floor, to);
  assert.deepEqual(at(to, "book"), [3.8, 3.5, 90]);
  assert.deepEqual(at(to, "lamp"), [3.8, 3.5, 90]);
  assert.deepEqual(at(to, "fixed"), [4, 2.5, 90], "a locked vase does not stay in the air");
  assert.deepEqual([to.placements[0].x, to.placements[0].z], [4, 2.8]);
});

test("every way to move an item takes along what stands on it, in one step of Undo; a new size does not", async () => {
  const ed = (await makeEditor([square("r", 0, 0, 8, 6)], furniture())) as any;
  ed._furnitureId = "table";
  ed.nudgeBy(0.1, 0);
  assert.deepEqual(at(ed.floor, "lamp"), [2.6, 2.2, 0]);
  ed.undo();
  assert.deepEqual([at(ed.floor, "lamp"), at(ed.floor, "table")], [[2.5, 2.2, 0], [2, 2, 0]]);
  // a drag in the plan copies only what moves
  const base = ed._doc;
  const next = ed.floorChanged((f: any) => (f.furniture[0].x = 3), base, ["table"]);
  assert.deepEqual(at(next.floors[0], "lamp"), [3.5, 2.2, 0]);
  assert.deepEqual(at(base.floors[0], "lamp"), [2.5, 2.2, 0], "the plan before is untouched");
  // the lamp is moved too: it goes where it is put
  const both = ed.floorChanged((f: any) => ((f.furniture[0].x = 3), (f.furniture[2].x = 3.2)), base, ["table", "lamp"]);
  assert.deepEqual(at(both.floors[0], "lamp"), [3.2, 2.2, 0]);
  ed.change((_: unknown, f: any) => Object.assign(f.furniture[0], { x: 2.1, w: 1.8 }));
  assert.deepEqual(at(ed.floor, "lamp"), [2.5, 2.2, 0]);
});

test("a copy of a table brings copies of what stands on it, at the nearest free place beside it (#917)", async () => {
  const ed = (await makeEditor([square("r", 0, 0, 8, 6)], furniture().filter((f) => f.id !== "chair"))) as any;
  const { renderWarnings } = await import("../components/editor/overlap.ts");
  renderWarnings(ed, ed.floor, []);
  await new Promise((r) => setTimeout(r, 300));
  ed._furnitureId = "table";
  ed.duplicateFurniture();
  assert.equal(ed.floor.furniture.length, 11);
  const [was, copy] = [ed.floor.furniture[0], ed.floor.furniture[7]];
  assert.ok(Math.abs(copy.x - was.x) >= 1.6 - 1e-6 || Math.abs(copy.z - was.z) >= 0.9 - 1e-6, JSON.stringify([copy.x, copy.z]));
  assert.ok(Math.hypot(copy.x - was.x, copy.z - was.z) < 1.3);
  const [book, its] = ["books", "books"].map((t, i) => ed.floor.furniture.filter((f: { type: string }) => f.type === t)[i]);
  assert.deepEqual([its.x - book.x, its.z - book.z, its.mount_y].map((v) => Math.round(v * 1000)), [copy.x - was.x, copy.z - was.z, 0.75].map((v) => Math.round(v * 1000)));
  assert.equal(ed._furnitureId, copy.id);
  ed.undo();
  assert.equal(ed.floor.furniture.length, 7);
  // a vase needs no free floor: half over the first one, as before
  ed.selectItem("furniture", "lamp");
  ed.duplicateFurniture();
  assert.equal(ed.floor.furniture.at(-1).x, 2.8);
});

test("a deleted table takes along what stands on it, a locked vase too, in one step of Undo", async () => {
  const ed = (await makeEditor([square("r", 0, 0, 8, 6)], furniture())) as any;
  ed._furnitureId = "table";
  await ed.deleteFurniture();
  assert.deepEqual(ed.floor.furniture.map((f: { id: string }) => f.id), ["pendant", "chair", "board", "tv"]);
  assert.equal(ed.planNote().text, "Deleted: Table and what stood on it (3)");
  clearTimeout(ed.live.noteTimer);
  ed.undo();
  assert.equal(ed.floor.furniture.length, 8);
});

test("a lower or a higher table, or another one in its place: what stands on it stands on the new top (#917)", async () => {
  const ed = (await makeEditor([square("r", 0, 0, 8, 6)], [...furniture(), item("in", "vase", 4.6, 0.3, 0.1, 0.1, 0.2, { mount_y: 0.4 }), item("on", "vase", 5.8, 0.3, 0.1, 0.1, 0.2, { mount_y: 0.8 })])) as any;
  const y = (id: string) => ed.floor.furniture.find((f: { id: string }) => f.id === id).mount_y;
  ed._furnitureId = "table";
  ed.updateFurniture({ h: 0.45 });
  assert.deepEqual([y("book"), y("lamp"), y("fixed"), y("pendant") ?? null], [0.45, 0.5, 0.45, null]);
  ed.undo();
  assert.deepEqual([y("book"), y("lamp")], [0.75, 0.8]);
  // a narrower chest: what stood at the end of the board moves in onto it, what stood in it comes on top
  ed._furnitureId = "board";
  ed.updateFurniture({ type: "dresser", w: 1, d: 0.45, h: 1.1 });
  assert.deepEqual([y("in"), y("on"), y("tv")], [1.1, 1.1, 0.85]);
  assert.equal(ed.floor.furniture.find((f: { id: string }) => f.id === "on").x, 5.45);
});

test("a cloth over a table is the table's, a book on it is not (#917)", () => {
  const floor = { rooms: [], height: 2.6, placements: [], furniture: [...furniture(), item("cloth", "rug", 2, 2, 1.4, 0.8, 0.01, { mount_y: 0.75 })] } as unknown as Floor;
  assert.deepEqual(["cloth", "book", "table"].map((id) => underCloth(floor, id)), ["table", null, null]);
});
