// What hangs on a wall shares its fate (#869). A wall that turns into glass before the camera, or goes from an open room,
// left what hung on it in the air: the brown back of a picture, a round thermostat like an egg over the plant. One rule
// for every home, by where the thing really hangs and not by what it is called:
//   - a picture, a mirror, a flat shelf and what stands on it: gone with the wall;
//   - a small device (a thermostat, a meter, a sensor): faint, like a lamp that is off, and a tap still finds it;
//   - a big thing one uses there (a television, a radiator, a battery), and what is as deep as a cupboard (its lamp
//     would hang there without it): it stays;
//   - at the ceiling, which is never drawn, a small device (a smoke alarm, an access point) goes when one looks down on
//     it, and a bigger thing (a fan, a projector) is faint;
//   - what hangs on the outer face, or at a door or a window that itself stays: it stays with that.
import { GANG_TYPES, isLamp, type Floor, type Vec2 } from "../model.ts";
import { placeWallPlate, type Wall } from "../geometry/walls.ts";
import { mountBase, packItem } from "../packs.ts";
import { FLAT, HUNG, HUNG_DEEP, HUNG_UP, HUNG_UP_SMALL, SMALL } from "./geo.ts";

/** How far from the wall's face a thing's back may be (metres). */
const NEAR = 0.07;
/** A device up to this big (metres; square metres) is a small one. */
const SMALL_SIDE = 0.5;
const SMALL_FACE = 0.12;
/** A device at the ceiling up to this wide and this high is a small one. */
const PUCK = 0.3;
const PUCK_HIGH = 0.15;

export interface HangItem {
  x: number;
  z: number;
  rotation: number;
  w: number;
  d: number;
  h: number;
}
/** The part of an opening this needs (build.ts OpeningInfo). */
export interface HangOpening {
  start: Vec2;
  axis: Vec2;
  width: number;
  sill: number;
  top: number;
}

/** The wall a thing hangs on with its back: its index, whether on its outer face, and whether at one of its openings; null: on none. */
export function wallBehind(walls: readonly Wall[], normals: readonly (Vec2 | null)[], openings: readonly HangOpening[], f: HangItem, base: number, near = NEAR): { wall: number; outside: boolean; opening: boolean } | null {
  const a = (f.rotation * Math.PI) / 180;
  const front: Vec2 = [-Math.sin(a), Math.cos(a)];
  let best: { wall: number; outside: boolean; opening: boolean } | null = null;
  let least = near;
  walls.forEach((w, i) => {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (len < 0.05) return;
    const u: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const s = (f.x - w.a[0]) * u[0] + (f.z - w.a[1]) * u[1];
    if (s < -0.02 || s > len + 0.02) return;
    const n: Vec2 = [-u[1], u[0]];
    const turned = front[0] * n[0] + front[1] * n[1];
    if (Math.abs(turned) < 0.95) return;
    const side = turned > 0 ? 1 : -1;
    const t = (f.x - w.a[0]) * n[0] + (f.z - w.a[1]) * n[1];
    // from the wall's face on the side it looks to, to its back
    const off = Math.abs(side * t - f.d / 2 - (side > 0 ? w.left : w.right));
    if (off >= least) return;
    least = off;
    const out = normals[i];
    const at = (o: HangOpening): boolean => {
      const [x, z] = [o.start[0] - w.a[0], o.start[1] - w.a[1]];
      if (Math.abs(x * n[0] + z * n[1]) > 0.02 || Math.abs(o.axis[0] * n[0] + o.axis[1] * n[1]) > 0.02) return false;
      const u0 = x * u[0] + z * u[1];
      const u1 = u0 + o.width * (o.axis[0] * u[0] + o.axis[1] * u[1]);
      return s > Math.min(u0, u1) && s < Math.max(u0, u1) && base < o.top && base + f.h > o.sill;
    };
    best = { wall: i, outside: !!out && front[0] * out[0] + front[1] * out[1] > 0, opening: openings.some(at) };
  });
  return best;
}

/**
 * A light placed on its own whose icon is hidden for good (#921): a group over lamps that are drawn themselves, mostly. It
 * draws no lamp and no glow in the air; it lights its room and stays in the lists. A lamp that is furniture stays.
 */
export const bodiless = (d: { lamp?: unknown; show?: string; furnitureId?: string }): boolean => !!d.lamp && d.show === "never" && !d.furnitureId;

/** Whether a device is so small that nobody misses it while its wall is away. */
export const isSmall = (f: { w: number; h: number }): boolean => Math.max(f.w, f.h) <= SMALL_SIDE && f.w * f.h <= SMALL_FACE;

/** The same for one at the ceiling: a smoke alarm, a sensor, an access point, a loudspeaker, a dome camera. */
export const isPuck = (f: { w: number; d: number; h: number }): boolean => Math.max(f.w, f.d) <= PUCK && f.h <= PUCK_HIGH;

/** Whether a thing stands on or in another that hangs (books on a wall shelf). */
export function standsOn(f: HangItem, base: number, on: HangItem, onBase: number): boolean {
  if (base < onBase - 0.02 || base > onBase + on.h + 0.03) return false;
  const a = (on.rotation * Math.PI) / 180;
  const [x, z] = [f.x - on.x, f.z - on.z];
  return Math.abs(x * Math.cos(a) + z * Math.sin(a)) <= on.w / 2 && Math.abs(-x * Math.sin(a) + z * Math.cos(a)) <= on.d / 2 + 0.01;
}

/**
 * The fold bucket of the wall that a wall lamp or a camera of a room is fixed to (the lamps have a mesh of their own); -1:
 * none, as for every other lamp: one on a bedside table by the wall stays with its table.
 */
export function lampWall(geo: { walls2d: readonly Wall[]; wallBuckets: readonly number[]; buckets: readonly (Vec2 | null)[]; openings: readonly HangOpening[] }, d: { x: number; z: number; rotation?: number; size?: readonly number[]; lamp?: string | null; model?: string | null }, y: number): number {
  if (d.lamp ? d.lamp !== "wall" : !d.model || d.model === "camera_ceiling") return -1;
  const [w, dd, h] = d.size ?? [0.1, 0.1, 0.1];
  // (a built-in one has its place on the wall's face or a little before it)
  const on = wallBehind(geo.walls2d, geo.wallBuckets.map((b) => geo.buckets[b] ?? null), geo.openings, { x: d.x, z: d.z, rotation: d.rotation ?? 0, w: w!, d: dd!, h: h! }, y, 0.12);
  return on && !on.outside ? geo.wallBuckets[on.wall]! : -1;
}

/** How a thing hangs: what goes on top of its fold value (geo.ts), and the bucket of the wall it goes with (-1: none). */
export interface Hang {
  hung: number;
  bucket: number;
  /** The bucket of the wall at its back, also of a thing that stays when that wall goes (-1: none): the editor's cut view (#917). */
  back: number;
}

/** What of a floor hangs, by item. `normals` and `openings` are its fold buckets' (build.ts), `bucketOf` says each wall's. */
export function hangsOf(floor: Floor, walls: readonly Wall[], normals: readonly (Vec2 | null)[], bucketOf: readonly number[], openings: readonly HangOpening[]): Map<string, Hang> {
  const out = new Map<string, Hang>();
  const faces = bucketOf.map((b) => normals[b] ?? null);
  const shelves: { f: HangItem; base: number; hang: Hang }[] = [];
  const later: { id: string; f: HangItem; base: number; small: boolean }[] = [];
  for (const f of floor.furniture) {
    if (isLamp(f.type)) continue;
    const item = packItem(f.type);
    const mount = item?.mount;
    let base = mountBase(floor, f);
    // (a device of another kind that was moved up under the ceiling is one there too)
    if (mount === "ceiling" || (f.entity && isPuck(f) && base + f.h > floor.height - 0.03 && !wallBehind(walls, faces, openings, f, base))) {
      out.set(f.id, { hung: isPuck(f) ? HUNG_UP_SMALL : HUNG_UP, bucket: -1, back: -1 });
      continue;
    }
    const small = !!f.entity && isSmall(f);
    // (a basket is meant for the floor and stands on a shelf all the same)
    if (base > 0.3 && (small || !f.entity)) later.push({ id: f.id, f, base, small });
    if (mount === "surface") continue;
    let at: HangItem = f;
    if (GANG_TYPES.has(f.type)) {
      const p = placeWallPlate(walls, f, floor.height, base);
      at = { ...f, x: p.x, z: p.z };
      base = p.y;
    }
    const thin = Math.min(f.w, f.d);
    // (what is made to stand and has a wall behind it stands on something: it hangs nowhere)
    const on = base > 0.05 && (!item || mount === "wall") ? wallBehind(walls, faces, openings, at, base) : null;
    const wall = on && !on.outside && !on.opening ? on.wall : -1;
    // (a device stays: one opens the room to use it)
    const hung = f.entity
      ? wall >= 0 && small ? SMALL : thin <= 0.16 && f.h > 0.05 ? FLAT : 0
      : (base > 0.3 && thin <= 0.16) || (wall >= 0 && isSmall(f)) ? HUNG : base >= 1 && thin <= 0.45 ? HUNG_DEEP : thin <= 0.16 && f.h > 0.05 ? FLAT : 0;
    const hang = { hung, bucket: wall >= 0 && (hung === HUNG || hung === SMALL) ? bucketOf[wall]! : -1, back: wall >= 0 ? bucketOf[wall]! : -1 };
    if (hung) out.set(f.id, hang);
    if (hang.bucket >= 0 && hung !== SMALL) shelves.push({ f: at, base, hang });
  }
  // what stands on a flat wall shelf goes with it
  for (const { id, f, base, small } of later) {
    const on = shelves.find((s) => standsOn(f, base, s.f, s.base));
    if (on) out.set(id, small ? { ...on.hang, hung: SMALL } : on.hang);
  }
  return out;
}
