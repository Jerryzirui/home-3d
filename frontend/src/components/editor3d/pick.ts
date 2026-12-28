// What lies under a point of the 3D house, in the plan's terms (#907).

import type { Mesh, Raycaster } from "three";
import type { Floor, Vec2 } from "../../model.ts";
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
function standing(v: HouseViewer, fv: FloorDrawn, ray: Raycaster, meshes: Mesh[], glassToo: boolean) {
  for (const hit of ray.intersectObjects(meshes.filter((m) => m.visible), false)) {
    if (hit.faceIndex == null || !hit.face) continue;
    const fold = (hit.object as Mesh).geometry.getAttribute("fold")?.getX(hit.face.a) ?? 32;
    // (the upper part of a wall, of an item, and of what hangs on a wall: geo.ts)
    if (v.wallMode === "cut" && [0, 4, 7].includes(Math.floor(fold / 16))) continue;
    if (!glassToo && Math.floor(fold / 16) < 2 && (fv.mask.glass.value & (1 << fold % 16)) !== 0) continue;
    return hit;
  }
  return null;
}

const holds = (list: Tris[], tri: number) => list.find((r) => tri >= r.start && tri < r.end)?.id;

export function hitAt(v: HouseViewer, fv: FloorDrawn, plan: Floor, x: number, y: number): Hit | null {
  const base = fv.group.position.y;
  const ray = v.rayAt(x, y);
  const first = v.itemAt(x, y);
  const item = first?.id != null ? first : null;
  const open = standing(v, fv, ray, [fv.framesMesh, fv.glassMesh, fv.blindsMesh], true);
  const openId = open && holds(open.object === fv.framesMesh ? fv.frameTris : open.object === fv.glassMesh ? fv.glassTris : fv.blindTris, open.faceIndex!);
  if (item && item.fv === fv && (!openId || item.d <= open!.distance)) return { kind: "furniture", id: item.id!, y: item.y - base };
  // a solid wall before all of it: the press is the wall's, so the room's on this side of it, else the one behind it
  const wall = first?.fv === fv ? first.wall : undefined;
  const walled = !!wall && (!openId || first!.d < open!.distance);
  if (walled && !wall.lamp) {
    const { x: dx, z: dz } = ray.ray.direction;
    const l = Math.hypot(dx, dz) || 1;
    const id = roomBefore(plan, wall.at, [-dx / l, -dz / l]) ?? wallFace(plan, wall.at, wall.out)?.roomId ?? roomBefore(plan, wall.at, [dx / l, dz / l]);
    return id ? { kind: "room", id, y: 0 } : null;
  }
  if (openId && !walled && plan.openings.some((o) => o.id === openId)) return { kind: "opening", id: openId, y: open!.point.y - base };
  const other = v.pick(x, y);
  if (other && "entity" in other) return plan.placements.some((p) => p.entity_id === other.entity) ? { kind: "device", id: other.entity, y: 0 } : null;
  return other?.roomId ? { kind: "room", id: other.roomId, y: 0 } : null;
}

export function wallAt(v: HouseViewer, fv: FloorDrawn, plan: Floor, x: number, y: number): WallHit | null {
  const hit = standing(v, fv, v.rayAt(x, y), [fv.wallMesh], false);
  if (!hit || hit.faceIndex! >= (fv.geo.wallTris ?? 0)) return null;
  const at: Vec2 = [hit.point.x, hit.point.z];
  const face = wallFace(plan, at, [hit.face!.normal.x, hit.face!.normal.z]);
  return face && { ...face, at, y: hit.point.y - fv.group.position.y };
}
