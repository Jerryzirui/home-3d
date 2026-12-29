// What stands on what: a lamp on a sideboard, a book on the table under it. The one rule for a pulled wall (wall-cargo.ts)
// and for everything that moves an item (carryRiders): what stands on it goes with it.

import { builtinBase, furnitureFootprint, pointInPolygon, STAIR_TYPES, type Floor, type Furniture, type Vec2 } from "../model.ts";
import { mountBase, packInfo, packItem, packsVersion } from "../packs.ts";

/** Lower than this lies on the floor (a rug): nothing stands on it. */
export const FLAT = 0.05;

/** A piece with its outline and the heights of its foot and top (m above the floor). */
export interface Piece {
  m: Furniture;
  foot: Vec2[];
  y: number;
  top: number;
}
export function pieceOf(floor: Floor, m: Furniture): Piece {
  const y = mountBase(floor, m);
  return { m, foot: furnitureFootprint(m), y, top: y + m.h };
}

/** What belongs to its spot in the house: stairs, a hole in the floor, a parking place. */
export const fixedPlace = (type: string) => type === "stairwell" || type === "parking" || STAIR_TYPES.has(type) || !!packItem(type)?.hole;

/** The piece a thing at `at`, `y` metres above the floor, stands on or in: the one with the nearest top. */
export function standsOn<P extends Piece>(pieces: readonly P[], at: Vec2, y: number, self?: Furniture): P | undefined {
  let best: P | undefined;
  for (const q of pieces)
    if (q.m !== self && y > q.y + 0.01 && y <= q.top + 0.1 && q.m.h > FLAT && (!best || Math.abs(q.top - y) < Math.abs(best.top - y)) && pointInPolygon(at, q.foot)) best = q;
  return best;
}

/** Its place is on a wall: a picture, a wall cupboard, a radiator, a wall lamp. */
export const hangsOnWall = (f: Pick<Furniture, "type" | "h" | "variant">): boolean => {
  const item = packInfo(f.type);
  return item ? item.mount === "wall" : f.type === "lamp_wall" || f.type === "wall_switch" || f.type === "wall_socket" || builtinBase({ ...f, h: 0.5 }) > 0;
};

/** It hangs on a wall or at the ceiling, whatever is under it. */
const hangs = (f: Furniture) => {
  const item = packItem(f.type);
  return item ? item.mount === "wall" || item.mount === "ceiling" : builtinBase({ ...f, h: 0.5 }) > 0 || /^lamp_(wall|ceiling|pendant)|^led_strip$/.test(f.type);
};

const known = new WeakMap<Floor, { v: number; on: Map<string, string> }>();
/** Of each thing that stands on another one: on which. A locked thing goes along too: the lock is against its own move, not for a lamp in the air. Kept as long as the floor is the same. */
function supports(floor: Floor): ReadonlyMap<string, string> {
  const had = known.get(floor);
  if (had?.v === packsVersion()) return had.on;
  const on = new Map<string, string>();
  const pieces = floor.furniture.map((m) => pieceOf(floor, m));
  const put = (id: string, at: Vec2, y: number, self?: Furniture) => {
    const base = y < FLAT ? undefined : standsOn(pieces, at, y, self);
    if (base && !fixedPlace(base.m.type)) on.set(id, base.m.id);
  };
  for (const { m, y } of pieces) if (!m.look_of && !fixedPlace(m.type) && !hangs(m)) put(m.id, [m.x, m.z], y, m);
  // a device whose height is set, not one that hangs
  for (const p of floor.placements) if (p.y != null && !/ceiling|wall/.test(p.mount ?? (p.entity_id.startsWith("light.") ? "ceiling" : ""))) put(p.entity_id, [p.x, p.z], p.y);
  known.set(floor, { v: packsVersion(), on });
  return on;
}

/** Everything that stands on these items, and on that: furniture and devices by id. */
export function ridersOf(floor: Floor, ids: readonly string[]): string[] {
  const on = supports(floor);
  const all = new Set(ids);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [id, base] of on) if (all.has(base) && !all.has(id)) grew = !!all.add(id);
  }
  return [...all].slice(new Set(ids).size);
}

/** Takes items out of a floor with everything that stands on them (a locked thing too: it cannot stay in the air); how many things went. */
export function takeAway(floor: Floor, ids: Iterable<string>): number {
  const all = new Set(ids);
  for (const id of ridersOf(floor, [...all])) all.add(id);
  const n = floor.furniture.length + floor.placements.length;
  floor.furniture = floor.furniture.filter((f) => !all.has(f.id));
  floor.placements = floor.placements.filter((p) => !all.has(p.entity_id));
  return n - floor.furniture.length - floor.placements.length;
}

/**
 * A flat cloth that lies over most of another thing belongs to it (#917): the thing under it, when `id` is such a cloth.
 * One that is small on it (a book, a mat under a vase) is a thing of its own.
 */
export function underCloth(floor: Floor, id: string): string | null {
  const f = floor.furniture.find((m) => m.id === id);
  const on = f && f.h <= FLAT ? supports(floor).get(id) : undefined;
  const base = on === undefined ? undefined : floor.furniture.find((m) => m.id === on);
  return f && base && f.w * f.d > 0.4 * base.w * base.d ? base.id : null;
}

const mm = (v: number) => Math.round(v * 1000) / 1000;
const RAD = Math.PI / 180;

/**
 * After a change from `from` to `to` (a copy of it): what stood on an item that was moved or turned goes the same way,
 * unless the change moved it already or took hold of its size. `own(id)` hands out the thing to write to.
 */
export function carryRiders(from: Floor, to: Floor): void {
  if (from.furniture === to.furniture) return;
  const was = new Map(from.furniture.map((f) => [f.id, f]));
  liftRiders(from, to, was);
  const posed = (a: { x: number; z: number; rotation?: number | null }, b: typeof a) => a.x !== b.x || a.z !== b.z || (a.rotation ?? 0) !== (b.rotation ?? 0);
  const gone = to.furniture.filter((f) => {
    const a = was.get(f.id);
    return a && a !== f && posed(a, f) && a.w === f.w && a.d === f.d && a.h === f.h;
  });
  if (!gone.length) return;
  const on = supports(from);
  if (!on.size) return;
  const still = (id: string) => {
    const a = was.get(id) ?? from.placements.find((p) => p.entity_id === id);
    const b = to.furniture.find((f) => f.id === id) ?? to.placements.find((p) => p.entity_id === id);
    return a && b && !posed(a, b) ? { a, b } : null;
  };
  for (const f of gone) {
    const a = was.get(f.id)!;
    const turn = f.rotation - a.rotation;
    const [c, s] = [Math.cos(turn * RAD), Math.sin(turn * RAD)];
    const riders = ridersOf(from, [f.id]).flatMap((id) => still(id) ?? []);
    for (const { a: r, b } of riders) {
      const [dx, dz] = [r.x - a.x, r.z - a.z];
      b.x = mm(f.x + dx * c - dz * s);
      b.z = mm(f.z + dx * s + dz * c);
      if (turn) b.rotation = ((((r.rotation ?? 0) + turn) % 360) + 360) % 360;
    }
  }
}

/** What stood on an item that is higher or lower now, or another one (a swap), stands on its new top (#917). */
function liftRiders(from: Floor, to: Floor, was: ReadonlyMap<string, Furniture>): void {
  for (const f of to.furniture) {
    const a = was.get(f.id);
    if (!a || a === f || (a.h === f.h && a.type === f.type && (a.mount_y ?? null) === (f.mount_y ?? null))) continue;
    const [top, now] = [mountBase(from, a) + a.h, mountBase(to, f) + f.h];
    const swapped = a.type !== f.type;
    for (const id of ridersOf(from, [f.id])) {
      const thing = to.furniture.find((m) => m.id === id);
      const old = was.get(id);
      const pin = to.placements.find((p) => p.entity_id === id);
      const y = thing ? old?.mount_y : from.placements.find((p) => p.entity_id === id)?.y;
      // (what has no height of its own finds its surface itself; the change may have set it already)
      if (y == null || (thing ? thing.mount_y : pin?.y) !== y) continue;
      const next = y >= top - 0.1 ? y + now - top : swapped ? now : Math.min(y, now);
      if (thing) thing.mount_y = mm(Math.max(0, next));
      else if (pin) pin.y = mm(Math.max(0, next));
      if (swapped && thing && thing.x === old!.x && thing.z === old!.z) Object.assign(thing, onto(f, thing));
    }
  }
}

/** The place of a thing on a smaller top: moved in from its edge. */
function onto(f: Furniture, m: Furniture): { x: number; z: number } {
  const [c, s] = [Math.cos(f.rotation * RAD), Math.sin(f.rotation * RAD)];
  const [dx, dz] = [m.x - f.x, m.z - f.z];
  const r = Math.min(m.w, m.d) / 2;
  const hold = (v: number, half: number) => Math.max(-Math.max(0, half - r), Math.min(Math.max(0, half - r), v));
  const [u, v] = [hold(dx * c + dz * s, f.w / 2), hold(-dx * s + dz * c, f.d / 2)];
  return { x: mm(f.x + u * c - v * s), z: mm(f.z + u * s + v * c) };
}
