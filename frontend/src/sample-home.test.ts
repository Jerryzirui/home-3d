// The sample home (#54, #101): one call adds it as a home of its own, the switcher offers it, and on a Home
// Assistant without its (placeholder) devices every device shows a demo state (#100) and the energy flows.

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
// @ts-expect-error plain JavaScript, no types
import { HOUSES } from "../../tools/demo-scene.mjs";
import { loadSampleHome } from "./api.ts";
import { demoStates, withDemo } from "./demo.ts";
import { deviceSensors, energySummary } from "./energy.ts";
import { boardTree } from "./board-tree.ts";
import { homeInput } from "./home-power.ts";
import { powerUsers } from "./power-users.ts";
import { furnitureName } from "./furniture-names.ts";
import { translate } from "./i18n.ts";
import { normalizeBuilding, type Building } from "./model.ts";
import { PACKS_DIR } from "./pack-source.ts";
import { ruleShows } from "./show-rules.ts";
import { setPacks, type FurniturePack, type PackItem } from "./packs.ts";
import type { HomeAssistant } from "./types.ts";

const SAMPLE = new URL("../../custom_components/home_3d/sample/sample-home.json", import.meta.url);
const BUNDLED = PACKS_DIR;

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? filesIn(join(dir, name)) : [join(dir, name)]));
}

/** The bundled packs as the backend sends them. */
function bundledPacks(): FurniturePack[] {
  return readdirSync(BUNDLED)
    .map((name) => join(BUNDLED, name))
    .filter((dir) => statSync(dir).isDirectory())
    .map((dir) => {
      const meta = JSON.parse(readFileSync(join(dir, "pack.json"), "utf8"));
      const items = filesIn(dir)
        .filter((p) => p.endsWith(".json") && !p.endsWith(`${join(dir, "pack.json")}`))
        .map((p) => JSON.parse(readFileSync(p, "utf8")) as PackItem);
      return { ...meta, bundled: true, items } as FurniturePack;
    });
}

const sample = (): Building => normalizeBuilding(JSON.parse(readFileSync(SAMPLE, "utf8")) as Building);

/** Every entity id the sample names (a dotted `domain.object` string in any field). */
function entityIds(b: Building): Set<string> {
  const text = JSON.stringify({ ...b, recipes: undefined });
  return new Set([...text.matchAll(/"([a-z_]+\.[a-z0-9_]+)"/g)].map((m) => m[1]).filter((id) => /^[a-z_]+\.sample_/.test(id)));
}

const emptyHass = (): HomeAssistant => ({ language: "en", connection: {} as HomeAssistant["connection"], callWS: async () => undefined as never, callService: async () => undefined, entities: {}, states: {} });

test("loading the sample asks the backend for a new sample home", async () => {
  const sent: unknown[] = [];
  const hass = { callWS: async (msg: unknown) => (sent.push(msg), { homes: [], active: "h1", home: { id: "s1" } }) } as unknown as HomeAssistant;
  const res = await loadSampleHome(hass);
  assert.deepEqual(sent, [{ type: "home_3d/homes/load_sample" }]);
  assert.equal(res.home.id, "s1");
});

test("the switcher entry reads 'Load the sample home'", () => {
  assert.equal(translate({ language: "en" } as unknown as HomeAssistant, "home_sample"), "Load the sample home");
});

test("the shipped sample is a demo home whose entity ids are all placeholders (#101)", () => {
  const b = sample();
  assert.equal(b.settings.demo, true);
  assert.equal(b.settings.area_import, false);
  const raw = JSON.stringify(JSON.parse(readFileSync(SAMPLE, "utf8")));
  const all = new Set([...raw.matchAll(/"((?:light|switch|sensor|binary_sensor|climate|media_player|camera|input_boolean|cover|lock|fan|vacuum)\.[a-z0-9_]+)"/g)].map((m) => m[1]));
  assert.ok(all.size >= 40);
  assert.deepEqual([...all].filter((id) => !/^[a-z_]+\.sample_[a-z0-9_]+$/.test(id)), []);
});

const SAMPLE_FILE = "custom_components/home_3d/sample/sample-home.json";
const made = HOUSES as unknown as Record<string, () => Building>;

test("the Sample Home is the demo house of the website, made from one source (#869)", () => {
  // not this: change tools/demo-scene.mjs or tools/demo-house.json, then run `node tools/demo-scene.mjs`
  assert.equal(readFileSync(SAMPLE, "utf8"), JSON.stringify(made[SAMPLE_FILE]()), "the Sample Home is not what tools/demo-scene.mjs makes: run `node tools/demo-scene.mjs`");
  const [site, app] = [made["demo/scene.json"](), made[SAMPLE_FILE]()];
  // all that each may have of its own: the website's areas, and no holiday greeting in its picture; the app's empty keys,
  // and its TVs, speakers, printer and car, whose cards come with a tap only
  assert.equal((site.settings as { easter_eggs?: boolean }).easter_eggs, false);
  delete (site.settings as { easter_eggs?: boolean }).easter_eggs;
  // the page brings a style of its own, the app's plan names two (theme-styles.test.ts)
  assert.deepEqual(app.settings.theme_styles, { light: "cozy", dark: "evening" });
  delete app.settings.theme_styles;
  for (const f of site.floors) {
    assert.ok(f.rooms.every((r) => /^sample_/.test(r.area_id ?? "")));
    f.background = f.ha_floor = null;
    for (const r of f.rooms) r.area_id = null;
    for (const i of f.furniture) i.variant ??= null;
  }
  const quiet = app.floors.flatMap((f) => f.furniture).filter((i) => i.car || i.type.endsWith("_3d_printer") || i.entity?.startsWith("media_player."));
  assert.equal(quiet.length, 8);
  for (const i of quiet) {
    for (const state of ["playing", "on", "off"]) assert.equal(ruleShows(i.show_rules?.card, i.entity!, { [i.entity!]: { state } as never }, new Date()), false, i.id);
    delete i.show_rules;
  }
  assert.deepEqual(app, site);
});

test("every entity the sample links gets a demo state, and the energy summary has solar, battery and grid (#100, #101)", () => {
  setPacks(bundledPacks());
  try {
    const b = sample();
    const ids = entityIds(b);
    const demo = demoStates(b);
    assert.deepEqual([...ids].filter((id) => !demo.has(id)), []);
    const hass = withDemo(emptyHass(), b);
    for (const id of ids) assert.ok(hass.states[id], id);
    const sum = energySummary(hass, b, [], deviceSensors(b));
    assert.ok(sum.solar! > 0, `solar ${sum.solar}`);
    assert.ok(sum.battery! < 0, `battery ${sum.battery} (negative = charging)`);
    assert.ok(sum.grid! < 0, `grid ${sum.grid} (negative = export)`);
    assert.ok(sum.consumption! > 0, `consumption ${sum.consumption}`);
    assert.ok(sum.soc! > 0, `soc ${sum.soc}`);
  } finally {
    setPacks([]);
  }
});

test("the sample's devices have short, normal names, and no two the same in one kind (#869)", () => {
  const demo = [...demoStates(sample()).values()];
  const name = (id: string) => demo.find((s) => s.entity_id === id)?.attributes.friendly_name;
  assert.equal(name("media_player.sample_main_bedroom_tv"), "Bedroom TV");
  assert.equal(name("media_player.sample_lounge_speaker"), "Lounge speaker");
  assert.equal(name("climate.sample_downstairs_wc_trv"), "Downstairs WC radiator");
  const names = demo.map((s) => `${s.entity_id.split(".")[0]}: ${s.attributes.friendly_name}`);
  assert.deepEqual(names.filter((n) => /sample|\b(trv|soc)\b/i.test(n) || n.length > 45), []);
  assert.equal(new Set(names).size, names.length);
});

test("no maker's name stands in the Sample Home: its inverter, battery and car charger have plain ones", () => {
  setPacks(bundledPacks());
  try {
    const items = sample().floors.flatMap((f) => f.furniture);
    const shown = items.map((i) => i.name || furnitureName({ language: "en" } as unknown as HomeAssistant, i.type));
    assert.deepEqual(shown.filter((n) => /givenergy|zappi|nissan/i.test(n)), []);
    for (const n of ["Inverter", "Battery", "Car charger", "Car"]) assert.equal(items.filter((i) => i.name === n).length, 1, n);
  } finally {
    setPacks([]);
  }
});

test("the sample's power flow adds up at any hour: two boards, the garage's with sun, battery and car, and more used than is measured (#871)", () => {
  setPacks(bundledPacks());
  try {
    const b = sample();
    const links = new Map(b.floors.flatMap((f) => f.furniture).filter((i) => i.power).map((i) => [i.id, { power: i.power! }]));
    const at = (elevation: number, azimuth: number) => {
      const hass = withDemo({ ...emptyHass(), states: { "sun.sun": { entity_id: "sun.sun", state: elevation > 0 ? "above_horizon" : "below_horizon", attributes: { elevation, azimuth } } as never } }, b);
      const [main] = boardTree(hass, b, links);
      const garage = main!.boards[0]!;
      const input = homeInput(hass, b, links);
      const now = powerUsers(hass, b, input.consumers, input.summary, 5, null, input);
      assert.equal(now.house, 2000, "the house without the car");
      assert.ok(now.rest! > 0 && now.rest! < 300, `not measured: ${now.rest}`);
      for (const n of [main!, garage]) assert.ok(Math.abs(n.from.reduce((x, p) => x + p.watts, 0) - n.watts!) < 1, `${elevation}: ${n.board.id}`);
      return { car: now.car, garage: garage.from.map((p) => [p.kind, p.watts]), back: garage.back, main: main!.from.map((p) => [p.kind, p.watts]) };
    };
    assert.deepEqual(at(15, 180), { car: 1400, garage: [["solar", 5000]], back: 2400, main: [["board", 2400]] });
    assert.deepEqual(at(-12, 262), { car: 0, garage: [["battery", 1500]], back: 1500, main: [["board", 1500], ["grid", 500]] });
  } finally {
    setPacks([]);
  }
});

test("a room of the sample home has one temperature: its valve, the sensor beside it and the room's line agree (#871)", () => {
  const b = sample();
  const hass = withDemo(emptyHass(), b);
  let seen = 0;
  for (const f of b.floors)
    for (const x of f.furniture) {
      if (!x.entity?.startsWith("climate.")) continue;
      const now = hass.states[x.entity]!.attributes.current_temperature;
      for (const id of [x.state_entity, x.extra]) if (id && /temperature/.test(id)) assert.equal(Number(hass.states[id]!.state), now, id), seen++;
    }
  assert.ok(seen >= 6);
});

test("no linked device of the Sample Home opens an empty sheet, and none says that it is unavailable (#871)", async () => {
  const { Fp3dDeviceSheet } = (await import("./components/device-sheet.ts")) as unknown as { Fp3dDeviceSheet: new () => { hass: unknown; args: unknown; render(): unknown } };
  const { carState } = await import("./devices.ts");
  const { isLinkedCar } = await import("./item-kind.ts");
  const flat = (v: unknown): string => {
    if (v == null || typeof v === "symbol" || typeof v === "function") return "";
    if (Array.isArray(v)) return v.map(flat).join("");
    const t = v as { strings?: readonly string[]; values?: unknown[] };
    return typeof v !== "object" ? String(v) : t.strings && t.values ? t.strings.map((s, i) => s + flat(t.values![i])).join("") : "";
  };
  setPacks(bundledPacks());
  try {
    const b = sample();
    const hass = withDemo({ ...emptyHass(), config: { unit_system: {} }, areas: {}, devices: {} } as unknown as HomeAssistant, b);
    const items = b.floors.flatMap((f) => f.furniture);
    const ids = new Set([...items.map((f) => f.entity), ...b.floors.flatMap((f) => [...f.placements.map((p) => p.entity_id), ...f.openings.flatMap((o) => [o.cover, o.lock, o.contact])])].filter((id): id is string => !!id && id !== "none"));
    assert.ok(ids.size > 20, String(ids.size));
    for (const id of ids) {
      const el = new Fp3dDeviceSheet();
      el.hass = hass;
      el.args = { entity: id, building: b, at: null, car: items.find((f) => isLinkedCar(f) && [f.entity, ...Object.values(carState(hass, f).entities)].includes(id))?.id };
      // (what a camera says where its picture does not come stands behind that picture)
      const text = flat(el.render()).replace(/(<img src=data:[^>]*>)<span class="else">[^<]*<\/span>/, "$1");
      assert.doesNotMatch(text, /navailable|nknown/, id);
      assert.ok(/<div class="body">\s*<\w/.test(text) || text.includes('class="act"'), `${id}: nothing to see`);
    }
    const car = items.find((f) => isLinkedCar(f))!;
    assert.deepEqual([car.name, carState(hass, car).soc], ["Car", 78]);
  } finally {
    setPacks([]);
  }
});
