// Where the labels of a chosen item go (lay-out.ts), and when a finger takes a wall (hold.ts).

import assert from "node:assert/strict";
import { test } from "node:test";
import { grip, held } from "./hold.ts";
import { awayFrom, layOut, placeKnob, type Ask, type Box } from "./lay-out.ts";
import type { HouseTool, Point } from "./types.ts";

const phone = { w: 390, h: 640 };
const over = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const boxes = (asks: Ask[], taken: Box[], about: Box | null, pic = phone) => layOut(asks, taken, about, pic).map((s, i) => ({ ...s, w: asks[i].w, h: asks[i].h }));
const clear = (all: Box[], taken: Box[], pic = phone) => {
  all.forEach((a, i) => {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= pic.w && a.y + a.h <= pic.h, `${i} in the picture ${JSON.stringify(a)}`);
    for (const b of [...all.slice(i + 1), ...taken]) assert.ok(!over(a, b), `${i}: ${JSON.stringify(a)} over ${JSON.stringify(b)}`);
  });
};
/** Knob, bar, reason, free place, angle, distance of an item in `about`. */
const asksOf = (about: Box, free = { x: about.x + about.w + 40, y: about.y + about.h }): Ask[] => {
  const top = { x: about.x + about.w / 2, y: about.y };
  const knob = { x: top.x, y: about.y + about.h + 50 };
  return [
    { p: knob, w: 22, h: 22, side: "on", gap: 0, fixed: true },
    { p: top, w: 291, h: 54, side: "over", gap: 14 },
    { p: top, w: 260, h: 34, side: "over", gap: 14 },
    { p: free, w: 170, h: 44, side: "on", gap: 8 },
    { p: knob, w: 40, h: 23, side: "right", gap: 19 },
    { p: { x: top.x + 30, y: knob.y }, w: 60, h: 26, side: "under", gap: 6 },
  ];
};

test("with room the bar is over the item and the angle beside the knob", () => {
  const about = { x: 500, y: 300, w: 100, h: 80 };
  const [knob, bar] = layOut(asksOf(about).slice(0, 2), [], about, { w: 1120, h: 790 });
  assert.deepEqual(knob, { x: 539, y: 419 });
  assert.deepEqual(bar, { x: 405, y: 232 });
  assert.deepEqual(layOut([asksOf(about)[4]], [], about, { w: 1120, h: 790 })[0], { x: 569, y: 419 });
});

test("nothing covers another label or a fixed button, wherever the item is", () => {
  const taken = [{ x: 150, y: 64, w: 228, h: 50 }, { x: 275, y: 118, w: 103, h: 40 }, { x: 12, y: 531, w: 44, h: 96 }, { x: 16, y: 8, w: 123, h: 44 }];
  for (const x of [0, 60, 150, 260, 330]) for (const y of [60, 140, 250, 360, 480]) {
    const about = { x, y, w: 60, h: 60 };
    const asks = asksOf(about);
    // the knob keeps clear itself (placeKnob)
    const knob = { x: Math.min(330, Math.max(80, x + 30)), y: Math.min(600, y + 110) };
    asks[0].p = asks[4].p = knob;
    const all = boxes(asks, taken, about);
    clear(all.slice(1), taken);
    for (const b of all.slice(1)) assert.ok(!over(all[0], b), "the knob is free");
  }
});

test("a phone's sheet and a small picture leave the bar in sight; it stays where it was while that is as good", () => {
  const pic = { w: 641, h: 271 };
  const taken = [{ x: 10, y: 10, w: 228, h: 50 }, { x: 10, y: 60, w: 103, h: 40 }, { x: 497, y: 69, w: 134, h: 134 }, { x: 12, y: 171, w: 44, h: 90 }];
  const about = { x: 280, y: 90, w: 60, h: 70 };
  clear(boxes(asksOf(about).slice(0, 3), taken, about, pic), taken, pic);
  const sheet = [{ x: 0, y: 330, w: 390, h: 310 }];
  clear(boxes(asksOf({ x: 160, y: 260, w: 70, h: 60 }).slice(1, 4), sheet, null), sheet);
  const [ask] = asksOf({ x: 160, y: 200, w: 70, h: 60 }).slice(1);
  const button = [{ x: 190, y: 130, w: 20, h: 10 }];
  assert.deepEqual(layOut([ask], button, null, phone)[0], { x: 50, y: 146 });
  assert.deepEqual(layOut([{ ...ask, last: { x: -145, y: -50 } }], button, null, phone)[0], { x: 50, y: 150 });
});

test("the knob keeps a finger's width from the item: the ring grows, or the knob goes round it", () => {
  const item = [{ x: 180, y: 280 }, { x: 220, y: 280 }, { x: 220, y: 330 }, { x: 180, y: 330 }];
  assert.equal(awayFrom({ x: 200, y: 300 }, item), 0);
  assert.equal(awayFrom({ x: 200, y: 350 }, item), 20);
  const at = (r: number) => ({ grow, slide }: { grow: number; slide: number }) => {
    const a = (slide * Math.PI) / 180;
    return { x: 200 - Math.sin(a) * r * grow, y: 320 + Math.cos(a) * r * 0.7 * grow };
  };
  const far = placeKnob(at(50), item, 44, [], phone, null);
  assert.ok(far.grow > 1 && far.slide === 0, JSON.stringify(far));
  assert.ok(awayFrom(at(50)(far)!, item) >= 44);
  assert.deepEqual(placeKnob(at(120), item, 44, [], phone, null), { grow: 1, slide: 0 });
  // a sheet lies where it would be
  const sheet = [{ x: 0, y: 360, w: 390, h: 280 }];
  const k = placeKnob(at(120), item, 44, sheet, phone, null);
  assert.ok(k.slide !== 0 && at(120)(k)!.y < 345, JSON.stringify(k));
  // it stays there while that serves, and comes back to the front once that is free
  assert.deepEqual(placeKnob(at(121), item, 44, sheet, phone, k), k);
  assert.equal(placeKnob(at(121), item, 44, [], phone, k).slide, 0);
});

test("a finger takes a wall by a hold or a clear pull; a flick over it moves nothing", () => {
  assert.equal(grip(22, 18), "flick");
  assert.equal(grip(14, 90), "hold");
  assert.equal(grip(6, 100), null);
  assert.equal(grip(6, 320), "hold");
  const run = (type: string, steps: [number, number][]) => {
    const log: string[] = [];
    let t = 0;
    const tool: HouseTool = { id: "w", press: () => ({ move: () => log.push("move"), drop: (m) => log.push(`drop ${m}`), cancel: () => log.push("cancel") }) };
    const at = (x: number) => ({ x, y: 0, type }) as Point;
    const d = held(tool, () => t).press!(null as never, at(0));
    assert.ok(d && d !== "view");
    for (const [x, ms] of steps) {
      t = ms;
      d.move(at(x));
    }
    d.drop(steps.length > 0);
    return log.join();
  };
  assert.equal(run("touch", [[22, 18], [45, 36], [68, 54], [90, 420]]), "cancel");
  assert.equal(run("touch", [[8, 60], [14, 110], [40, 200]]), "move,move,drop true");
  assert.equal(run("touch", []), "drop false");
  assert.equal(run("mouse", [[22, 18]]), "move,drop true");
});
