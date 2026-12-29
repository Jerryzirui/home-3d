// The editor's panels, labels and lists (#917, #920): what a type card keeps, how far a typed place may lie, a lamp that is
// on without a brightness, names that stand aside for a device, and a bar that keeps off a resting sheet.
import assert from "node:assert/strict";
import { test } from "node:test";
import { brightnessOf, lightGlow } from "../devices.ts";
import type { Building } from "../model.ts";
import { OPENING_CARDS, openingCardPatch } from "../opening-cards.ts";
import type { HassEntity } from "../types.ts";
import { nearPlan } from "./editor/helpers.ts";
import { barPlace } from "./editor/item-bar-view.ts";
import { meet, offMarks, type Box } from "./editor3d/lay-out.ts";

const card = (id: string) => OPENING_CARDS.find((c) => c.id === id)!;

test("a double window keeps the size that was set; a terrace door brings its own", () => {
  const o = { type: "window", leaves: 1, width: 1.35, height: 1.05, sill: 1.1, shape: null } as never;
  const double = openingCardPatch(o, card("window_double"), 2.5);
  for (const k of ["width", "height", "sill"] as const) assert.ok(double[k] === undefined || double[k] === (o as Record<string, unknown>)[k], k);
  assert.equal(double.leaves, 2);
  assert.equal(openingCardPatch(o, card("terrace"), 2.5).sill, 0);
});

test("a typed place stays near the plan; what lies further out already may stay", () => {
  const doc = { floors: [{ rooms: [{ points: [[0, 0], [10, 0], [10, 8], [0, 8]] }], outdoor: [], walls: [] }] } as unknown as Building;
  assert.equal(nearPlan(doc, 0, 1010.4, 5), 40);
  assert.equal(nearPlan(doc, 1, -500, 5), -30);
  assert.equal(nearPlan(doc, 0, 25, 5), 25);
  assert.equal(nearPlan(doc, 0, 90, 80), 80);
});

test("a lamp that is on with brightness 0 has no brightness and glows as normal", () => {
  assert.equal(brightnessOf({ brightness: 0 }), null);
  assert.equal(brightnessOf({ brightness: 128 }), 128);
  assert.equal(lightGlow({ entity_id: "light.a", state: "on", attributes: { brightness: 0 } } as unknown as HassEntity)!.level, 1);
});

test("a room's name goes the shortest way off a device, stays there, and never far", () => {
  const name: Box = { x: 100, y: 100, w: 80, h: 28 };
  const pin: Box = { x: 130, y: 118, w: 34, h: 34 };
  const dy = offMarks(name, [pin]);
  assert.ok(dy < 0 && dy > -28 && !meet({ ...name, y: name.y + dy }, pin));
  assert.equal(offMarks(name, []), 0);
  assert.equal(offMarks(name, [{ ...pin, y: 104 }], 45), 45);
  assert.equal(offMarks(name, [{ x: 0, y: 0, w: 400, h: 400 }]), 0);
});

test("the bar of an item low on the plan goes over it when a sheet lies on the lower edge", () => {
  const item = { x0: 200, x1: 240, y0: 90, y1: 150 };
  const bar = { w: 200, h: 54 };
  assert.ok(barPlace(item, { w: 800, h: 260 }, bar, 146)!.below);
  const at = barPlace(item, { w: 800, h: 260 - 78 }, bar, 146)!;
  assert.ok(at.y + bar.h <= 182);
});
