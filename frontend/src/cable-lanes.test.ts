import { test } from "node:test";
import assert from "node:assert/strict";
import { laneCables, type LanePiece } from "./cable-lanes.ts";

const inside = (_: string, [x, z]: readonly [number, number] | [number, number]) => x > 0 && x < 10 && z > 0 && z < 10;
/** A cable along these points of the plan. */
const way = (cable: string, pts: [number, number][], y = 0.03, half = 0.5): LanePiece[] => {
  let dist = 0;
  return pts.slice(1).map((p, i) => {
    const a = pts[i]!;
    const piece = { floorId: "g", cable, half, a: [a[0], y, a[1]] as const, b: [p[0], y, p[1]] as const, dist };
    dist += Math.hypot(p[0] - a[0], p[1] - a[1]);
    return piece;
  });
};
const place = (s: { a: readonly number[]; oa: readonly number[] }, lane = 0.2) => [s.a[0]! + s.oa[0]! * lane, s.a[2]! + s.oa[1]! * lane];

test("a cable alone stays where it is", () => {
  const pieces = way("feed", [[1, 0.1], [9, 0.1], [9, 5]]);
  const out = laneCables(pieces, inside);
  assert.equal(out.length, 2);
  assert.ok(out.every((s) => !s.oa[0] && !s.oa[1] && !s.ob[0] && !s.ob[1]));
});

test("two cables on one line get a lane each, a whole lane apart, both on the inner side of the outer wall", () => {
  const out = laneCables([...way("feed", [[1, 1], [1, 0.1], [9, 0.1], [9, 5]]), ...way("tree:a", [[2, 1], [2, 0.1], [8, 0.1], [8, 5]])], inside);
  const along = out.filter((s) => s.a[2] === 0.1 && s.b[2] === 0.1);
  const lanes = [...new Set(along.map((s) => Math.round(s.oa[1] * 100) / 100))].sort();
  assert.deepEqual(lanes, [0, 1]);
  // the inner cable of the bend keeps the inner lane: the two never cross
  assert.equal(along.find((s) => s.cable === "tree:a")!.oa[1], 1);
});

test("inside the house they share the middle, and stay side by side round a corner without crossing", () => {
  const out = laneCables([...way("feed", [[1, 5], [6, 5], [6, 9], [8, 9]]), ...way("tree:a", [[1, 5], [6, 5], [6, 9], [3, 9]])], inside);
  const second = out.filter((s) => s.a[0] === 6 && s.b[0] === 6);
  // down along x = 6 the feed turns to the right end (x = 8), the tree to x = 3
  const side = (c: string) => second.find((s) => s.cable === c)!.oa[0];
  assert.equal(side("feed"), 0.5);
  assert.equal(side("tree:a"), -0.5);
  const first = out.filter((s) => s.b[0] === 6 && s.b[2] === 5);
  // the feed takes the outer lane of the bend: up along z = 5 it lies on the upper side
  assert.ok(first.find((s) => s.cable === "feed")!.ob[1] < 0);
  assert.ok(first.find((s) => s.cable === "tree:a")!.ob[1] > 0);
});

test("the ends stay at their devices: a cable leaves its lane on the last bit only", () => {
  const out = laneCables([...way("feed", [[1, 5], [6, 5]]), ...way("tree:a", [[1, 5], [9, 5]])], inside);
  for (const c of ["feed", "tree:a"]) {
    const mine = out.filter((s) => s.cable === c);
    assert.deepEqual(place(mine[0]!), [1, 5]);
    assert.deepEqual([...mine.at(-1)!.ob], [0, 0]);
    assert.equal(mine.length, 3);
    // the light runs on from piece to piece
    assert.ok(mine.every((s, i) => !i || s.dist > mine[i - 1]!.dist));
  }
});

test("a crossing, another floor and a cable up under the roof are no shared way", () => {
  const out = laneCables([...way("feed", [[1, 5], [9, 5]]), ...way("tree:a", [[5, 1], [5, 9]]), ...way("solar:x", [[1, 5], [9, 5]], 2.6), ...way("inv:y", [[1, 5], [9, 5]]).map((p) => ({ ...p, floorId: "u" }))], inside);
  assert.ok(out.every((s) => !s.oa[0] && !s.oa[1]));
});

test("cables laid by hand along the two sides of one wall are apart as well", () => {
  const out = laneCables([...way("feed", [[1, 5], [9, 5.05]]), ...way("tree:a", [[2, 5.24], [8, 5.24]])], inside);
  const n = (c: string) => out.filter((s) => s.cable === c)[1]!.oa[1];
  assert.ok(n("tree:a") - n("feed") > 0.9);
});
