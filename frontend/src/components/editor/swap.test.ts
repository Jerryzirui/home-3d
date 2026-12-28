import { test } from "node:test";
import assert from "node:assert/strict";
import { swapItem, swapTo } from "./swap.ts";
import { makeEditor, square } from "../editor-harness.ts";
import type { Fp3dEditor } from "../editor.ts";

const make = (over: Record<string, unknown> = {}) => {
  const patches: Record<string, unknown>[] = [];
  const ed = {
    _itemPicker: true,
    _tool: "select",
    isEditor: true,
    furnitureItem: { id: "a", type: "armchair", x: 1, z: 2, rotation: 90, w: 0.85, d: 0.85, h: 0.8, entity: "light.a" },
    selection: () => [1],
    floor: { rooms: [] },
    _doc: { settings: { wall_interior: 0.1 } },
    newFurniture: () => ({ w: 0.45, d: 0.5, h: 0.9 }),
    updateFurniture: (p: Record<string, unknown>) => patches.push(p),
    ...over,
  };
  return { ed: ed as unknown as Fp3dEditor & { furnitureItem: { id: string } }, patches };
};

test("the library swaps the item it was opened for, and one card ends it", async () => {
  const { ed, patches } = make();
  assert.equal(swapItem(ed)?.id, "a");
  await swapTo(ed, "chair", false);
  assert.equal(patches.length, 1);
  assert.equal(patches[0].type, "chair");
  for (const k of ["x", "z", "rotation", "entity"]) assert.ok(!(k in patches[0]), `${k} stays`);
  assert.equal(swapItem(ed), null);
});

test("the new one comes in its own size, with its back where the old one's was at the wall", async () => {
  const el = await makeEditor([square("r", 0, 0, 6, 4)], [{ id: "tv", type: "tv_wall", x: 2, z: 0.09, rotation: 0, w: 1.6, d: 0.08, h: 0.9, variant: null }]);
  el._furnitureId = "tv";
  el._itemPicker = true;
  el.hass = null;
  await swapTo(el as unknown as Fp3dEditor, "tv_board", false);
  const f = el.floor.furniture[0];
  const own = el.newFurniture(el.floor, "tv_board", false, null);
  assert.deepEqual([f.type, f.w, f.d, f.h], ["tv_board", own.w, own.d, own.h]);
  assert.ok(Math.abs(f.z - f.d / 2 - 0.05) < 0.002, `its back at the wall: ${f.z}`);
});

test("the same card again changes nothing", async () => {
  const { ed, patches } = make();
  await swapTo(ed, "armchair", false);
  assert.equal(patches.length, 0);
});

test("choosing another item ends the swap", async () => {
  const { ed } = make();
  swapItem(ed);
  (ed as unknown as { furnitureItem: unknown }).furnitureItem = { id: "b", type: "stool" };
  assert.equal(swapItem(ed), null);
  await Promise.resolve();
  assert.equal(ed._itemPicker, false);
});

test("where the library cannot stand the list in the panel stays", () => {
  for (const over of [{ _wallView: true }, { topic: "energy" }, { _tool: "wall" }, { selection: () => [1, 2] }]) assert.equal(swapItem(make(over).ed), null);
});
