// What the power flow says over the picture (#871): who carries a label, that no label lies over another, the key, and
// what a home hears that has nothing to show yet.

import assert from "node:assert/strict";
import { test } from "node:test";
import type { EnergySummary } from "./energy.ts";
import { comesIn, crosses, placeWell, flowGap, flowKey, FLOW_IDLE, namedUsers, NAMED, passedOver, placeLabels, leader, type FlowUser, type LabelWish, type Placed, type Rect } from "./flow-view.ts";
import { emptyBuilding } from "./model.ts";
import { sourceDrops } from "./plan2d/scene.ts";
import type { HomeAssistant } from "./types.ts";

const user = (id: string, watts: number, more: Partial<FlowUser> = {}): FlowUser => ({ id, name: id, watts, floorId: "g", roomId: "kitchen", x: 0, z: 0, car: false, power: id, ...more });
const whole = { floorId: null, roomId: null };
const hass = { language: "en", states: {}, entities: {} } as unknown as HomeAssistant;
const now = (e: Partial<EnergySummary>): EnergySummary => ({ grid: null, solar: null, battery: null, soc: null, tariff: null, consumption: null, ...e });

test("the whole house names the biggest users: fewer on a phone, no small talk, a charging car first", () => {
  const users = [user("oven", 1700), user("hob", 640), user("tv", 165), user("pc", 240), user("fridge", 110), user("router", 14), user("lamp", 0)].sort((x, y) => y.watts - x.watts);
  assert.deepEqual(namedUsers(users, { ...whole, wide: false }), ["oven", "hob", "pc"]);
  assert.deepEqual(namedUsers(users, { ...whole, wide: true }), ["oven", "hob", "pc", "tv", "fridge"]);
  assert.equal(NAMED.narrow < NAMED.wide, true);
  // 14 W beside 1.7 kW is nothing to say from afar, however few there are
  assert.deepEqual(namedUsers([user("oven", 1700), user("router", 14)], { ...whole, wide: true }), ["oven"]);
  assert.deepEqual(namedUsers([user("oven", 1700), user("car", 1400, { car: true })], { ...whole, wide: false })[0], "car");
  assert.deepEqual(namedUsers([], { ...whole, wide: false }), []);
});

test("an open floor and an open room name their own users, the smaller ones too, a few watts of nobody", () => {
  const users = [user("oven", 1700), user("bed", 60, { floorId: "u", roomId: "bed" }), user("pc", 40, { roomId: "office" }), user("hood", 24), user("router", 14)];
  assert.deepEqual(namedUsers(users, { floorId: "g", roomId: null, wide: false }), ["oven", "pc", "hood"]);
  assert.deepEqual(namedUsers(users, { floorId: "g", roomId: "kitchen", wide: false }), ["oven", "hood"]);
  // on a phone the smallest gives way to the names of two boards
  assert.equal(namedUsers([user("a", 900), user("b", 800), user("c", 700)], { ...whole, wide: false, boards: true }).length, NAMED.narrow - 1);
});

test("two users of nearly the same size do not take the last label from each other at every reading", () => {
  const with4 = (a: number, b: number) => [user("x", 900), user("y", 800), user("a", a), user("b", b)].sort((p, q) => q.watts - p.watts);
  assert.deepEqual(namedUsers(with4(300, 310), { ...whole, wide: false }, new Set(["x", "y", "a"])), ["x", "y", "a"]);
  assert.deepEqual(namedUsers(with4(300, 400), { ...whole, wide: false }, new Set(["x", "y", "a"])), ["x", "y", "b"]);
});

const area = { left: 0, top: 0, right: 344, bottom: 500 };
const box = (w: LabelWish, at: { left: number; top: number }): Rect => ({ left: at.left, top: at.top, right: at.left + w.w, bottom: at.top + w.h });
const over = (a: Rect, b: Rect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

test("labels lie over no other label, no bar and no other label's point, and stay on the picture", () => {
  const wishes = Array.from({ length: 9 }, (_, i): LabelWish => ({ key: `k${i}`, x: 120 + (i % 3) * 22, y: 200 + Math.floor(i / 3) * 18, w: 118, h: 26 }));
  const bar = { left: 0, top: 0, right: 344, bottom: 150 };
  const got = placeLabels(wishes, area, [bar]);
  assert.ok(got.size >= 3, `${got.size} found a place`);
  const boxes = wishes.filter((w) => got.has(w.key)).map((w) => ({ w, r: box(w, got.get(w.key)!) }));
  for (const { w, r } of boxes) {
    assert.ok(r.left >= 0 && r.right <= 344 && r.top >= 0 && r.bottom <= 500, w.key);
    assert.equal(over(r, bar), false, w.key);
    for (const o of boxes) if (o.w !== w) assert.equal(over(r, o.r), false, `${w.key} over ${o.w.key}`);
    // the line to a label's point does not run behind another one
    for (const o of boxes) if (o.w !== w) for (let t = 0; t <= 1; t += 0.02) {
      const [x0, y0, x1, y1] = leader(o.w.x, o.w.y, o.r);
      const [x, y] = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
      assert.equal(x > r.left && x < r.right && y > r.top && y < r.bottom, false, `the line of ${o.w.key} behind ${w.key}`);
    }
    for (const o of wishes) if (o !== w) assert.equal(o.x > r.left && o.x < r.right && o.y > r.top && o.y < r.bottom, false, `${w.key} over the point of ${o.key}`);
  }
  // a label keeps the place it has while that is free
  const again = placeLabels(wishes, area, [bar], new Map([...got].map(([k, v]) => [k, v.way])));
  assert.deepEqual([...again.keys()].slice(0, 3), [...got.keys()].slice(0, 3));
});

test("after a turn the labels stay beside their points while that place is good; only what has to move does (round 6, 5)", () => {
  const wishes = Array.from({ length: 6 }, (_, i): LabelWish => ({ key: `k${i}`, x: 40 + (i % 2) * 180, y: 110 + Math.floor(i / 2) * 110, w: 100, h: 26, must: i < 3 }));
  const first = placeWell(wishes, area, [], new Map(), []);
  assert.equal(first.places.size, 6);
  const old = (w: LabelWish) => { const at = first.places.get(w.key)!; return { dx: at.left - w.x, dy: at.top - w.y, cost: at.cost }; };
  // the house has turned a little: every point is somewhere else, and one comes to stand where a bar is
  const turned = wishes.map((w, i) => ({ ...w, x: w.x + 9 + i, y: w.y - 7, old: old(w) }));
  const beside = (p: Placed) => turned.map((w) => { const at = p.places.get(w.key)!; return Math.abs(at.left - w.x - w.old.dx) + Math.abs(at.top - w.y - w.old.dy) < 0.01; });
  assert.deepEqual(beside(placeWell(turned, area, [], new Map(), [])), [true, true, true, true, true, true]);
  const at = turned[5]!, bar = { left: at.x + at.old.dx, top: at.y + at.old.dy, right: at.x + at.old.dx + 100, bottom: at.y + at.old.dy + 26 };
  assert.deepEqual(beside(placeWell(turned, area, [bar], new Map(), [])), [true, true, true, true, true, false]);
  // a new label finds its place round the others
  const more = placeWell([...turned, { key: "new", x: 170, y: 40, w: 90, h: 26, must: true }], area, [], new Map(), []);
  assert.ok(more.places.has("new"));
  assert.ok(beside(more).every(Boolean));
});

const cable = (x0: number, y0: number, x1: number, y1: number, main = true) => ({ x0, y0, x1, y1, half: 6, main });

test("no label lies on a thick cable; a thin one is left free where there is room", () => {
  const cables = [cable(0, 200, 344, 200), cable(170, 0, 170, 500), cable(0, 260, 344, 260, false)];
  const wishes: LabelWish[] = [1, 2, 3, 4].map((n) => ({ key: `u${n}`, x: 150 + n * 12, y: 190 + n * 6, w: 110, h: 28, must: n < 3 }));
  const got = placeLabels(wishes, area, [], new Map(), cables);
  assert.ok(got.has("u1") && got.has("u2"));
  for (const w of wishes) {
    const at = got.get(w.key);
    if (!at) continue;
    const b = box(w, at);
    for (const c of cables.filter((x) => x.main)) assert.ok(!crosses([c.x0, c.y0, c.x1, c.y1], b), w.key);
  }
});

test("a label that would end far away: another one chooses first, if that is better for all", () => {
  const wishes: LabelWish[] = [{ key: "battery", x: 60, y: 200, w: 80, h: 28, must: true }, { key: "board", x: 62, y: 230, w: 110, h: 28, must: true }];
  const long = (got: Map<string, { left: number; top: number }>) => wishes.reduce((n, w) => {
    const b = box(w, got.get(w.key)!);
    return Math.max(n, Math.hypot(Math.max(b.left - w.x, 0, w.x - b.right), Math.max(b.top - w.y, 0, w.y - b.bottom)));
  }, 0);
  const taken: Rect[] = [{ left: 0, top: 0, right: 344, bottom: 150 }, { left: 0, top: 262, right: 344, bottom: 500 }];
  const one = placeLabels(wishes, area, taken), two = placeWell(wishes, area, taken, new Map(), []);
  assert.ok(long(two.places) <= long(one));
  // on the way the order stays
  assert.deepEqual(placeWell(wishes, area, taken, new Map(), [], ["board"], true).ahead, ["board"]);
});

test("the grid's cable begins outside of the picture: its label stands where the cable comes in", () => {
  const cables = [cable(100, 900, 100, 700), cable(100, 700, 100, 300), cable(100, 300, 200, 300)];
  const at = comesIn({ x: 100, y: 900 }, area, cables)!;
  assert.deepEqual([at.x, Math.round(at.y / 4)], [100, 125]);
  assert.deepEqual(comesIn({ x: 50, y: 50 }, area, cables), { x: 50, y: 50 });
  assert.equal(comesIn({ x: 300, y: 900 }, area, cables), null);
});

test("a label somebody opened gets a place even where its point has none", () => {
  const bar = { left: 0, top: 0, right: 344, bottom: 260 };
  const wish: LabelWish = { key: "board", x: 40, y: 60, w: 210, h: 160 };
  assert.equal(placeLabels([wish], area, [bar]).size, 0);
  const at = placeLabels([{ ...wish, must: true, asked: true }], area, [bar]).get("board")!;
  assert.ok(at.top >= 260 && at.top + 160 <= 500);
});

test("a free place further off beats one on a cable; no label's line runs across a feed, or too far", () => {
  const wish: LabelWish = { key: "grid", x: 40, y: 200, w: 80, h: 28, must: true };
  // thin cables all round the point, the free sky above them
  const thin = [120, 150, 180, 210, 240].map((y) => cable(0, y, 344, y, false));
  const at = placeLabels([wish], area, [], new Map(), thin).get("grid")!;
  assert.ok(thin.every((c) => !crosses([c.x0, c.y0, c.x1, c.y1], box(wish, at))), "no cable under it");
  // everything on this side of a feed is taken: it has no label rather than a line across the feed
  const feed = { ...cable(0, 240, 344, 240), feed: true };
  const bar = { left: 0, top: 0, right: 344, bottom: 210 };
  assert.equal(placeLabels([wish], area, [bar], new Map(), [feed]).size, 0);
  assert.equal(placeLabels([wish], area, [bar], new Map(), [{ ...feed, feed: false }]).size, 1);
  assert.equal(placeLabels([wish], area, [{ left: 0, top: 0, right: 344, bottom: 440 }]).size, 0, "too far away");
});

test("on a large screen too no label's line is longer than its limit: rather no label (round 5, 12)", () => {
  const wide = { left: 0, top: 0, right: 1440, bottom: 900 };
  const wishes: LabelWish[] = Array.from({ length: 14 }, (_, i) => ({ key: `u${i}`, x: 700 + (i % 5) * 9, y: 430 + Math.floor(i / 5) * 9, w: 120, h: 28, must: i < 3 }));
  const { places } = placeWell(wishes, wide, [], new Map(), []);
  for (const w of wishes.filter((x) => places.has(x.key))) {
    const [x0, y0, x1, y1] = leader(w.x, w.y, box(w, places.get(w.key)!));
    assert.ok(Math.hypot(x1 - x0, y1 - y0) <= 131, `${w.key}: ${Math.hypot(x1 - x0, y1 - y0)}`);
  }
  assert.ok(places.size < wishes.length && ["u0", "u1", "u2"].every((k) => places.has(k)), "the least important ones go");
});

test("the key has a row for what the home has, and says plainly which way it goes", () => {
  const b = emptyBuilding();
  const rows = (e: Partial<EnergySummary>) => flowKey(hass, b, now(e)).map((r) => `${r.label} ${r.watts} ${r.on ? (r.takes ? "takes" : "gives") : "rests"}`);
  assert.deepEqual(rows({ solar: 5200, battery: -1800, grid: -2000, soc: 81 }), ["Solar 5200 gives", "Battery charging 1800 takes", "To the grid 2000 takes"]);
  assert.deepEqual(rows({ solar: 0, battery: 2400, grid: 1200 }), ["Solar 0 rests", "From the battery 2400 gives", "From the grid 1200 gives"]);
  assert.deepEqual(rows({ grid: 300 }), ["From the grid 300 gives"]);
  // sensors that report at different moments never meet at zero
  assert.deepEqual(flowKey(hass, b, now({ battery: FLOW_IDLE - 1, grid: -(FLOW_IDLE - 1) })).map((r) => r.on), [false, false]);
});

test("a home without a board, and one without a sensor, hears what is missing", () => {
  assert.equal(flowGap(false, now({ grid: 100 }), []), "meter");
  assert.equal(flowGap(true, now({}), []), "sensor");
  assert.equal(flowGap(true, now({ grid: 0 }), []), null);
  assert.equal(flowGap(true, now({}), [{ id: "p", powerEntity: "p", floorId: "g", x: 0, z: 0, power: 5 }]), null);
});

test("the plan's cables carry each source's light in its share, the smallest one too", () => {
  const counts = (solar: number, battery: number, grid: number) => sourceDrops({ solar, battery, grid }).map((d) => `${d.source} ${d.count}`);
  assert.deepEqual(counts(1, 0, 0), ["solar 4"]);
  assert.deepEqual(counts(0, 0.66, 0.34), ["battery 3", "grid 1"]);
  assert.deepEqual(counts(0.95, 0.05, 0), ["solar 3", "battery 1"]);
  assert.deepEqual(counts(0, 0, 0.01), [], "nothing flows");
});

test("a small user does not speak where a bigger one has no word", () => {
  assert.equal(passedOver(["dryer", "desk", "lamp"], new Set(["desk"])), "dryer");
  assert.equal(passedOver(["dryer", "desk", "lamp"], new Set(["dryer", "desk"])), undefined, "the smallest one gives way");
  assert.equal(passedOver(["dryer"], new Set()), undefined);
});
