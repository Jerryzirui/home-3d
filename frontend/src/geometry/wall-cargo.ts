// What a pulled wall takes along (#908): the things that hang on it or stand against it, on both sides, with what stands
// on them; a thing further off is pushed once the wall reaches it. A locked thing stays, and so do stairs (they belong to
// the floor above too) and a piece in a row along another wall that only ends here.

import { pointInPolygon, type Floor, type Vec2 } from "../model.ts";
import { FLAT, fixedPlace, pieceOf, standsOn } from "./stands-on.ts";

/** The straight wall that is pulled: from a + d * t0 to a + d * t1; it moves along `normal`. */
export interface WallLine {
  a: Vec2;
  d: Vec2;
  normal: Vec2;
  t0: number;
  t1: number;
  /** From the line to the wall's face, on the side the normal points to and on the other. */
  faces: [number, number];
}

/** This near to a wall's face (m) a piece stands against it, a device sits on it. */
const AGAINST = 0.15;
const DEVICE_AT = 0.2;
/** Pieces this near to each other stand in a row. */
const ROW = 0.05;

/** How far a thing goes when the wall moves by s. */
type Way = (s: number) => number;

export interface WallCargo {
  furniture: string[];
  devices: string[];
  /** The new places of the things that move when the wall goes `s` metres along its normal, by id. */
  at(s: number): Map<string, { x: number; z: number }>;
}

const mm = (v: number) => Math.round(v * 1000) / 1000;

/** `rooms`: the ids of the rooms the wall belongs to; a thing in another room is none of its business. */
export function wallCargo(floor: Floor, line: WallLine, rooms: ReadonlySet<string>): WallCargo {
  const { a, d, normal } = line;
  const across = (p: Vec2) => (p[0] - a[0]) * normal[0] + (p[1] - a[1]) * normal[1];
  const along = (p: Vec2) => (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1];
  const ways = new Map<string, Way>();
  /** The side of the wall a point is on (1: where the normal points), 0 when the wall is not its own. */
  const sideOf = (p: Vec2): 1 | -1 | 0 => {
    const o = across(p);
    const side = o >= 0 ? 1 : -1;
    // on the line itself or inside the wall: it hangs in it
    if (Math.abs(o) <= line.faces[side > 0 ? 0 : 1] + 0.01) return side;
    const room = floor.rooms.find((r) => r.points.length >= 3 && pointInPolygon(p, r.points));
    return !room || rooms.has(room.id) ? side : 0;
  };
  const push = (side: number, gap: number): Way => (s) => (s * side > 0 ? side * Math.max(0, Math.abs(s) - Math.max(0, gap)) : 0);
  const withWall: Way = (s) => s;

  const boxes = floor.furniture.map((m) => {
    const piece = pieceOf(floor, m);
    const { foot } = piece;
    const side = sideOf([m.x, m.z]);
    const o = foot.map((p) => across(p) * (side || 1));
    const t = foot.map(along);
    return { ...piece, side, near: Math.min(...o) - line.faces[side >= 0 ? 0 : 1], far: Math.max(...o) - line.faces[side >= 0 ? 0 : 1], t0: Math.min(...t), t1: Math.max(...t) };
  });
  type Piece = (typeof boxes)[number];
  /** Its back looks at the wall. */
  const backed = ({ m, side }: Piece) => {
    const r = (m.rotation * Math.PI) / 180;
    // the front of a piece that is not turned looks along +z
    return (-Math.sin(r) * normal[0] + Math.cos(r) * normal[1]) * side > 0.64;
  };
  const inRow = (p: Piece) =>
    !backed(p) &&
    boxes.some((q) => q !== p && q.side === p.side && Math.abs(q.near - p.far) < ROW && Math.min(q.t1, p.t1) - Math.max(q.t0, p.t0) > 0.1 && Math.min(q.top, p.top) - Math.max(q.y, p.y) > 0.1 && q.m.h > FLAT);
  const free = ({ m }: Piece) => !m.locked && !m.look_of && !fixedPlace(m.type);
  for (const p of boxes) {
    if (!p.side || !free(p) || p.near < -0.4 || Math.min(p.t1, line.t1) - Math.max(p.t0, line.t0) < 0.02) continue;
    ways.set(p.m.id, p.near <= AGAINST && p.m.h > FLAT && !inRow(p) ? withWall : push(p.side, p.near));
  }
  // what stands on a piece goes where that piece goes: a lamp on a sideboard, a bowl on the table the wall pushes
  for (const p of [...boxes].sort((q, r) => q.y - r.y)) {
    if (p.y < FLAT || !free(p) || ways.get(p.m.id) === withWall) continue;
    const base = standsOn(boxes.filter((q) => ways.has(q.m.id)), [p.m.x, p.m.z], p.y, p.m);
    if (base) ways.set(p.m.id, ways.get(base.m.id)!);
  }
  for (const pl of floor.placements) {
    const at: Vec2 = [pl.x, pl.z];
    const side = sideOf(at);
    if (pl.locked || !side || along(at) < line.t0 - 0.05 || along(at) > line.t1 + 0.05) continue;
    const gap = across(at) * side - line.faces[side > 0 ? 0 : 1];
    const lampAbove = pl.entity_id.startsWith("light.") && (pl.mount ?? "ceiling") === "ceiling";
    const base = lampAbove || gap <= DEVICE_AT ? undefined : boxes.find((q) => ways.has(q.m.id) && q.m.h > FLAT && pointInPolygon(at, q.foot));
    ways.set(pl.entity_id, gap <= DEVICE_AT ? withWall : base ? ways.get(base.m.id)! : push(side, gap - 0.05));
  }
  return {
    furniture: floor.furniture.filter((m) => ways.has(m.id)).map((m) => m.id),
    devices: floor.placements.filter((p) => ways.has(p.entity_id)).map((p) => p.entity_id),
    at(s) {
      const out = new Map<string, { x: number; z: number }>();
      const put = (id: string, x: number, z: number) => {
        const by = ways.get(id)?.(s) ?? 0;
        if (Math.abs(by) > 5e-4) out.set(id, { x: mm(x + normal[0] * by), z: mm(z + normal[1] * by) });
      };
      for (const m of floor.furniture) put(m.id, m.x, m.z);
      for (const p of floor.placements) put(p.entity_id, p.x, p.z);
      return out;
    },
  };
}
