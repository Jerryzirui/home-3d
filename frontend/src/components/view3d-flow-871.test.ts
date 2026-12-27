import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const store = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
for (const k of ["VIEWER", "EDITOR", "LOCATE", "ITEMS", "LANG", "PLAN2D", "FUN", "VOICE", "TIMETRAVEL", "CARD_EDITOR"]) (globalThis as Record<string, unknown>)[`__FP3D_${k}_HASH__`] = "test";
(globalThis as Record<string, unknown>).__FP3D_VERSION__ = "test";
const { Fp3dView3d } = (await import("./view3d.ts")) as unknown as { Fp3dView3d: { new (): Record<string, any> } };
const { emptyBuilding, newFloor } = await import("../model.ts");

beforeEach(() => store.clear());

function view(flows: boolean | null, meter = true) {
  const el = new Fp3dView3d();
  const fired: [string, unknown][] = [];
  el.dispatchEvent = (e: CustomEvent) => (fired.push([e.type, e.detail]), e.type === "flows-set" && (el.flows = e.detail), true);
  const b = emptyBuilding();
  b.floors = [newFloor("g", "Ground", 0)];
  if (meter) b.floors[0]!.furniture = [{ id: "m", type: "meter", x: 0, z: 0, rotation: 0, w: 0.4, d: 0.2, h: 0.6, variant: null }];
  el.building = b;
  el.flows = flows;
  el.heatMode = "temperature";
  return { el, fired };
}
/** What of the view another part looks at. */
const looks = (el: Record<string, any>) => ({ heat: el.heat(), cards: el.holoVisible(), flows: el.flowsShown(), open: el.flowsOpen(), back: el._flowBack, sheet: el._energySheet });

test("a tap on the power figure opens the flow, the next one the sheet; leaving gives back what was there (#871)", () => {
  for (const flows of [null, false]) {
    const { el } = view(flows);
    const before = looks(el);
    el.barDo("energy", null);
    assert.equal(el.flowsShown(), true);
    assert.equal(el._energySheet, false);
    // the picture belongs to the flow while it is there
    el.flowUp = true;
    assert.equal(el.heat(), "none");
    el.barDo("energy", null);
    assert.equal(el._energySheet, true);
    el._energySheet = false;
    el.setFlow(false);
    el.flowUp = false;
    assert.deepEqual(looks(el), before);
  }
});

test("a home without a consumer unit: the figure opens the sheet as before (#871)", () => {
  const { el } = view(false, false);
  el.barDo("energy", null);
  assert.equal(el.flowsShown(), false);
  assert.equal(el._energySheet, true);
});

test("a saved view that shows the flow ends with the switch (#871)", () => {
  const { el } = view(false);
  el._layers = { flows: true };
  assert.equal(el.flowsShown(), true);
  el.setFlow(false);
  assert.equal(el.flowsShown(), false);
});
