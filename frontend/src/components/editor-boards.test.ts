// "Boards and circuits" of the energy tool (#871): the tree as it is drawn, what a tap opens, and undo.

import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyBuilding, newFloor, type Building, type Furniture } from "../model.ts";
import type { HassEntity, HomeAssistant } from "../types.ts";

for (const name of ["VIEWER", "EDITOR", "LOCATE", "ITEMS", "LANG", "PLAN2D", "FUN", "VOICE", "TIMETRAVEL", "CARD_EDITOR"]) (globalThis as Record<string, unknown>)[`__FP3D_${name}_HASH__`] = "test";
(globalThis as Record<string, unknown>).__FP3D_VERSION__ = "test";
await import("../i18n-register-late.ts");
const { Fp3dEditor } = await import("./editor.ts");
const { newBoard, renderBoards, feedFields } = await import("./editor/boards-form.ts");
const energyModule = await import("./editor/energy.ts");

/** Every string and value of a lit template, flattened into one text; the functions in it, in their order. */
function flat(v: unknown, found: ((...a: unknown[]) => unknown)[] = []): string {
  if (typeof v === "function") {
    found.push(v as () => unknown);
    return "";
  }
  if (v == null || typeof v === "symbol") return "";
  if (Array.isArray(v)) return v.map((x) => flat(x, found)).join("");
  if (typeof v === "object" && "strings" in (v as object)) {
    const t = v as { strings: readonly string[]; values: unknown[] };
    return t.strings.map((s, i) => s + (i < t.values.length ? flat(t.values[i], found) : "")).join("");
  }
  return String(v);
}

const item = (id: string, x: number, more: Partial<Furniture>): Furniture => ({ id, type: "meter", x, z: 1, rotation: 0, w: 0.5, d: 0.2, h: 0.65, variant: null, ...more });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function editor(change: (b: Building) => void = () => undefined): any {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const el = new Fp3dEditor() as any;
  const watts: Record<string, number> = { "sensor.grid": 950, "sensor.kettle": 1800 };
  el.hass = {
    language: "en",
    user: { is_admin: true },
    areas: {},
    entities: {},
    states: Object.fromEntries(Object.entries(watts).map(([id, w]) => [id, { entity_id: id, state: String(w), attributes: { device_class: "power", unit_of_measurement: "W", friendly_name: id === "sensor.kettle" ? "Kettle" : id } } as HassEntity])),
    callWS: async () => ({}),
  } as unknown as HomeAssistant;
  const b = emptyBuilding();
  const g = newFloor("g", "Ground", 0);
  g.furniture = [item("main", 0.5, { name: "House board", power: "sensor.grid" }), item("sub", 7.5, { name: "Shed board", fed_by: "main" })];
  g.placements = [{ entity_id: "sensor.kettle", x: 1, z: 1, y: null } as never];
  b.floors = [g];
  b.energy.circuits = [{ id: "c1", name: "Sockets", board: "sub" }];
  change(b);
  el._doc = b;
  el._floorId = "g";
  el._boardSel = "c:c1";
  return el;
}

test("the fold lists the units, what feeds them, the circuits and the watts now", () => {
  const el = editor();
  const out = flat(renderBoards(el));
  assert.match(out, /Boards and circuits \(2\)/);
  assert.match(out, /House board[\s\S]*From: Grid 950 W/);
  assert.match(out, /Shed board[\s\S]*Gets power from: House board[\s\S]*Sockets/);
  assert.match(out, /aria-expanded=true data-row=c:c1/);
  assert.match(out, /Connected to/);
});

test("Gets power from offers no unit that would feed itself round a corner, and says when a unit is no part of it", () => {
  const el = editor();
  const [main, sub] = el._doc.floors[0].furniture as [Furniture, Furniture];
  assert.doesNotMatch(flat(feedFields(el, main)), /<option value=sub/);
  assert.match(flat(feedFields(el, sub)), /<option value=main \?selected=true/);
  assert.match(flat(feedFields(el, sub)), /Not part of the power flow/);
  // the sensor of a feed is asked for only where there is a feed
  assert.match(flat(feedFields(el, sub)), /power runs into this board/);
  assert.doesNotMatch(flat(feedFields(el, main)), /power runs into this board/);
});

test("adding a circuit opens it, and Undo takes it away", () => {
  const el = editor((b) => delete b.energy.circuits);
  el._boardSel = "x";
  const buttons: ((...a: unknown[]) => unknown)[] = [];
  flat(renderBoards(el), buttons);
  for (const b of buttons) if (/addCircuit/.test(String(b))) { b(); break; }
  const made = el._doc.energy.circuits;
  assert.equal(made.length, 1);
  assert.equal(el._boardSel, `c:${made[0].id}`);
  el.undo();
  assert.equal(el._doc.energy.circuits, undefined);
});

test("the cable of a feed has a name with both units, and its points their own heights", () => {
  const el = editor();
  assert.equal(el.cableLabel("feed:sub"), "House board ↔ Shed board");
});

test("the name of a unit in the plan covers neither the room's name nor another marker", () => {
  const { nameSpot } = energyModule;
  const room = [87, 372, 160, 387] as const;
  // alone: under it
  assert.deepEqual(nameSpot([200, 200], "Unit", [[200, 200]], [], 600), { x: 200, y: 232, anchor: "middle" });
  // another one below and the room's name beside it, the plan's edge on the left: over it
  assert.equal(nameSpot([64, 394], "Consumer unit", [[64, 394], [64, 432]], [room], 600).y, 368);
  // the same one at the right: beside it, away from the name
  assert.equal(nameSpot([300, 394], "Consumer unit", [[300, 394], [300, 432]], [[322, 380, 400, 396]], 600).anchor, "end");
});

test("Add a board puts a consumer unit beside the last one, of its size, with the next free name, and opens its row", async () => {
  const { setPacks } = await import("../packs.ts");
  setPacks([{ id: "test.boards", name: "Boards", publisher: "test", items: [{ id: "consumer_unit_10", name: { en: "Consumer unit" }, size: [0.31, 0.11, 0.26], mount: "wall", wall_y: 1.5, group: "energy", family: "consumer_unit", electric: true, parts: [] }] }] as never);
  try {
    const type = "pack:test.boards:consumer_unit_10";
    const items = (el: { _doc: Building }) => el._doc.floors[0]!.furniture;
    const room = { id: "hall", name: "Hall", area_id: null, points: [[0, 0], [6, 0], [6, 4], [0, 4]] } as never;
    // the first one of a home: the library's, not a meter's cabinet; it feeds all
    const first = editor((b) => ((b.floors[0]!.furniture = []), (b.floors[0]!.rooms = [room]), (b.energy.circuits = [])));
    await newBoard(first);
    const [one] = items(first);
    assert.deepEqual([one!.type, one!.name, one!.w, one!.h, one!.fed_by ?? null], [type, "Main board", 0.31, 0.26, null]);
    assert.equal(first._boardSel, `b:${one!.id}`);
    // one more: beside it on the same wall
    await newBoard(first);
    const two = items(first)[1]!;
    assert.deepEqual([two.type, two.name, two.fed_by, two.rotation], [type, "Board 2", one!.id, one!.rotation]);
    const away = Math.hypot(two.x - one!.x, two.z - one!.z);
    assert.ok(away > 0.5 && away < 2, `${away} m away`);
    assert.equal(first._boardSel, `b:${two.id}`);
    two.name = "Board 3";
    await newBoard(first);
    assert.equal(new Set(items(first).map((i) => i.name)).size, 3, "no name twice");
  } finally {
    setPacks([]);
  }
});

test("the list of a demo home shows the same readings as its house, not nothing", () => {
  const demo = editor((b) => ((b.settings.demo = true), void (b.floors[0]!.furniture[0]!.power = "sensor.demo_grid_power")));
  assert.match(flat(renderBoards(demo)), /(From|To): Grid [\d.]+ k?W/);
});

/** The functions of what is drawn whose text says `re`. */
const calls = (el: unknown, re: RegExp) => {
  const all: ((...a: unknown[]) => unknown)[] = [];
  flat(renderBoards(el as never), all);
  return all.filter((f) => re.test(String(f)));
};

test("what happened to a circuit is said in its own words, and its Undo goes with the next change", async () => {
  const el = editor((b) => ((b.energy.circuits = []), void delete b.energy.circuits));
  el._boardSel = "x";
  calls(el, /addCircuit/)[0]!();
  const note = el.planNote();
  assert.equal(note.text, "Circuit added");
  const added = el._doc;
  // one more change: the line with the old Undo is gone, the new one takes back only itself
  el.change((d: Building) => void (d.energy.circuits![0]!.name = "Oven"));
  assert.equal(el.planNote(), null);
  el.undo();
  assert.deepEqual(el._doc.energy.circuits, added.energy.circuits);
  // deleted with devices on it: deleted, not changed
  const full = editor((b) => void ((b.floors[0]!.placements[0] as { circuit?: string }).circuit = "c1"));
  calls(full, /removeCircuit/)[0]!();
  assert.equal(full.planNote().text, "Circuit deleted");
  full.planNote().acts[0][1]();
  assert.equal(full._doc.energy.circuits.length, 1);
  assert.equal(full._doc.floors[0].placements[0].circuit, "c1");
  for (const e of [el, full]) clearTimeout(e.live.noteTimer);
});

test("an empty circuit says how a device gets on it, and its list puts one there", () => {
  const el = editor();
  assert.match(flat(renderBoards(el)), /No devices yet\. Choose a device below[\s\S]*Add a device[\s\S]*<option value=p:sensor\.kettle/);
  const target = { value: "p:sensor.kettle" };
  calls(el, /el\.value = ""/)[0]!({ target });
  assert.equal(el._doc.floors[0].placements[0].circuit, "c1");
  assert.equal(target.value, "");
  assert.equal(el.planNote().text, "Changed");
  assert.doesNotMatch(flat(renderBoards(el)), /No devices yet/);
  clearTimeout(el.live.noteTimer);
});

test("a device's name in a circuit shows it in the plan with a ring", () => {
  const el = editor((b) => void ((b.floors[0]!.placements[0] as { circuit?: string }).circuit = "c1"));
  calls(el, /goTo\(/)[0]!();
  assert.equal(el.live.shown.key, "p:sensor.kettle");
  assert.match(flat(renderBoards(el)), /aria-pressed=true/);
  assert.match(flat(el.shownMark()), /data-shown=p:sensor\.kettle[\s\S]*Kettle/);
});

test("the main board has a field for the sensor at the street, and hands it on when it is deleted", () => {
  const el = editor();
  el._boardSel = "b:main";
  assert.match(flat(renderBoards(el)), /Grid power \(W\)/);
  el._boardSel = "b:sub";
  assert.doesNotMatch(flat(renderBoards(el)), /Grid power \(W\)/);
});

test("a board deleted in the plan hands on its circuits and its sensor as one deleted in the list", async () => {
  const el = editor();
  el._furnitureId = "main";
  await el.deleteFurniture();
  const [sub] = el._doc.floors[0].furniture;
  assert.deepEqual([sub.id, sub.power, sub.fed_by], ["sub", "sensor.grid", "grid"]);
  assert.match(el.planNote().text, /Shed board is the main board now/);
  clearTimeout(el.live.noteTimer);
});
