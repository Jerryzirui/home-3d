// Where a floor is open: a stairwell set on it, and the stairs of the floor below that reach up to it. The 3D view cuts
// them out (viewer/build.ts), the rules of a good place keep furniture off them (components/editor/place-rules.ts).

import { furnitureFootprint, STAIR_TYPES, stairsULayout, type Floor, type Furniture, type Vec2 } from "../model.ts";
import { fitParts } from "../pack-scale.ts";
import { packItem, type PackItem } from "../packs.ts";
import { hull } from "../surroundings.ts";
import { clipConvex } from "./area.ts";
import { mergeHoles } from "./holes.ts";

export function ccw(points: Vec2[]): Vec2[] {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a >= 0 ? points : [...points].reverse();
}

/** Ceiling openings of a floor: stairs on the floor directly below that reach up to it. */
export function stairHoles(floors: readonly Floor[], floor: Floor): Vec2[][] {
  return mergeHoles(stairHoleParts(floors, floor));
}

/** The openings of a floor one by one (each convex), for cutting them room by room before merging them. */
export function stairHoleParts(floors: readonly Floor[], floor: Floor): Vec2[][] {
  // a stairwell opening placed on this floor cuts its floor; stairs below that reach up here do too
  const own = floor.furniture.filter((f) => f.type === "stairwell").map(furnitureFootprint);
  const below = floors.filter((f) => f.elevation < floor.elevation).sort((p, q) => q.elevation - p.elevation)[0];
  if (!below) return own;
  const stairs = below.furniture
    // a flight starting from a raised landing (its mount height) reaches up that much higher
    .filter((f) => (STAIR_TYPES.has(f.type) || f.type === "loft_ladder" || packItem(f.type)?.hole) && below.elevation + (f.mount_y ?? 0) + f.h >= floor.elevation - 0.3)
    .flatMap((f) => {
      if (f.type === "stairs_u") return uStairHole(f);
      const item = packItem(f.type);
      return item?.hole ? packStairHole(f, item) : [furnitureFootprint(f)];
    });
  // overlapping openings become one outline (an L-shaped stairwell made of two) – after cutting, room by room
  return [...own, ...stairs];
}

/**
 * The opening a U-stair needs: its whole footprint on the side of the first flight and the landing, but on the second
 * flight's side only up to its top tread. With an even number of risers that flight is a tread shorter than the first,
 * and the floor above keeps the strip in front of it instead of a hole with nothing under it. Ported from NeonPlan 3D
 * 3.1 (MIT, Mastershort).
 */
export function uStairHole(f: Furniture): Vec2[][] {
  const { steps2, fw, landing, run } = stairsULayout(f.w, f.d, f.h);
  const zTop = -f.d / 2 + landing + run * steps2;
  if (zTop >= f.d / 2 - 1e-6) return [furnitureFootprint(f)];
  const a = (f.rotation * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const mx = f.mirror ? -1 : 1;
  const tf = (lx: number, lz: number): Vec2 => [f.x + mx * lx * c - lz * s, f.z + mx * lx * s + lz * c];
  const rect = (x0: number, z0: number, x1: number, z1: number): Vec2[] => {
    const r = [tf(x0, z0), tf(x1, z0), tf(x1, z1), tf(x0, z1)];
    return f.mirror ? r.reverse() : r;
  };
  const xb0 = f.w / 2 - fw;
  return [rect(-f.w / 2, -f.d / 2, xb0, f.d / 2), rect(xb0, -f.d / 2, f.w / 2, zTop)];
}

/**
 * The opening a pack stair needs: where its parts stand (treads, landings, flights) instead of its whole box. An
 * L-stair leaves the corner beside its first flight empty, and the floor above keeps it there. Each part is grown by
 * a centimetre so neighbouring treads overlap and merge into one outline. Ported from NeonPlan 3D 3.1 (MIT, Mastershort).
 */
export function packStairHole(f: Furniture, item: PackItem): Vec2[][] {
  const a = (f.rotation * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const mx = f.mirror ? -1 : 1;
  const tf = (lx: number, lz: number): Vec2 => [f.x + mx * lx * c - lz * s, f.z + mx * lx * s + lz * c];
  const grow = 0.01;
  const out: Vec2[][] = [];
  // a kit stair (#596) knows its opening: the treads that need the headroom, each outline convex
  if (item.opening?.length) {
    for (const ring of item.opening) {
      const pts = ring.map(([x, z]) => tf(x * f.w, z * f.d));
      out.push(f.mirror ? pts.reverse() : pts);
    }
    return out;
  }
  // winder treads (parts set at an angle, one after the other) open the floor together: the outline around them, kept
  // inside the stair's footprint, instead of their rectangles with points and gaps along the edge. Ported from
  // NeonPlan 3D 4.3.1 (MIT, Mastershort).
  const footprint = ccw(furnitureFootprint(f));
  let fan: Vec2[] = [];
  const closeFan = () => {
    const ring = fan.length ? clipConvex(ccw(hull(fan)), footprint) : [];
    if (ring.length >= 3) out.push(ring);
    fan = [];
  };
  for (const p of fitParts(item, f.w, f.d, f.h)) {
    // a loft's footprint takes in its top rectangle as well
    const tx = p.tx ?? p.x;
    const tz = p.tz ?? p.z;
    const tw = p.tw ?? p.w;
    const td = p.td ?? p.d;
    const x0 = Math.min(p.x - p.w / 2, tx - tw / 2) * f.w - grow;
    const x1 = Math.max(p.x + p.w / 2, tx + tw / 2) * f.w + grow;
    const z0 = Math.min(p.z - p.d / 2, tz - td / 2) * f.d - grow;
    const z1 = Math.max(p.z + p.d / 2, tz + td / 2) * f.d + grow;
    if (x1 - x0 < 0.03 || z1 - z0 < 0.03) continue;
    // a turned part turns around its own centre, as the model draws it
    const cx = p.x * f.w;
    const cz = p.z * f.d;
    const r = p.rot ? (p.rot * Math.PI) / 180 : 0;
    const rc = Math.cos(r);
    const rs = Math.sin(r);
    // (turned in the item's own size and stretched with it, as the model draws it; a part with a fixed measure turns as it is)
    const kx = p.fix ? 1 : item.size[0] / f.w || 1;
    const kz = p.fix ? 1 : item.size[1] / f.d || 1;
    const turn = (x: number, z: number): Vec2 => {
      if (!r) return tf(x, z);
      const dx = (x - cx) * kx;
      const dz = (z - cz) * kz;
      return tf(cx + (dx * rc - dz * rs) / kx, cz + (dx * rs + dz * rc) / kz);
    };
    const ring = [turn(x0, z0), turn(x1, z0), turn(x1, z1), turn(x0, z1)];
    // turned off the item's axes (not by a multiple of 90°): a winder tread
    if (Math.abs(Math.sin(2 * r)) > 1e-3) {
      fan.push(...ring);
      continue;
    }
    closeFan();
    out.push(f.mirror ? ring.reverse() : ring);
  }
  closeFan();
  return out.length ? out : [furnitureFootprint(f)];
}
