// Where a thing for a wall hangs (#917): on the wall's face, turned to the room (or, on the outside, away from it). The
// 3D editor hangs a dropped or dragged item with it, and the rules look for a free place along the walls. Pure.

import { furnitureFootprint, signedArea, type Floor, type Furniture, type Vec2 } from "../model.ts";
import { sharedEdge } from "./snap.ts";
import { pointOnRoomEdge } from "./walls.ts";

/** A place on a wall: the room's edge, the metres along it, and how an item stands there. */
export interface WallPose {
  roomId: string;
  edge: number;
  s: number;
  x: number;
  z: number;
  rotation: number;
}

/** One face of a wall at a room's edge: from `a` along `u`, `n` the way it looks, `face` metres before that line. */
export interface Side {
  roomId: string;
  edge: number;
  a: Vec2;
  u: Vec2;
  n: Vec2;
  len: number;
  face: number;
  /** The outer face of an outer wall. */
  out?: boolean;
}

const mm = (v: number) => Math.round(v * 1000) / 1000;

/** The inner faces of the rooms' walls; with `wallExterior` the outer faces of the outer ones too. */
export function sidesOf(floor: Floor, wallInterior: number, wallExterior?: number): Side[] {
  return floor.rooms.filter((r) => r.points.length >= 3).flatMap((r) => {
    const sgn = signedArea(r.points) >= 0 ? 1 : -1;
    return r.points.flatMap((a, edge): Side[] => {
      const b = r.points[(edge + 1) % r.points.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.1) return [];
      const u: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      const n: Vec2 = [-u[1] * sgn, u[0] * sgn];
      const shared = sharedEdge(floor, r.id, a, b);
      const inner: Side = { roomId: r.id, edge, a, u, n, len, face: shared ? wallInterior / 2 : 0 };
      if (shared || wallExterior === undefined) return [inner];
      const thick = r.wall_thickness?.[edge] ?? wallExterior;
      return [inner, { ...inner, a: [a[0] - n[0] * thick, a[1] - n[1] * thick], n: [-n[0], -n[1]], face: 0, out: true }];
    });
  });
}

/** The item with its back flush to a wall, as near to `s` as the wall is long. */
export function poseOn(side: Side, f: Pick<Furniture, "w" | "d">, s: number): WallPose {
  const { a, u, n, len, face } = side;
  const half = Math.min(f.w, len) / 2;
  const at = Math.min(len - half, Math.max(half, s));
  const off = face + f.d / 2;
  const turn = (Math.atan2(-n[0], n[1]) * 180) / Math.PI;
  return { roomId: side.roomId, edge: side.edge, s: at, x: mm(a[0] + u[0] * at + n[0] * off), z: mm(a[1] + u[1] * at + n[1] * off), rotation: ((Math.round(turn * 10) / 10) % 360 + 360) % 360 };
}

/** The wall nearest to a point, and the metres along it. */
export function nearestSide(sides: readonly Side[], [x, z]: Vec2): { side: Side; s: number; m: number } | null {
  let best: { side: Side; s: number; m: number } | null = null;
  for (const side of sides) {
    const [dx, dz] = [x - side.a[0], z - side.a[1]];
    const s = Math.min(side.len, Math.max(0, dx * side.u[0] + dz * side.u[1]));
    const m = Math.hypot(dx - side.u[0] * s, dz - side.u[1] * s);
    if (!best || m < best.m - 1e-6) best = { side, s, m };
  }
  return best;
}

/** The place on a wall an item has now; null: its back is at none. */
export function wallOf(sides: readonly Side[], f: Pick<Furniture, "x" | "z" | "w" | "d" | "rotation">, near = 0.08): { side: Side; s: number } | null {
  let best: { side: Side; s: number } | null = null;
  let least = near;
  for (const side of sides) {
    const [dx, dz] = [f.x - side.a[0], f.z - side.a[1]];
    const s = dx * side.u[0] + dz * side.u[1];
    const off = Math.abs(dx * side.n[0] + dz * side.n[1] - side.face - f.d / 2);
    const turn = Math.abs(((f.rotation - poseOn(side, f, s).rotation + 540) % 360) - 180);
    if (s < -0.02 || s > side.len + 0.02 || off >= least || turn > 5) continue;
    [best, least] = [{ side, s }, off];
  }
  return best;
}

/** Between a copy and its original (m). */
const BESIDE = 0.05;

type Walls = { wall_interior: number; wall_exterior: number };

/**
 * The nearest free place on a face to `near`, at least `by` metres from it: over no window and no other thing at the
 * height it hangs at. `y`: where a thing's foot is.
 */
function freeOn(floor: Floor, f: Furniture, side: Side, near: number, walls: Walls, y: (f: Furniture) => number, by = 0, ok: (p: WallPose) => boolean = () => true): WallPose | null {
  const [y0, y1] = [y(f), y(f) + f.h];
  const level = (a: number, b: number) => a < y1 - 0.02 && b > y0 + 0.02;
  const along = (x: number, z: number) => (x - side.a[0]) * side.u[0] + (z - side.a[1]) * side.u[1];
  const off = (x: number, z: number) => (x - side.a[0]) * side.n[0] + (z - side.a[1]) * side.n[1];
  // all that stands or hangs at this wall at its height, whichever way it is turned
  const taken = floor.furniture.flatMap((m): [number, number][] => {
    if (m.id !== f.id && !level(y(m), y(m) + m.h)) return [];
    const foot = furnitureFootprint(m);
    if (!foot.some(([x, z]) => off(x, z) < side.face + f.d) || !foot.some(([x, z]) => off(x, z) > side.face)) return [];
    const s = foot.map(([x, z]) => along(x, z));
    return [[Math.min(...s), Math.max(...s)]];
  });
  for (const o of floor.openings) {
    const room = floor.rooms.find((r) => r.id === o.room_id);
    if (!room || !level(o.sill, o.sill + o.height)) continue;
    const [x, z] = pointOnRoomEdge(room, o.edge, o.offset);
    if (Math.abs(off(x, z)) < (side.out ? 0.6 : 0.05)) taken.push([along(x, z) - o.width / 2, along(x, z) + o.width / 2]);
  }
  // a wall between rooms stands half in this one at its ends
  const end = walls.wall_interior / 2 + 0.01;
  for (; by <= side.len; by += 0.05)
    for (const s of [near + by, near - by]) {
      const [l, r] = [s - f.w / 2, s + f.w / 2];
      if (l >= end && r <= side.len - end && !taken.some(([a, b]) => l < b + BESIDE - 1e-6 && r > a - BESIDE + 1e-6)) {
        const pose = poseOn(side, f, s);
        if (ok(pose)) return pose;
      }
    }
  return null;
}

/**
 * A copy of what hangs on a wall hangs beside it on the same wall, on the side where there is room; on another wall of the
 * room when this one is full. Null: it hangs on none, or there is no room at all.
 */
export function besideOnWall(floor: Floor, f: Furniture, walls: Walls, y: (f: Furniture) => number): WallPose | null {
  const sides = sidesOf(floor, walls.wall_interior, walls.wall_exterior);
  const on = wallOf(sides, f);
  if (!on) return null;
  const here = freeOn(floor, f, on.side, on.s, walls, y, f.w + BESIDE);
  if (here) return here;
  let best: { pose: WallPose; m: number } | null = null;
  for (const side of sides.filter((q) => q !== on.side && q.roomId === on.side.roomId && !!q.out === !!on.side.out)) {
    const pose = freeOn(floor, f, side, nearestSide([side], [f.x, f.z])!.s, walls, y);
    const m = pose ? Math.hypot(pose.x - f.x, pose.z - f.z) : Infinity;
    if (pose && (!best || m < best.m)) best = { pose, m };
  }
  return best?.pose ?? null;
}

/** What belongs on the outside of a house: from there it goes on the outer face, everything else on the inner one. */
export const OUTDOOR = /outdoor|garden|doorbell|charger|hanging_basket|hose|floodlight|camera/;

/**
 * Where a new thing for a wall hangs when nobody pointed at one: in the room at `at` (or nearest to it), on the free wall
 * that looks most at who looks from `eye`, near `at`. `seen`: how much of a place is in the picture (3: all, 0: it is behind the viewer); the most comes first.
 */
export function hangInView(floor: Floor, f: Furniture, walls: Walls, y: (f: Furniture) => number, at: Vec2, room: string | null, eye: Vec2, seen: (p: WallPose) => number = () => 3): WallPose | null {
  const all = sidesOf(floor, walls.wall_interior, walls.wall_exterior).filter((s) => !!s.out === OUTDOOR.test(f.type));
  const roomId = all.some((s) => s.roomId === room) ? room : nearestSide(all, at)?.side.roomId;
  let best: { pose: WallPose; v: number } | null = null;
  for (const side of all.filter((s) => s.roomId === roomId)) {
    const { s } = nearestSide([side], at)!;
    const much = [3, 2, 1, 0].find((n) => freeOn(floor, f, side, s, walls, y, 0, (p) => seen(p) >= n));
    if (much === undefined) continue;
    const pose = freeOn(floor, f, side, s, walls, y, 0, (p) => seen(p) >= much)!;
    const [dx, dz] = [eye[0] - pose.x, eye[1] - pose.z];
    const facing = (dx * side.n[0] + dz * side.n[1]) / (Math.hypot(dx, dz) || 1);
    const v = facing + (facing > 0.1 ? 4 : 0) + much;
    if (!best || v > best.v) best = { pose, v };
  }
  return best?.pose ?? null;
}

/** Where a ray meets the plane of a face: metres along the wall, height above the floor and distance; null: never. */
export function onFace(side: Side, o: readonly [number, number, number], d: readonly [number, number, number]): { s: number; y: number; t: number } | null {
  const dn = d[0] * side.n[0] + d[2] * side.n[1];
  if (Math.abs(dn) < 1e-4) return null;
  const t = (side.face - ((o[0] - side.a[0]) * side.n[0] + (o[2] - side.a[1]) * side.n[1])) / dn;
  if (t <= 0) return null;
  return { s: (o[0] + d[0] * t - side.a[0]) * side.u[0] + (o[2] + d[2] * t - side.a[1]) * side.u[1], y: o[1] + d[1] * t, t };
}
