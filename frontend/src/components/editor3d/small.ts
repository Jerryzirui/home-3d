// What a phone, an open fold and a tablet need beyond the rest (#915). The library's place is editor/lib-dock.ts and
// editor/phone.ts; "only a chosen item moves" is move.ts.
//
// A finger covers the item it moves, so what is said about its place must reach out from under it: the mark on the floor
// is that much larger for a finger.

import type { Vec2 } from "../../model.ts";
import type { House } from "./house.ts";
import type { HouseTool } from "./types.ts";

/** How far a mark reaches round an item (px) for a finger; a mouse leaves the item in view. */
const FINGER_RIM_PX = 26;

/** The rim round an item's mark in metres: never less than `least`, at a finger as wide on the screen as above, up to 0.6 m. */
export function rimFor(metresPerPx: number, finger: boolean, least: number): number {
  return finger ? Math.min(0.6, Math.max(least, metresPerPx * FINGER_RIM_PX)) : least;
}

/** The same for what stands at `at` in this house, by the pointer this device has (fit.ts). */
export function rimAt(h: House, at: Vec2, least: number): number {
  return rimFor(h.metresPerPixel(at), typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches, least);
}

export const small: HouseTool = { id: "small" };
