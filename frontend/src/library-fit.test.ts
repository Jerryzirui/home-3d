// "Fits the room", the groups, sizes and the order of the furniture library (#912), the pull of a card, a finger's mark (#915).
import assert from "node:assert/strict";
import { test } from "node:test";
import { pullOf } from "./components/library-drag.ts";
import { rimFor } from "./components/editor3d/small.ts";
import { fitsSpace, roomSpace } from "./library-fit.ts";
import { GROUPS, groupForRoom, groupOf, KINDS, sortEntries, type LibraryEntry } from "./library-index.ts";
import type { Vec2 } from "./model.ts";

const box: Vec2[] = [[0, 0], [4, 0], [4, 3], [0, 3]];

test("a room holds what is no longer, deeper or higher than it, either way round", () => {
  const room = roomSpace(box, 2.4);
  assert.deepEqual(room.spans, [[4, 3]]);
  assert.ok(fitsSpace([3, 4, 2], room) && fitsSpace([4, 3, 2.4], room));
  assert.ok(!fitsSpace([4.1, 1, 1], room) && !fitsSpace([3.5, 3.5, 1], room) && !fitsSpace([1, 1, 2.5], room));
  assert.ok(!fitsSpace([3.95, 1, 1], roomSpace(box, 2.4, 0.1)), "the walls take their part");
});

test("an L-shaped room: along either arm, not across the corner", () => {
  const room = roomSpace([[0, 0], [5, 0], [5, 2.5], [2, 2.5], [2, 6], [0, 6]], 2.5);
  assert.deepEqual([...room.spans].sort(), [[5, 2.5], [6, 2]]);
  assert.ok(!fitsSpace([5, 2.6, 1], room) && !fitsSpace([6, 2.5, 1], room));
});

test("a turned room and one with a slanted wall are measured along their longest wall", () => {
  const a = Math.PI / 6;
  const turned = box.map(([x, z]): Vec2 => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]);
  assert.ok(fitsSpace([3.99, 2.99, 1], roomSpace(turned, 2.4)));
  const slanted = roomSpace([[0, 0], [4, 0], [2, 3], [0, 3]], 2.4);
  assert.ok(fitsSpace([2, 3, 1], slanted) && fitsSpace([3, 1, 1], slanted) && !fitsSpace([3.9, 2, 1], slanted));
});

test("a round room with many corners is answered at once", () => {
  const round = Array.from({ length: 90 }, (_, i): Vec2 => [3 * Math.cos((i * Math.PI) / 45), 3 * Math.sin((i * Math.PI) / 45)]);
  const t = performance.now();
  const room = roomSpace(round, 2.4);
  assert.ok(performance.now() - t < 1000);
  assert.ok(fitsSpace([3, 3, 1], room) && !fitsSpace([5.9, 3, 1], room));
});

test("every kind is in a group, every room opens one that is there", () => {
  for (const k of KINDS) assert.ok(GROUPS.includes(groupOf(k)), k);
  assert.equal(groupForRoom("kitchen"), "kitchen");
  assert.equal(groupForRoom(null), "sofa");
});

test("the order: as found, by name, by size", () => {
  const e = (label: string, w: number) => ({ label, size: [w, 1, 1] }) as unknown as LibraryEntry;
  const list = [e("Shelf 10", 2), e("shelf 2", 3), e("Bed", 1)];
  const by = (s: Parameters<typeof sortEntries>[1]) => sortEntries(list, s).map((x) => x.label);
  assert.deepEqual(by("best"), ["Shelf 10", "shelf 2", "Bed"]);
  assert.deepEqual(by("name"), ["Bed", "shelf 2", "Shelf 10"]);
  assert.deepEqual(by("small"), ["Bed", "Shelf 10", "shelf 2"]);
  assert.deepEqual(by("large"), ["shelf 2", "Shelf 10", "Bed"]);
});

test("a finger scrolls along the list and pulls a card across it; a mouse pulls every way", () => {
  assert.equal(pullOf(3, 3, true, false), null);
  assert.equal(pullOf(2, 14, true, false), "scroll");
  assert.equal(pullOf(14, 2, true, false), "pull");
  assert.equal(pullOf(14, 2, true, true), "scroll");
  assert.equal(pullOf(2, -14, true, true), "pull");
  assert.equal(pullOf(2, 14, true, true), "scroll", "down is the sheet's");
  assert.equal(pullOf(0, 14, false, false), "pull");
});

test("a mark reaches out from under a finger at every zoom, but not over the whole room", () => {
  assert.equal(rimFor(0.01, false, 0.06), 0.06);
  assert.equal(rimFor(0.01, true, 0.06), 0.26);
  assert.equal(rimFor(0.001, true, 0.06), 0.06);
  assert.equal(rimFor(0.1, true, 0.06), 0.6);
});
