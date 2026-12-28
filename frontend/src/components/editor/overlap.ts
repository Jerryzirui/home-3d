// The Warnings in the toolbar (#914): the counter and its list are a lazy chunk (warnings-list.ts), for the rules behind
// them (place-rules.ts) are asked once the editor stands. "Rooms overlap" (#1195) is one line of that list.

import { nothing } from "lit";
import { once } from "../../lazy-part.ts";
import type { Floor, Furniture } from "../../model.ts";
import type { Fp3dEditor } from "../editor.ts";

let part: typeof import("./warnings-list.ts") | null = null;
const load = once(() => import("./warnings-list.ts").then((m) => void (part = m)));

/** The way from an original to a free place for its copy (null: none, or the rules are not there yet). */
export const besideOf = (ed: Fp3dEditor, copies: readonly Furniture[]) => part?.besideOf(ed, copies) ?? null;

/** What the walls say of rooms that overlap, as the editor hands it to the toolbar. */
export const renderOverlap = (_ed: Fp3dEditor, _floor: Floor | undefined, warnings: string[]): string[] => warnings;

/** The counter with its list; nothing while all is well. */
export function renderWarnings(ed: Fp3dEditor, floor: Floor | undefined, pairs: unknown) {
  if (!floor) return nothing;
  if (part) return part.renderList(ed, floor, Array.isArray(pairs) ? (pairs as string[]) : []);
  void load().then(() => ed.requestUpdate(), () => undefined);
  return nothing;
}
