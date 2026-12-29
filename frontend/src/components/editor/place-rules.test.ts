// The rules of #910 and #914: what is a bad place, what is a normal home, where is the nearest free place.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { generateWalls } from "../../geometry/walls.ts";
import { stairHoleParts } from "../../geometry/stair-holes.ts";
import { snapToWall } from "../../geometry/snap.ts";
import { furnitureFootprint, type Building, type Floor, type Furniture, type Vec2 } from "../../model.ts";
import { setPlanRecipes } from "../../packs.ts";
import { depth, Places, warningsOf } from "./place-rules.ts";

const demo = JSON.parse(readFileSync(new URL("../../../../custom_components/home_3d/sample/sample-home.json", import.meta.url), "utf8")) as Building;
setPlanRecipes(demo.recipes);
const ground = demo.floors[0];
const it = (floor: Floor, id: string) => floor.furniture.find((f) => f.id === id)!;
const put = (id: string, at: Partial<Furniture>, floor = ground): Floor => ({ ...floor, furniture: floor.furniture.map((f) => (f.id === id ? { ...f, ...at } : f)) });
const add = (...items: Partial<Furniture>[]): Floor => ({ ...ground, furniture: [...ground.furniture, ...items.map((f, i) => ({ id: `new_${i}`, rotation: 0, variant: null, ...f }) as Furniture)] });
const say = (floor: Floor, pairs: string[] = []) => warningsOf(new Places(demo.settings, floor), pairs).map((w) => w.key);

test("a furnished home gives no warning", () => {
  for (const floor of demo.floors) {
    const { warnings } = generateWalls(floor.rooms, { exterior: demo.settings.wall_exterior, interior: demo.settings.wall_interior }, floor.walls ?? []);
    assert.deepEqual(say(floor, warnings), [], floor.name);
  }
});

test("a chair in front of a door blocks it, and says to which room the door leads", () => {
  const floor = add({ type: "armchair", x: 8.6, z: 2, w: 0.85, d: 0.85, h: 0.8 });
  const p = new Places(demo.settings, floor);
  assert.deepEqual(p.troubles(it(floor, "new_0")), [{ kind: "door", id: "opening_v8uu9bmz", to: "room_4ag97qj0" }]);
  const by = p.nearest([it(floor, "new_0")])!;
  assert.ok(by && Math.hypot(by[0], by[1]) < 1.5, JSON.stringify(by));
  assert.deepEqual(p.troubles({ ...it(floor, "new_0"), x: 8.6 + by[0], z: 2 + by[1] }), []);
  // a mat there blocks nothing, and neither does a picture beside the door
  assert.deepEqual(say(add({ type: "rug", x: 8.6, z: 2, w: 0.8, d: 0.5, h: 0.01 })), []);
});

test("a sideboard in the kitchen units is one warning, about the piece to move", () => {
  const floor = put("demo_28", { x: 5.6, z: 0.6, rotation: 0 });
  const [first, ...more] = say(floor);
  assert.ok(first.startsWith("item:demo_28:") && !more.length, [first, ...more].join());
  // put aside, the next thing it stands in comes, or nothing
  assert.ok(!warningsOf(new Places(demo.settings, floor), [], new Set([first])).some((w) => w.key === first));
  assert.equal(say(add({ type: "coffee_table", x: 11.4, z: 3.9, w: 0.6, d: 0.6, h: 0.42 })).length, 1);
});

test("what belongs together is no warning", () => {
  for (const [name, floor] of Object.entries({
    "a chair pushed under the table": put("demo_16", { z: 2.7 }),
    "the coffee table in the open corner of the sofa": put("demo_3", { x: 9.7, z: 2.6 }),
    "a rug under everything": add({ type: "rug", x: 10, z: 2.5, w: 3.5, d: 4, h: 0.01 }),
    "a television and a lamp on the sideboard": add({ type: "lamp_table", x: 9.6, z: 0.22, w: 0.28, d: 0.28, h: 0.45 }, { type: "pack:amluto.living:smart_speaker", x: 10, z: 0.22, mount_y: 0.45, w: 0.1, d: 0.1, h: 0.2 }),
    "a wall unit over the units": add({ type: "kitchen_wall", x: 5.2, z: 0.175, w: 0.8, d: 0.35, h: 0.7 }),
    "a radiator behind a sofa": add({ type: "radiator", x: 10.6, z: 4.38, rotation: 180, w: 1, d: 0.1, h: 0.6 }),
    "a pendant in front of a door": add({ type: "lamp_pendant", x: 8.4, z: 2, w: 0.4, d: 0.4, h: 0.8 }),
    "two parts of a block": add({ type: "shelf", x: 10, z: 7, w: 0.9, d: 0.35, h: 1.9, group: "g" }, { type: "shelf", x: 10.1, z: 7, w: 0.9, d: 0.35, h: 1.9, group: "g" }),
    "a bin under the desk": add({ type: "waste_bin", x: 9.9, z: 5, w: 0.3, d: 0.3, h: 0.35 }),
  })) assert.deepEqual(say(floor), [], name);
});

test("a chair goes under a table by its seat; an armchair in a desk and two seats in each other are said", () => {
  const holes = (floor: Floor, id: string, own?: Vec2[][]) => new Places(demo.settings, floor, [], own).troubles(it(floor, id)).map((t) => `${t.kind}:${t.id}`);
  assert.deepEqual(holes(put("furniture_spxie95a", { z: 5.45 }), "furniture_spxie95a"), [], "its seat under the desk");
  assert.deepEqual(holes(put("furniture_spxie95a", { z: 5.0 }), "furniture_spxie95a"), ["item:furniture_uv9k0qhy"], "its back through the desk");
  assert.deepEqual(holes(put("demo_52", { x: 10.2, z: 5.4 }), "demo_52").filter((t) => t.includes("uv9")), ["item:furniture_uv9k0qhy"]);
  assert.ok(holes(put("demo_52", { x: 10.5, z: 5.9 }), "demo_52").includes("item:furniture_spxie95a"), "the armchair in the office chair");
  assert.deepEqual([holes(put("demo_16", { x: 6.3, z: 2.4 }), "demo_16"), holes(put("demo_17", { x: 6.3, z: 2.4, rotation: 0 }), "demo_17")], [[], ["item:demo_16"]]);
  for (const type of ["chair", "office_chair"]) {
    const under = (z: number) => holes(add({ type: "table", x: 9.7, z: 6.9, w: 1.4, d: 0.8, h: 0.75 }, { type, x: 9.7, z, w: 0.5, d: 0.5, h: 0.9, rotation: 180 }), "new_1");
    assert.deepEqual(under(7.2), [], type);
    assert.deepEqual(under(6.9), ["item:new_0"], type);
  }
});

test("two tables in each other are said, though their tops are thin; a copy stands clear of the first one", () => {
  const copy = { ...it(ground, "demo_3"), id: "copy" };
  const at = (z: number) => new Places(demo.settings, ground).troubles({ ...copy, z }).map((t) => t.id);
  assert.ok(at(2.1).includes("demo_3"), "35 cm apart, 70 cm deep");
  const by = new Places(demo.settings, ground).nearest([copy], ground, 0.001)!;
  assert.ok(Math.abs(by[0]) >= 1.3 - 1e-6 || Math.abs(by[1]) >= 0.7 - 0.05, JSON.stringify(by));
});

test("nothing stands over a hole in the floor: a stairwell, the stairs from below", () => {
  const upper = demo.floors[1];
  const holes = stairHoleParts(demo.floors, upper);
  assert.ok(holes.length, "the stairs of the ground floor");
  const [x, z] = [0, 1].map((i) => holes.flat().reduce((s, p) => s + p[i], 0) / holes.flat().length);
  const over = put("furniture_conap1c8", { x, z }, upper);
  const p = new Places(demo.settings, over, [], holes);
  assert.ok(p.troubles(it(over, "furniture_conap1c8")).some((t) => t.kind === "hole"));
  const by = p.nearest([it(over, "furniture_conap1c8")]);
  if (by) assert.deepEqual(p.troubles({ ...it(over, "furniture_conap1c8"), x: x + by[0], z: z + by[1], rotation: it(over, "furniture_conap1c8").rotation + (by[2] ?? 0) }), []);
  assert.deepEqual(warningsOf(new Places(demo.settings, upper, [], holes)), [], "the furnished floor");
});

test("a wardrobe in a wall, a device outside, rooms that overlap", () => {
  const floor = add({ type: "wardrobe", x: 3.9, z: 4.5, w: 0.9, d: 0.6, h: 2.1 });
  assert.ok(say(floor).some((k) => k.startsWith("wall:new_0")));
  const away = { ...ground, placements: [{ entity_id: "sensor.far", x: 40, z: 40, y: null }, { entity_id: "camera.wall", x: 12.3, z: 2, y: 2 }] } as Floor;
  assert.deepEqual(say(away), ["device:sensor.far"]);
  assert.deepEqual(say(ground, ["overlap:room_qny9ewzk:room_4ag97qj0", "overlap:room_4ag97qj0:room_qny9ewzk", "overlap:gone:room_4ag97qj0"]), ["rooms:room_4ag97qj0:room_qny9ewzk"]);
  // a room laid across others: the rooms are said, not each piece of furniture its walls now cross
  const [r] = ground.rooms;
  const across = { ...ground, rooms: [...ground.rooms, { ...r, id: "copy", points: r.points.map(([x, z]) => [x + 1, z + 0.5]) }] } as Floor;
  const said = say(across);
  assert.ok(said.length && said.every((k) => k.startsWith("rooms:") && k.includes("copy")), said.join());
});

test("the nearest place keeps a piece at its wall, and a full room has none", () => {
  const floor = add({ type: "shelf", x: 11.2, z: 7.8, rotation: 180, w: 0.9, d: 0.35, h: 1.9 }, { type: "wardrobe", x: 11, z: 7.7, rotation: 180, w: 1, d: 0.6, h: 2.1 });
  const to = new Places(demo.settings, floor).nearest([it(floor, "new_0")])!;
  assert.ok(to[0] !== 0 && Math.abs(to[1]) < 0.03, JSON.stringify(to));
  const big = add({ type: "wardrobe", x: 7, z: 5.5, w: 1.9, d: 1.9, h: 2 });
  assert.equal(new Places(demo.settings, big).nearest([it(big, "new_0")]), null);
});

test("the distance to what is next to it", () => {
  const floor = { ...add({ type: "armchair", x: 9, z: 6.8, w: 0.8, d: 0.8, h: 0.8 }), openings: [] } as Floor;
  floor.furniture = floor.furniture.slice(-1);
  // to the wall between the rooms, 0.12 thick
  assert.equal(new Places(demo.settings, floor).gap(floor.furniture[0])!.m.toFixed(2), "0.54");
  assert.equal(depth([[0, 0], [1, 0], [1, 1], [0, 1]], [[0.9, 0], [2, 0], [2, 1], [0.9, 1]]).toFixed(2), "0.10");
});

test("what hangs is looked at too: in the wall, through it, over a window (#917)", () => {
  const troubles = (item: Partial<Furniture>) => { const f = add(item); return new Places(demo.settings, f).troubles(it(f, "new_0")).map((t) => t.kind); };
  // the outer wall of the kitchen at z = 0, its window from 6.1 to 7.6
  const picture = { type: "pack:amluto.decor:canvas_120x80", w: 1.2, d: 0.03, h: 0.8, mount_y: 1.2 };
  assert.deepEqual(troubles({ ...picture, x: 4.3, z: 0.015 }), [], "flush");
  assert.deepEqual(troubles({ ...picture, x: 4.3, z: -0.1 }), ["wall"], "inside the wall");
  assert.deepEqual(troubles({ ...picture, x: 4.3, z: 0.015, rotation: 90 }), ["wall"], "through it");
  assert.deepEqual(troubles({ type: "lamp_wall", x: 4.3, z: -0.1, w: 0.22, d: 0.12, h: 0.2 }), ["wall"], "a wall lamp");
  assert.deepEqual(troubles({ ...picture, x: 6.8, z: 0.015 }), ["opening"], "over the window");
  assert.deepEqual(troubles({ type: "pack:amluto.household:curtains_pole_160", x: 6.6, z: 0.05, w: 1.6, d: 0.1, h: 1.3, mount_y: 1.1 }), [], "a curtain belongs there");
});

test("what stands on a deck does not overlap it (#917)", () => {
  const floor = add({ type: "pack:amluto.outdoor:decking_timber_3_6x3_6", x: 9.5, z: 14.2, w: 3.6, d: 3.9, h: 0.3 }, { type: "bench", x: 9.5, z: 14.2, w: 1.2, d: 0.4, h: 0.5 });
  assert.deepEqual(say(floor), []);
});

test("the free place of a wall chest and of a picture is at a wall, turned with its back to it (#917)", () => {
  // a chest in the middle of the lounge, on the coffee table
  const chest = add({ type: "dresser", x: 9.9, z: 2.5, w: 1, d: 0.45, h: 0.8 });
  const p = new Places(demo.settings, chest);
  const f = it(chest, "new_0");
  const by = p.nearest([f])!;
  const to = { ...f, x: f.x + by[0], z: f.z + by[1], rotation: f.rotation + (by[2] ?? 0) };
  assert.deepEqual(p.troubles(to), []);
  assert.ok(snapToWall(chest, to, demo.settings.wall_interior, 0.02), JSON.stringify(to));
  // nearer to the glass doors of that room (x 12, z 0.75 to 2.25): not before them all the same
  const door = add({ type: "dresser", x: 10.1, z: 2.5, w: 1, d: 0.45, h: 0.8 });
  const [mx, mz] = new Places(demo.settings, door).nearest([it(door, "new_0")])!;
  assert.ok(!(10.1 + mx > 11.5 && 2.5 + mz < 2.7), `${10.1 + mx} ${2.5 + mz}`);
  const sunk = add({ type: "pack:amluto.decor:canvas_120x80", x: 4.3, z: -0.1, w: 1.2, d: 0.03, h: 0.8, mount_y: 1.2 });
  const [dx, dz, turn] = new Places(demo.settings, sunk).nearest([it(sunk, "new_0")])!;
  assert.deepEqual([dx, dz, turn], [0, 0.115, undefined]);
});

test("a floor lamp is not sent into a seat (#917)", () => {
  // in front of a door: the way out leads past the armchair, not into it
  const floor = add({ type: "lamp_floor", x: 9.9, z: -0.05, w: 0.35, d: 0.35, h: 1.6 }, { type: "armchair", x: 9.9, z: 0.6, w: 0.85, d: 0.85, h: 0.8 });
  const p = new Places(demo.settings, floor);
  const f = it(floor, "new_0");
  const by = p.nearest([f])!;
  const to = { ...f, x: f.x + by[0], z: f.z + by[1] };
  assert.equal(depth(furnitureFootprint(to), furnitureFootprint(it(floor, "new_1"))) < 0.07, true, JSON.stringify(to));
});

test("a tablecloth that hangs down lies over its table without a warning, and what stands on the table stays normal (#920)", async () => {
  const { packItem, setPacks } = await import("../../packs.ts");
  const file = (id: string) => JSON.parse(readFileSync(new URL(`../../../../custom_components/home_3d/bundled_packs/${id}.json`, import.meta.url), "utf8"));
  setPacks([file("amluto.decor"), file("amluto.living")]);
  try {
    const { x, z } = ground.furniture.find((f) => f.type.endsWith("extending_dining_table_140"))!;
    const cloth = "pack:amluto.decor:tablecloth_rect_hanging_160";
    assert.ok(packItem(cloth), "the item is there");
    assert.deepEqual(say(add({ type: cloth, x, z, w: 1.74, d: 1.04, h: 0.763 })), []);
  } finally {
    setPacks([]);
  }
});

test("a picture behind a wall television is said, mildly; what belongs there is not", () => {
  const kinds = (...items: Partial<Furniture>[]) => { const f = add(...items); return new Places(demo.settings, f).troubles(it(f, "new_0")).map((t) => `${t.kind}:${t.id}`); };
  // the wall television of the lounge: x 9.4 to 11, z 0.04, 0.85 to 1.75 high
  const tv = ground.furniture.find((f) => f.type === "tv_wall")!;
  const picture = { type: "pack:amluto.decor:canvas_120x80", w: 0.6, d: 0.04, h: 0.8, x: tv.x + 0.6, z: 0.02, mount_y: 1.2 };
  assert.deepEqual(kinds(picture), [`item:${tv.id}`]);
  assert.deepEqual(say(add(picture)), [`item:new_0:${tv.id}`], "once, about the picture");
  assert.deepEqual(kinds({ ...picture, h: 0.5, mount_y: 1.8 }), [], "over it");
  assert.deepEqual(kinds({ ...picture, x: tv.x + 1.15 }), [], "beside it");
  assert.deepEqual(kinds({ ...picture, z: -0.22, rotation: 180 }).filter((k) => k.startsWith("item")), [], "on the other side of the wall");
  assert.deepEqual(kinds({ type: "pack:x:tv_wall_bracket", w: 0.6, d: 0.03, h: 0.4, x: tv.x, z: 0.015, mount_y: 1.1 }), [], "its bracket");
  assert.deepEqual(kinds({ ...picture, group: "g" }, { ...picture, group: "g", x: picture.x + 0.2 }).filter((k) => k.includes("new_1")), [], "one set");
  // its free place is on a wall, clear of the television
  const floor = add(picture);
  const p = new Places(demo.settings, floor);
  const [dx, dz, turn = 0] = p.nearest([it(floor, "new_0")])!;
  assert.deepEqual(p.troubles({ ...it(floor, "new_0"), x: picture.x + dx, z: picture.z + dz, rotation: turn }), []);
});

test("a chest is not sent before a flat radiator, and one that stands in it is said", () => {
  // the radiator of the lounge hangs on the wall at x 8.05, z 2.94 to 3.66
  const chest = { type: "dresser", x: 8.6, z: 3.3, w: 1, d: 0.45, h: 0.8, rotation: 270 };
  const floor = add({ ...chest, x: 8.285 });
  const radiator = floor.furniture.find((f) => /radiator/.test(f.type) && f.x === 8.11)!;
  const p = new Places(demo.settings, floor);
  assert.deepEqual(p.troubles(it(floor, "new_0")).map((t) => t.id), [radiator.id]);
  assert.equal(say(floor).length, 1);
  const [dx, dz, turn = 0] = p.nearest([it(floor, "new_0")])!;
  const to = furnitureFootprint({ ...it(floor, "new_0"), x: 8.285 + dx, z: 3.3 + dz, rotation: 270 + turn });
  for (const r of floor.furniture.filter((f) => /radiator/.test(f.type))) assert.ok(depth(to, furnitureFootprint(r)) <= 0.02, r.id);
});
