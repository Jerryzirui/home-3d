// The Sample Home shows its wood and fabric (#869): its plan names a style for a light and one for a dark theme of Home
// Assistant (`settings.theme_styles`). They count only while a screen has no style of its own, and only in that home.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { shownLook, shownStyle } from "./ha-theme.ts";
import { styleById, styleGroups, type StylePlan } from "./looks.ts";
import { normalizeBuilding, type Building } from "./model.ts";
import { appearanceOptions, optionText } from "./settings/view-settings.ts";
import { styleName } from "./style-names.ts";
import { translate } from "./i18n.ts";
import { lookOf } from "./themes.ts";
import type { HomeAssistant } from "./types.ts";

const g = globalThis as Record<string, unknown>;
for (const k of ["VIEWER", "EDITOR", "LOCATE", "ITEMS", "LANG", "PLAN2D", "FUN", "VOICE", "TIMETRAVEL", "CARD_EDITOR"]) g[`__FP3D_${k}_HASH__`] = "test";
g.__FP3D_VERSION__ = "0";
g.window ??= {};
Object.assign(g.window as object, { addEventListener() {}, removeEventListener() {} });
g.location ??= { search: "", hash: "" };
const store = new Map<string, string>();
g.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
beforeEach(() => store.clear());

const { Floorplan3dPanel } = await import("./panel.ts");
const { Fp3dView3d } = await import("./components/view3d.ts");

const file = readFileSync(new URL("../../custom_components/home_3d/sample/sample-home.json", import.meta.url), "utf8");
const sample = (): Building => normalizeBuilding(JSON.parse(file) as Building);
/** A home of the user's own, with a style plan that no screen follows. */
const own = (): Building => {
  const b = sample();
  b.settings = { ...b.settings, demo: false, style_day: "pastel", style_night: "focus" };
  delete b.settings.theme_styles;
  return b;
};
const hass = (dark: boolean) => ({ language: "en", user: { id: "u", is_admin: true, name: "x" }, states: {}, themes: { darkMode: dark, theme: "default" }, callService: async () => undefined, callWS: async () => undefined }) as unknown as HomeAssistant;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

/** The page as a browser opens it: a new panel, which reads what this device has stored. */
function open(b: Building, dark: boolean): Loose {
  const p = new (Floorplan3dPanel as Loose)();
  p.hass = hass(dark);
  p.data.building = b;
  p.data.homeId = "h";
  p.willUpdate(new Map());
  return p;
}
/** The style the 3D view shows with what the panel gives it. */
function shown(p: Loose): string {
  const v = new (Fp3dView3d as Loose)();
  Object.assign(v, { theme: p._theme, hass: p.hass, building: p.data.building });
  return v.effectiveStyle().id;
}
/** The user picks a style in the styles list or in Settings (device-prefs.ts writes the key, the panel reads it again). */
function pick(p: Loose, id: string): void {
  store.set("home3d.theme", id);
  p.readPrefs();
}

test("the Sample Home opens in Cozy under a light theme and in Evening under a dark one, and stores nothing", () => {
  assert.equal(shown(open(sample(), false)), "cozy");
  assert.equal(shown(open(sample(), true)), "evening");
  // both are built of real materials, also while no style pack is installed
  for (const id of ["cozy", "evening"]) assert.equal(styleById(id)?.natural, true, id);
  // the bars go with it: light by day, dark in the evening
  const plan = sample().settings as StylePlan;
  assert.deepEqual([shownLook("theme", hass(false), plan), shownLook("theme", hass(true), plan)], ["day", "neon"]);
  assert.equal(store.has("home3d.theme"), false);
});

test("a style the user picks wins in the Sample Home, and stays after a reload", () => {
  const p = open(sample(), false);
  pick(p, "neon");
  assert.equal(shown(p), "neon");
  assert.equal(shown(open(sample(), false)), "neon");
  assert.equal(shown(open(sample(), true)), "neon");
  // so does "Follow the sun"; back on "Follow Home Assistant" the home's own pair shows again
  pick(p, "auto");
  assert.equal(shown(p), "neon");
  pick(p, "theme");
  assert.equal(shown(p), "cozy");
});

test("the user's own home looks as before: beside the Sample Home, and after leaving it", () => {
  const mine = own();
  const before = JSON.stringify(mine);
  assert.deepEqual([shown(open(mine, false)), shown(open(mine, true))], ["day", "neon"]);
  for (const [dark, first, then] of [[false, "cozy", "day"], [true, "evening", "neon"]] as const) {
    const p = open(sample(), dark);
    assert.equal(shown(p), first);
    p.data.building = mine;
    p.willUpdate(new Map());
    assert.equal(shown(p), then);
  }
  assert.equal(JSON.stringify(mine), before);
  assert.equal(store.has("home3d.theme"), false);
  // picked in the Sample Home: this screen's choice, as in every home
  const p = open(sample(), false);
  pick(p, "realistic");
  p.data.building = mine;
  assert.equal(shown(p), "realistic");
});

test("a plan that names only one, or a style that is not here, keeps Day and Neon", () => {
  const at = (theme_styles: StylePlan["theme_styles"], dark: boolean | null) => shownStyle("theme", dark === null ? null : hass(dark), { theme_styles });
  assert.deepEqual([at({ light: "cozy" }, false), at({ light: "cozy" }, true)], ["cozy", "neon"]);
  assert.deepEqual([at({ light: "no_such", dark: null }, false), at({ light: "no_such", dark: null }, true)], ["day", "neon"]);
  assert.deepEqual([at(null, false), at(undefined, true)], ["day", "neon"]);
  // an unknown theme counts as dark, as before
  assert.equal(at({ light: "cozy", dark: "evening" }, null), "evening");
  // a card without a theme shows the home the same way; its own evening style still comes in the evening
  assert.equal(shownStyle(lookOf(undefined), hass(false), { theme_styles: { light: "cozy" } }), "cozy");
});

test("the lists say what shows, and have no empty or broken entry without the Cozy pack", () => {
  const h = hass(false);
  const t = (k: string, v?: Record<string, string | number>) => translate(h, k as Parameters<typeof translate>[1], v);
  const options = appearanceOptions({ hass: h, building: sample(), prefs: { get: () => null, set: () => undefined } as never });
  assert.equal(optionText(options.find((o) => o.value === "theme")!, t), "Follow Home Assistant (now Cozy)");
  // Settings: the four that ship, and no name that is only an id
  assert.deepEqual(options.filter((o) => o.raw).map((o) => o.value), ["neon", "blueprint", "day", "realistic"]);
  // the page of the styles: Cozy stands under "In use", once, with its name, while it shows
  const groups = styleGroups("cozy");
  assert.deepEqual(groups.map((x) => [x.group, x.values]), [["neon", ["neon", "blueprint", "day", "realistic"]], ["used", ["cozy"]]]);
  assert.equal(styleName(h, "cozy"), "Cozy");
  assert.equal(styleName(h, "evening"), translate(h, "style_evening"));
  assert.deepEqual(styleGroups("neon").map((x) => x.group), ["neon"]);
});
