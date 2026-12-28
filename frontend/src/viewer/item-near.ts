// Whose a point of a mesh is that holds things of many items (the lit screens, a fridge's doors): pure, for viewer3d.ts.

import type { Floor, Furniture } from "../model.ts";
import { mountBase } from "../packs.ts";

/** A screen stands this far (m) in front of its item at most, a glow reaches this far over it (viewer3d.ts: 0.34 at most). */
const ASIDE = 0.35;
const ABOVE = 0.5;

/**
 * The item a point belongs to: the one whose box it is deepest in, or nearest to. Its height counts: a television over a
 * sideboard, or standing on it, is not the sideboard. `y`: metres above the floor; `may`: only these can own it.
 */
export function itemNear(floor: Floor, x: number, y: number, z: number, may: (f: Furniture) => boolean = () => true): string | null {
  let best: { id: string; d: number } | null = null;
  for (const f of floor.furniture) {
    const a = (f.rotation * Math.PI) / 180;
    const [dx, dz] = [x - f.x, z - f.z];
    const side = Math.max(Math.abs(dx * Math.cos(a) + dz * Math.sin(a)) - f.w / 2, Math.abs(-dx * Math.sin(a) + dz * Math.cos(a)) - f.d / 2);
    if (side >= ASIDE || !may(f)) continue;
    const base = mountBase(floor, f);
    const up = Math.max(base - y, y - base - f.h);
    const d = Math.max(side, up);
    if (up < ABOVE && (!best || d < best.d)) best = { id: f.id, d };
  }
  return best?.id ?? null;
}
