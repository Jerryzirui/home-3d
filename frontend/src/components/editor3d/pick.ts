// What lies under a point of the 3D house, in the plan's terms (#907).

import type { Mesh, Raycaster } from "three";
import type { Floor, Vec2 } from "../../model.ts";
import { foldShown } from "../../viewer/fold.ts";
import type { FloorDrawn, HouseViewer, Tris } from "./viewer.ts";
import type { Hit, WallHit } from "./types.ts";

/** A wall's face this far (m) from a room's edge at most belongs to it: half a thick wall. */
const FACE_REACH = 0.6;

const inside = (p: Vec2, poly: readonly Vec2[]): boolean => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
};

/**
 * The room and edge a wall's face belongs to: `at` a point on the face, `out` the way it looks (x, z). The room the face
 * looks into; the outside of an outer wall belongs to the room behind it. Pure.
 */
export function wallFace(floor: Pick<Floor, "rooms">, at: Vec2, out: Vec2): Pick<WallHit, "roomId" | "edge" | "offset"> | null {
  const len = Math.hypot(out[0], out[1]);
  if (len < 0.5) return null;
  const n: Vec2 = [out[0] / len, out[1] / len];
  const near = (roomId?: string) => {
    let best: (Pick<WallHit, "roomId" | "edge" | "offset"> & { d: number }) | null = null;
    for (const r of floor.rooms) {
      if (r.points.length < 3 || (roomId && r.id !== roomId)) continue;
      r.points.forEach((a, edge) => {
        const b = r.points[(edge + 1) % r.points.length];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 0.01) return;
        const u: Vec2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        // the edge runs along the face
        if (Math.abs(u[0] * n[0] + u[1] * n[1]) > 0.2) return;
        const s = (at[0] - a[0]) * u[0] + (at[1] - a[1]) * u[1];
        const d = Math.abs((at[0] - a[0]) * -u[1] + (at[1] - a[1]) * u[0]) + Math.max(0, -s, s - l);
        if (d < FACE_REACH && (!best || d < best.d)) best = { roomId: r.id, edge, offset: Math.min(l, Math.max(0, s)), d };
      });
    }
    return best as (Pick<WallHit, "roomId" | "edge" | "offset"> & { d: number }) | null;
  };
  const hit = near(roomBefore(floor, at, n)) ?? near();
  return hit && { roomId: hit.roomId, edge: hit.edge, offset: hit.offset };
}

/** The room just off a wall's face, `n` the way to look (a unit vector). */
const roomBefore = (floor: Pick<Floor, "rooms">, at: Vec2, n: Vec2) => floor.rooms.find((r) => r.points.length >= 3 && inside([at[0] + n[0] * 0.3, at[1] + n[1] * 0.3], r.points))?.id;

/** The first triangle a ray meets that is really there: the part of a wall above the cut is folded away in the shader only. */
function standing(v: HouseViewer, fv: FloorDrawn, ray: Raycaster, meshes: Mesh[], glassToo: boolean, past?: (tri: number) => boolean) {
  for (const hit of ray.intersectObjects(meshes.filter((m) => m.visible), false)) {
    if (hit.faceIndex == null || !hit.face || past?.(hit.faceIndex)) continue;
    const fold = (hit.object as Mesh).geometry.getAttribute("fold")?.getX(hit.face.a) ?? 32;
    // (the upper part of a wall, of an item, and of what hangs on a wall: geo.ts)
    if (v.wallMode === "cut" && [0, 4, 7].includes(Math.floor(fold / 16)) && !foldShown(fold, fv.mask.standing.value, fv.mask.glass.value)) continue;
    if (!glassToo && Math.floor(fold / 16) < 2 && (fv.mask.glass.value & (1 << fold % 16)) !== 0) continue;
    return hit;
  }
  return null;
}

const holds = (list: Tris[], tri: number) => list.find((r) => tri >= r.start && tri < r.end)?.id;

/** The first part of a door or window under a point, whatever stands before it. */
const openAt = (v: HouseViewer, fv: FloorDrawn, ray: Raycaster) => standing(v, fv, ray, [fv.framesMesh, fv.glassMesh, fv.blindsMesh], true);

/** What the ray of one point meets first, and how far away it is (Infinity: not known, a device's lamp). */
function pointHit(v: HouseViewer, fv: FloorDrawn, plan: Floor, x: number, y: number): (Hit & { d: number }) | null {
  const base = fv.group.position.y;
  const ray = v.rayAt(x, y);
  const first = v.itemAt(x, y);
  const item = first?.id != null ? first : null;
  const open = openAt(v, fv, ray);
  const openId = open && holds(open.object === fv.framesMesh ? fv.frameTris : open.object === fv.glassMesh ? fv.glassTris : fv.blindTris, open.faceIndex!);
  if (item && item.fv === fv && (!openId || item.d <= open!.distance)) return { kind: "furniture", id: item.id!, y: item.y - base, d: item.d };
  // a solid wall before all of it: the press is the wall's, so the room's on this side of it, else the one behind it
  const wall = first?.fv === fv ? first.wall : undefined;
  const walled = !!wall && (!openId || first!.d < open!.distance);
  if (walled && !wall.lamp) {
    const { x: dx, z: dz } = ray.ray.direction;
    const l = Math.hypot(dx, dz) || 1;
    const id = roomBefore(plan, wall.at, [-dx / l, -dz / l]) ?? wallFace(plan, wall.at, wall.out)?.roomId ?? roomBefore(plan, wall.at, [dx / l, dz / l]);
    return id ? { kind: "room", id, y: 0, d: first!.d } : null;
  }
  if (openId && !walled && plan.openings.some((o) => o.id === openId)) return { kind: "opening", id: openId, y: open!.point.y - base, d: open!.distance };
  const { origin, direction } = ray.ray;
  const down = direction.y < -1e-4 ? (base - origin.y) / direction.y : Infinity;
  const other = v.pick(x, y);
  if (other && "entity" in other) return plan.placements.some((p) => p.entity_id === other.entity) ? { kind: "device", id: other.entity, y: 0, d: Infinity } : null;
  return other?.roomId ? { kind: "room", id: other.roomId, y: 0, d: down } : null;
}

export function hitAt(v: HouseViewer, fv: FloorDrawn, plan: Floor, x: number, y: number): Hit | null {
  return pointHit(v, fv, plan, x, y);
}

/** The pad of a finger (px), and how many of the eight points round it must lie on a door or window. */
const PAD_PX = 12;
const PAD_LEAST = 3;
const PAD = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4) * PAD_PX, Math.sin((i * Math.PI) / 4) * PAD_PX] as const);

/**
 * The door or window a finger lies on, though its middle meets something behind it: `at` gives what a point meets. A thin
 * frame or a door cut low is a small mark on a phone, and what one sees over or through its wall is large (#927). The
 * nearest one counts, and only what is nearer than the middle's own hit. Pure.
 */
export function openingUnder(at: (dx: number, dy: number) => (Pick<Hit, "kind" | "id"> & { d: number }) | null): string | null {
  const mid = at(0, 0);
  // (nothing there is the lawn or the sky: a finger beside the house; a lamp's place in the depth is not known)
  if (!mid || mid.kind === "opening" || mid.d === Infinity) return null;
  const seen = new Map<string, { n: number; d: number }>();
  for (const [dx, dy] of PAD) {
    const h = at(dx, dy);
    if (h?.kind !== "opening" || h.d >= mid.d) continue;
    const s = seen.get(h.id);
    seen.set(h.id, { n: (s?.n ?? 0) + 1, d: Math.min(s?.d ?? Infinity, h.d) });
  }
  return [...seen].filter(([, s]) => s.n >= PAD_LEAST).sort(([, p], [, q]) => p.d - q.d)[0]?.[0] ?? null;
}

/** What a finger's tap takes. A second tap on the same place takes what lies behind the chosen door or window. */
export function fingerHit(v: HouseViewer, fv: FloorDrawn, plan: Floor, x: number, y: number, chosen: string | null): Hit | null {
  const mid = pointHit(v, fv, plan, x, y);
  // (round the middle only doors and windows count: a look at their own few meshes is enough where there is none)
  const id = openingUnder((dx, dy) => (!dx && !dy ? mid : openAt(v, fv, v.rayAt(x + dx, y + dy)) ? pointHit(v, fv, plan, x + dx, y + dy) : null));
  return id && id !== chosen ? { kind: "opening", id, y: 0 } : mid;
}

/** An item's box in the picture (px). */
export interface Seen {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** An item narrower than this in the picture is a small mark (px), and so far beside it still means it: a mouse, a finger. */
const SMALL_PX = 48;
export const CATCH = { mouse: 7, touch: 16 };

/** Whether all of it is a small mark there. */
export const isSmallMark = (b: Seen) => Math.min(b.x1 - b.x0, b.y1 - b.y0) < SMALL_PX;

/**
 * A thin part of a larger thing (the pole of a lamp, the leg of a table) within `pad` px: what `at` finds beside the
 * pointer and no longer some way further on. Beside a sofa it is the floor one means. Pure.
 */
export function thinBeside(at: (dx: number, dy: number) => string | null | undefined, pad: number): string | null {
  for (const r of [pad / 2, pad])
    for (let i = 0; i < 8; i++) {
      const [c, s] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      const id = at(c * r, s * r);
      if (id && at(c * (r + THIN_PX), s * (r + THIN_PX)) !== id) return id;
    }
  return null;
}
const THIN_PX = 14;

/** The items whose box a pointer just missed or is in, the nearest first (#920). Pure. */
export function missed(seen: readonly Seen[], x: number, y: number, pad: number): string[] {
  return seen
    .map((b) => ({ id: b.id, d: Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1)), m: Math.hypot((b.x0 + b.x1) / 2 - x, (b.y0 + b.y1) / 2 - y) }))
    .filter((b) => b.d <= pad)
    .sort((a, b) => a.d - b.d || a.m - b.m)
    .map((b) => b.id);
}

/**
 * What a finger's tap on a device's badge takes. On a phone the badge of a doorbell covers the door it hangs beside (#929):
 * the door wins there, and a second tap on the same place takes the device. Pure.
 */
export function badgeOver(device: string, under: Pick<Hit, "kind" | "id"> | null, chosen: string | null): Hit {
  return under?.kind === "opening" && under.id !== chosen ? { kind: "opening", id: under.id, y: 0 } : { kind: "device", id: device, y: 0 };
}

/** The face of a wall under a point. `through`: the items one reaches the wall behind (all, or a shower's glass); without it none. */
export function wallAt(v: HouseViewer, fv: FloorDrawn, plan: Floor, x: number, y: number, through?: (id: string) => boolean): WallHit | null {
  const walls = fv.geo.wallTris ?? 0;
  const hit = standing(v, fv, v.rayAt(x, y), [fv.wallMesh], false, through && ((tri) => tri >= walls && !!through(holds(fv.geo.furnitureTris, tri) ?? "")));
  if (!hit || hit.faceIndex! >= walls) return null;
  const at: Vec2 = [hit.point.x, hit.point.z];
  const face = wallFace(plan, at, [hit.face!.normal.x, hit.face!.normal.z]);
  return face && { ...face, at, y: hit.point.y - fv.group.position.y };
}
