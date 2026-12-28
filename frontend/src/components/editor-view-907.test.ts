// Plan / 3D / Both in the editor (#907): what opens, what is remembered, and when the plan shows by itself.

import assert from "node:assert/strict";
import { test } from "node:test";
import { makeEditor, square } from "./editor-harness.ts";
import { storedView } from "./editor/pane3d.ts";

const kept = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
const KEY = "home3d.editor3d";
const start = async () => {
  const el = await makeEditor([square("r", 0, 0, 8, 6)]);
  [el._split, el._solo3d] = storedView();
  return el;
};

test("the first time the house opens in 3D, later the view used last on this device", async () => {
  kept.clear();
  let el = await start();
  assert.equal(el.editView(), "3d");
  assert.equal(el.planHidden(), true);
  for (const view of ["plan", "both", "3d"]) {
    el.setEditView(view);
    el = await start();
    assert.equal(el.editView(), view);
  }
  // what 3D beside kept before the switch means the same
  kept.set(KEY, "1");
  assert.equal((await start()).editView(), "both");
  kept.set(KEY, "0");
  assert.equal((await start()).editView(), "plan");
});

test("a phone has Plan and 3D only", async () => {
  kept.clear();
  const el = await start();
  el._phone = true;
  el.setEditView("both");
  assert.equal(el.editView(), "3d");
  assert.equal(kept.get(KEY), "3d");
  el._solo3d = false; // chosen on the open fold, then closed
  assert.equal(el.editView(), "3d");
});

test("a tool that draws on the plan shows the plan for as long as it is in hand", async () => {
  kept.clear();
  const el = await start();
  el.setTool("rect");
  assert.equal(el.planHidden(), false);
  assert.equal(el.shownView(), "plan");
  el.setTool("roof");
  assert.equal(el.shownView(), "both", "the roof tool works in both");
  el.setTool("rect");
  assert.equal(el.editView(), "3d", "the choice stays");
  el.setTool("furniture");
  assert.equal(el.planHidden(), true);
  el._placing = { type: "sofa", mirror: false };
  assert.equal(el.planHidden(), true, "a card is placed in the house too");
  el._placing = null;
  el.setTool("rect");
  el.setEditView("3d");
  assert.equal(el._tool, "select", "3D pressed with a plan tool in hand puts it down");
  assert.equal(el.planHidden(), true);
});
