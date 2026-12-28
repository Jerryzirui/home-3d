// Whose a lit screen, a glow or a click is (#907): the height counts.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Floor } from "../model.ts";
import { itemNear } from "./item-near.ts";

const item = (id: string, type: string, x: number, z: number, w: number, d: number, h: number, more = {}) => ({ id, type, x, z, rotation: 0, w, d, h, variant: null, ...more });
const floor = (...furniture: object[]) => ({ rooms: [], furniture, height: 2.6 }) as unknown as Floor;
const board = item("board", "sideboard", 2, 0.25, 1.8, 0.45, 0.5);

test("a television over a sideboard, and one that stands on it", () => {
  const hung = floor(board, item("tv", "tv_wall", 2, 0.05, 1.2, 0.08, 0.7, { mount_y: 0.95 }));
  assert.equal(itemNear(hung, 2, 1.3, 0.12), "tv");
  assert.equal(itemNear(hung, 2, 0.3, 0.48), "board", "the sideboard's own front");
  assert.equal(itemNear(hung, 1.35, 1.75, 0.1), "tv", "the glow round it");
  const standing = floor(board, item("tv", "tv", 2, 0.25, 1.1, 0.2, 0.65, { mount_y: 0.5 }));
  assert.equal(itemNear(standing, 2, 0.8, 0.36), "tv");
  // its glow falls on the sideboard: only what has a screen can own it
  assert.equal(itemNear(standing, 2, 0.45, 0.45), "board");
  assert.equal(itemNear(standing, 2, 0.45, 0.4, (f) => f.id === "tv"), "tv");
});

test("a fridge's doors are the fridge's, not the wall unit's over it or the worktop's beside it", () => {
  const kitchen = floor(item("fridge", "fridge_smart", 1, 0.35, 0.9, 0.7, 1.8), item("unit", "kitchen_wall", 1, 0.2, 0.9, 0.4, 0.4, { mount_y: 1.9 }), item("top", "kitchen", 1.9, 0.3, 0.9, 0.6, 0.9));
  assert.equal(itemNear(kitchen, 1.4, 1.2, 0.72), "fridge");
  assert.equal(itemNear(kitchen, 1, 2.1, 0.42), "unit");
  assert.equal(itemNear(kitchen, 1, 3.2, 0.3), null);
});
