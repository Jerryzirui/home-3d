// What a press on the house takes in the editor (#921): the nearest item that is drawn, and none behind a wall that stands
// solid before it. Walls that are cut away or glass let it through, as one sees through them.

import type { BufferGeometry } from "three";
import type { Vec2 } from "../model.ts";
import { foldShown } from "./fold.ts";

interface Tris {
  id: string;
  start: number;
  end: number;
}

/** A hit of three's ray, nearest first. */
export interface RayHit {
  distance: number;
  faceIndex?: number | null;
  face?: { a: number; normal: { x: number; z: number } } | null;
  point: { x: number; y: number; z: number };
  object: unknown;
}

/** The parts of a floor's view used here (viewer3d.ts FloorView). */
export interface HitFloor {
  wallMesh: unknown;
  lampMesh: unknown;
  geo: { furnitureTris: readonly Tris[]; wallTris?: number };
  lampTris: readonly Tris[];
  lampFurnTris: readonly Tris[];
  mask: { standing: { value: number }; glass: { value: number } };
}

/** An item, or (id null) the solid wall before everything else: where, the way its face looks, and whether a device's lamp hangs before it. */
export interface ItemHit<F> {
  fv: F;
  id: string | null;
  y: number;
  d: number;
  wall?: { at: Vec2; out: Vec2; lamp: boolean };
}

/** What hangs on a wall may lie this far (m) in its face and is still before it. */
const IN_FACE = 0.03;

const inRange = (list: readonly Tris[], tri: number) => list.find((r) => tri >= r.start && tri < r.end)?.id;

/**
 * The first item under the ray. `floorOf`: the floor a hit's mesh belongs to; `whose`: the item of a mesh that is not merged
 * with others (an own model, a rack's gear, a lit screen), undefined for the merged ones.
 */
export function itemHit<F extends HitFloor>(hits: readonly RayHit[], floorOf: (hit: RayHit) => F | undefined, whose: (hit: RayHit, fv: F) => string | null | undefined): ItemHit<F> | null {
  let wall: ItemHit<F> | null = null;
  let lamp = false;
  for (const hit of hits) {
    if (wall && hit.distance > wall.d + IN_FACE) break;
    const fv = floorOf(hit);
    if (!fv) continue;
    const at = { fv, y: hit.point.y, d: hit.distance };
    const own = whose(hit, fv);
    if (own) return { ...at, id: own };
    if (own === null || hit.faceIndex == null) continue;
    const tri = hit.faceIndex;
    if (hit.object === fv.lampMesh) {
      const id = inRange(fv.lampFurnTris, tri);
      if (id) return { ...at, id };
      if (!wall && inRange(fv.lampTris, tri)) lamp = true;
      continue;
    }
    const fold = hit.face ? (hit.object as { geometry: BufferGeometry }).geometry.getAttribute("fold")?.getX(hit.face.a) : undefined;
    if (fold !== undefined && !foldShown(fold, fv.mask.standing.value, fv.mask.glass.value)) continue;
    const id = inRange(fv.geo.furnitureTris, tri);
    if (id) return { ...at, id };
    if (!wall && hit.face && tri < (fv.geo.wallTris ?? 0)) wall = { ...at, id: null, wall: { at: [hit.point.x, hit.point.z], out: [hit.face.normal.x, hit.face.normal.z], lamp } };
  }
  return wall;
}
