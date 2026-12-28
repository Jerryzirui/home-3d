// The Warnings list (#914) and the colour at a drag (#910) over a real editor without a page.

import assert from "node:assert/strict";
import { test } from "node:test";
import { makeEditor, square } from "../editor-harness.ts";
import { asideKeys, lastList, putAside, reason, renderList, shift } from "../editor/warnings-list.ts";
import type { House } from "./house.ts";
import { fit } from "./fit.ts";

const kept = new Map<string, string>();
const g = globalThis as Record<string, any>;
g.localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
g.matchMedia ??= () => ({ matches: true });
const box = (id: string, type: string, x: number, z: number, more = {}) => ({ id, type, x, z, rotation: 0, w: 1.6, d: 0.9, h: 0.8, variant: null, ...more });
const texts = (t: any): string => (t == null || typeof t === "function" || typeof t === "symbol" ? "" : Array.isArray(t) ? t.map(texts).join(" ") : typeof t === "object" ? (t.strings ? t.strings.map((s: string, i: number) => s + texts(t.values[i])).join("") : "") : String(t));

test("the counter is there with a warning only; put aside takes it out, and it comes back", async () => {
  const ed = (await makeEditor([square("r", 0, 0, 8, 6)], [box("a", "sofa", 2, 3), box("b", "sofa", 6, 3)])) as any;
  ed.isFixedItem = () => false;
  const draw = () => texts(renderList(ed, ed.floor, []));
  assert.equal(draw(), "");
  ed.change((_: unknown, f: any) => (f.furniture[1].x = 2.6));
  assert.match(draw(), /1 warning/);
  const [w] = lastList(ed);
  assert.equal(w.kind, "item");
  assert.equal(reason(ed, ed.floor, (w as any).trouble), "Overlaps with Sofa");
  putAside([w.key], true);
  draw();
  assert.deepEqual(lastList(ed), []);
  ed._toolMenu = "warnings";
  assert.match(draw(), /No warnings[\s\S]*Show 1 put aside/);
  assert.ok(kept.get("home3d.warningsAside")!.includes(w.key), "kept on this device");
  putAside([...asideKeys()], false);
  assert.match(draw(), /1 warning[\s\S]*Repair[\s\S]*Put aside/);
});

test("a move to the free place is one step of Undo", async () => {
  const ed = (await makeEditor([square("r", 0, 0, 8, 6)], [box("a", "sofa", 2, 3), box("b", "sofa", 6, 3)])) as any;
  shift(ed, ["a", "b"], [0.5, -0.25]);
  assert.deepEqual(ed.floor.furniture.map((f: any) => [f.x, f.z]), [[2.5, 2.75], [6.5, 2.75]]);
  ed.undo();
  assert.deepEqual(ed.floor.furniture.map((f: any) => [f.x, f.z]), [[2, 3], [6, 3]]);
});

test("a drag says Fits, or the reason with the free place; letting go takes all of it away from a good place", async () => {
  const ed = (await makeEditor([square("r", 0, 0, 8, 6)], [box("a", "sofa", 2, 3), box("b", "sofa", 6, 3)])) as any;
  const marks = new Map<string, any>();
  const labels = new Map<string, any>();
  const drop = (m: Map<string, any>) => (start: string) => [...m.keys()].forEach((k) => k.startsWith(start) && m.delete(k));
  const el = () => ({ textContent: "", className: "", firstChild: null as unknown, append(c: unknown) { this.firstChild = c; } });
  g.document = { createElement: el };
  const set = (k: string, l: unknown) => (l ? (labels.has(k) || labels.set(k, el()), labels.get(k)) : (labels.delete(k), null));
  const h = {
    ed,
    get plan() { return ed.floor; },
    live: { on: true },
    marks: { set: (k: string, m: unknown) => void (m ? marks.set(k, m) : marks.delete(k)), clear: drop(marks) },
    labels: { set, text: (k: string, l: unknown, t: string) => { const e = set(k, l); if (e) e.textContent = t; }, clear: drop(labels) },
    layer: { querySelector: () => null, append() {} },
    screen: ([x, , z]: number[]) => ({ x: x * 100, y: z * 100 }),
    metresPerPixel: () => 0.01,
  } as unknown as House;
  const base = ed._doc;
  const step = (x: number) => {
    const next = ed.floorChanged((f: any) => (f.furniture[1].x = x), base, ["b"]);
    fit.live!(h, { base, next, floor: next.floors[0], ids: ["b"], own: ["b"] });
  };
  step(5);
  assert.match(labels.get("fit-why").textContent, /Fits/);
  assert.ok(labels.get("fit-gap").textContent, "the distance");
  assert.equal(labels.has("fit-free"), false);
  const green = marks.get("fit-at-0").color;
  step(2.6);
  // the free place is looked for when the hand rests a moment
  await new Promise((r) => setTimeout(r, 250));
  assert.match(labels.get("fit-why").textContent, /Overlaps with Sofa/);
  assert.notEqual(marks.get("fit-at-0").color, green);
  assert.equal(marks.get("fit-free-0").color, green);
  // a pulled wall or door takes the item along: nothing is said on the way
  const pulled = structuredClone(base);
  pulled.floors[0].furniture[1].x = 2.6;
  fit.live!(h, { base, next: pulled, floor: pulled.floors[0], ids: ["b"], own: ["b"] });
  assert.deepEqual([marks.size, labels.size], [0, 0]);
  (h.live as { on: boolean }).on = false;
  fit.live!(h, null);
  assert.deepEqual([marks.size, labels.size], [0, 0]);
  assert.equal(ed._doc, base, "it only says, it changes nothing");
});
