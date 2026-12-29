// The furniture library beside the house (#912, #915): while furnishing it stands at the left with its groups; on an open
// fold and a tablet it is one narrow column there, in the 3D house also while nothing is being placed. The panel with the
// exact numbers then waits behind "Details" and opens over the house. A phone has the library in its sheet (phone.ts).

import { html, nothing, type TemplateResult } from "lit";
import { writeKey } from "../../device-prefs.ts";
import type { Floor } from "../../model.ts";
import { COMPACT_MAX_PX, COMPACT_MEDIA, SHORT_MEDIA } from "../../phone.ts";
import { uiIcon } from "../../ui-icons.ts";
import type { Fp3dEditor } from "../editor.ts";
import { swapItem } from "./swap.ts";

const STORE_SHUT = "home3d.lib.shut";
const SMALL = `(max-width: ${COMPACT_MAX_PX}px)`;
const matches = (q: string) => typeof matchMedia === "function" && matchMedia(q).matches;

interface Dock {
  /** The narrow library was closed by hand (remembered on this device); its button at the left edge brings it back. */
  shut: boolean;
  /** The panel is open over the house, and what was chosen then: it goes with that choice. */
  details: boolean;
  about: boolean;
  /** The library was asked for beside the plan and the house on a small screen: for as long as both show. */
  asked: boolean;
}
const docks = new WeakMap<object, Dock>();

export function dockState(ed: Fp3dEditor): Dock {
  let d = docks.get(ed);
  if (!d) {
    d = { shut: false, details: false, about: false, asked: false };
    try {
      d.shut = localStorage.getItem(STORE_SHUT) === "1";
    } catch {
      // no storage: open
    }
    docks.set(ed, d);
  }
  return d;
}

/**
 * The plan and the house side by side with no room for a third thing (a tablet, an open fold, a small laptop): both have
 * half of it, and the library and the details stay shut until asked for and then lie over the plan, never over the house.
 */
export function bothSmall(ed: Fp3dEditor): boolean {
  return !ed._phone && !ed.topic && ed.shownView() === "both" && matches(SMALL) && (ed._tool === "select" || ed._tool === "furniture");
}

/** How the library stands beside the house or the plan now; null: it does not (a phone, a sheet, another tool). */
export function dockKind(ed: Fp3dEditor): "wide" | "narrow" | null {
  if (ed._phone || ed._sheeted || ed.topic || !ed.isEditor || !ed.floor) return null;
  if (bothSmall(ed)) return "narrow";
  const furnishing = ed._tool === "furniture" || !!swapItem(ed);
  if (matches(COMPACT_MEDIA) || (matches("(max-width: 1024px)") && matches(SHORT_MEDIA))) return furnishing || (ed._tool === "select" && ed.planHidden()) ? "narrow" : null;
  return furnishing ? "wide" : null;
}

export function setDockShut(ed: Fp3dEditor, shut: boolean): void {
  if (bothSmall(ed)) dockState(ed).asked = !shut;
  else {
    dockState(ed).shut = shut;
    writeKey(STORE_SHUT, shut ? "1" : "0");
  }
  if (shut) ed._itemPicker = false;
  // closing it while furnishing ends the furnishing: the tool is the library
  if (shut && ed._tool === "furniture") ed.setTool("select");
  ed.requestUpdate();
}

const chosen = (ed: Fp3dEditor) => !!(ed._furnitureId || ed._deviceId || ed._openingId || ed._outdoorId || ed._wallId || ed._petId);

/** The panel over the house or the plan: only when asked for, it would lie on what was just chosen. */
export function detailsOpen(ed: Fp3dEditor): boolean {
  const d = dockState(ed);
  if (d.details && d.about && !chosen(ed) && !ed._roomId) d.details = false;
  return d.details;
}

export function setDetails(ed: Fp3dEditor, open: boolean): void {
  const d = dockState(ed);
  d.details = open;
  d.about = chosen(ed) || !!ed._roomId;
  ed._sideOpen = open;
  ed.requestUpdate();
}

// with nothing chosen the hint bar of the 3D house says it (toolbar.ts renderHint)
export function renderDocked(ed: Fp3dEditor, kind: "wide" | "narrow", floor: Floor | undefined): TemplateResult {
  const d = dockState(ed);
  const small = bothSmall(ed);
  const swap = !!swapItem(ed);
  if (!small) d.asked = false;
  if (swap) d.details = false;
  const shut = kind === "narrow" && (small ? !d.asked : d.shut) && ed._tool !== "furniture" && !swap;
  // (the panel would lie on what is being swapped)
  const open = detailsOpen(ed) && !swap;
  const close = html`<button slot="end" class="fp3d-btn fp3d-icon-btn fp3d-dock-x" aria-label=${ed.t("close")} title=${ed.t("close")} @click=${() => (kind === "narrow" ? setDockShut(ed, true) : swap ? (ed._itemPicker = false) : ed.setTool("select"))}>${uiIcon("x")}</button>`;
  return html`${small ? html`<i class="fp3d-both-small" hidden></i>` : nothing}${shut
      ? html`<button class="fp3d-dock-tab" aria-label=${ed.t("library_crumb")} title=${ed.t("library_crumb")} @click=${() => (setDockShut(ed, false), ed.requestUpdate())}>${uiIcon("sofa")}</button>`
      : html`<aside class="fp3d-dock fp3d-dock-${kind}" aria-label=${ed.t("library_crumb")}>${ed.renderLibrary(kind, close)}</aside>`}
    ${open
      ? html`<aside class="fp3d-side fp3d-side-overlay">${ed.renderSideGrip()}${ed.renderNavRow(ed.sideBack(), true)}${ed.renderSide(floor)}</aside>`
      : chosen(ed) || ed._roomId
        ? html`<button class="fp3d-btn fp3d-dock-details" title=${ed.t("side_details")} @click=${() => setDetails(ed, true)}>${uiIcon("sliders")} ${ed.t("details")}</button>`
        : nothing}
    ${ed.planHidden() && ed._tool === "furniture" && !ed.furnitureItem && !ed._placing && ed.selectedFix && !ed.planNote() ? html`<div class="fp3d-dock-hint" role="status">${ed.hintText()}</div>` : nothing}`;
}
