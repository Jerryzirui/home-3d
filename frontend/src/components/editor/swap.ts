// Swapping an item for another one (#911): the library itself opens at the item's group, says what is being swapped, and
// a press on a card puts that one there. Place, turn, name and what is linked stay. The item picker (item-picker.ts) is
// left for where the library cannot stand: a device shown as furniture, the wall view, the energy tool.

import { html } from "lit";
import { ensureRecipes } from "../../pack-recipes.ts";
import type { Furniture } from "../../model.ts";
import { snapToWall } from "../../geometry/snap.ts";
import { uiIcon } from "../../ui-icons.ts";
import type { Fp3dEditor } from "../editor.ts";
import { round } from "./helpers.ts";

/** Which item the swap was opened for: it ends when another one is chosen. */
const about = new WeakMap<object, string>();

/** The item being swapped in the library; null: none. */
export function swapItem(ed: Fp3dEditor): Furniture | null {
  if (!ed._itemPicker) {
    about.delete(ed);
    return null;
  }
  const f = ed.furnitureItem;
  const was = about.get(ed);
  if (was && f?.id !== was) {
    about.delete(ed);
    queueMicrotask(() => (ed._itemPicker = false));
    return null;
  }
  if (!f || !ed.isEditor || ed.topic || ed._wallView || (ed._tool !== "select" && ed._tool !== "furniture") || ed.selection().length > 1) return null;
  about.set(ed, f.id);
  return f;
}

export function renderSwap(ed: Fp3dEditor, f: Furniture) {
  return html`<div class="fp3d-swap" role="status">
    <span>${ed.t("lib_swap", { name: ed.itemTitle(f) })}</span>
    <button class="fp3d-btn fp3d-icon-btn" aria-label=${ed.t("cancel")} title=${ed.t("cancel")} @click=${() => (ed._itemPicker = false)}>${uiIcon("x")}</button>
  </div>`;
}

export async function swapTo(ed: Fp3dEditor, type: string, mirror: boolean): Promise<void> {
  const f = swapItem(ed);
  if (!f) return;
  if (ed.hass) await ensureRecipes(ed.hass, [type]).catch(() => undefined);
  if (swapItem(ed)?.id !== f.id) return;
  ed._itemPicker = false;
  if (ed._sheeted) ed._sheet = "peek";
  const turned = mirror !== !!f.mirror;
  if (type === f.type) return void (turned && ed.updateFurniture({ mirror }));
  // the new one comes in its own size, as from the library, with its back where the old one's was at the wall
  const { w, d, h } = ed.newFurniture(ed.floor!, type, mirror, { at: [f.x, f.z], rotation: f.rotation, roomId: null, wall: null });
  const wall = snapToWall(ed.floor!, f, ed._doc.settings.wall_interior, 0.05);
  const [a, out] = [(f.rotation * Math.PI) / 180, wall?.rotation === f.rotation ? (d - f.d) / 2 : 0];
  ed.updateFurniture({ type, w, d, h, ...(out ? { x: round(f.x - Math.sin(a) * out), z: round(f.z + Math.cos(a) * out) } : {}), ...(turned ? { mirror } : {}) });
}
