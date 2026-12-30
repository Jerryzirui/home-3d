// readyView hands out the <fp3d-view3d> element to callers that immediately call barInfo() and
// other methods on it: it must return null for a tag that has not been built by its registered class (#1).
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readyView } from "./load-view.ts";

const g = globalThis as Record<string, unknown>;
const savedCustomElements = g.customElements;

afterEach(() => {
  if (savedCustomElements === undefined) delete g.customElements;
  else g.customElements = savedCustomElements;
});

class FakeView {
  barInfo() {
    return {};
  }
}

function rootWith(cls: unknown, node: unknown): ParentNode {
  g.customElements = {
    get: (tag: string) => (tag === "fp3d-view3d" ? cls : undefined),
  };
  return {
    querySelector: (selector: string) => (selector === "fp3d-view3d" ? node : null),
  } as unknown as ParentNode;
}

test("readyView returns null before the view's class is registered, even when its tag is in the DOM", () => {
  const root = rootWith(undefined, new FakeView());
  assert.equal(readyView(root), null);
});

test("readyView returns the view element once it is an instance of the registered class", () => {
  const el = new FakeView();
  assert.equal(readyView(rootWith(FakeView, el)), el);
});

test("readyView returns null for a tag in the DOM that another registry or scope left un-upgraded (#1)", () => {
  // window.customElements already knows fp3d-view3d, while the node in root is still a plain
  // element without barInfo() (as seen by view-bar: `this.view()?.barInfo is not a function`).
  const plainTag = { tagName: "FP3D-VIEW3D" };
  assert.equal(readyView(rootWith(FakeView, plainTag)), null);
});

test("readyView returns null when there is no view element (or no root)", () => {
  assert.equal(readyView(rootWith(FakeView, null)), null);
  assert.equal(readyView(null), null);
});
