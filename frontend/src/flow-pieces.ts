// The power's cables as the picture shows them (#871): only what carries something; whole across floors that are pulled
// apart; and on an open floor or in an open room only its own, fading where they leave it, with a point there that can
// say where they lead. Pure code.

import type { FlowSegment } from "./energy-routes.ts";
import { pointInPolygon, type Building, type Vec2 } from "./model.ts";
import { carries } from "./viewer/flow-style.ts";
import type { CablePiece } from "./viewer/flow-cables.ts";

type V3 = [number, number, number];
export type Dressed = Omit<CablePiece, "speed" | "offset" | "a" | "b"> & { a: V3; b: V3; cable: string };

/** Where a cable leaves the open room. */
export interface Exit {
  cable: string;
  floorId: string;
  at: V3;
  lane: Vec2;
  /** Power comes in here, or goes out. */
  into: boolean;
  watts: number;
  to: readonly string[];
}

/** How far a cable goes on outside an open room before it is gone (m). */
const FADE = 1.1;
/** The ends of one cable on two floors meet up to this height apart (m): a ceiling and the floor on it. */
const CEILING = 0.8;

const upright = (s: { a: V3; b: V3 }) => Math.hypot(s.b[0] - s.a[0], s.b[2] - s.a[2]) < 0.03;

export function dressCables(b: Building, segments: readonly FlowSegment[], open: { floorId: string | null; roomId: string | null }): { pieces: Dressed[]; exits: Exit[] } {
  const level = new Map(b.floors.map((f) => [f.id, f.elevation]));
  const all = segments
    .filter(carries)
    .map((s): Dressed & { to: readonly string[] } => ({ floorId: s.floorId, a: s.a, b: s.b, dist: s.dist, power: s.power, mix: s.mix, oa: s.oa, ob: s.ob, cable: s.cable, to: s.to ?? [], ...(s.kind === "feed" ? { feed: true } : {}) }));

  // ---- what goes on on another floor
  const ends = all.flatMap((s) => (["a", "b"] as const).map((e) => ({ s, e, y: s[e][1] + level.get(s.floorId)! })));
  const leaves = new Set<object>();
  const risers: typeof all = [];
  for (const p of ends)
    for (const q of ends) {
      if (p.s.cable !== q.s.cable || p.s.floorId === q.s.floorId || level.get(p.s.floorId)! < level.get(q.s.floorId)!) continue;
      if (Math.hypot(p.s[p.e][0] - q.s[q.e][0], p.s[p.e][2] - q.s[q.e][2]) > 0.03 || Math.abs(p.y - q.y) > CEILING) continue;
      const on = { floorId: q.s.floorId, y: q.s[q.e][1] };
      if (upright(p.s)) p.s[p.e === "a" ? "ja" : "jb"] = on;
      else {
        // a run along the floor stays level: what goes down to the floor below is a piece of its own
        const [x, y, z] = p.s[p.e];
        const foot: V3 = [x, Math.min(y - 0.02, q.y - level.get(p.s.floorId)!), z];
        const lane = p.s[p.e === "a" ? "oa" : "ob"];
        risers.push({ ...p.s, oa: lane, ob: lane, ...(p.e === "a" ? { a: foot, b: p.s.a, ja: on } : { a: p.s.b, b: foot, jb: on, dist: p.s.dist + Math.hypot(p.s.b[0] - p.s.a[0], p.s.b[1] - p.s.a[1], p.s.b[2] - p.s.a[2]) }) });
      }
      leaves.add(p), leaves.add(q);
    }
  if (!open.floorId) return { pieces: [...all, ...risers], exits: [] };

  // ---- an open floor has only its own; what goes up or down from it fades
  const here = all.filter((s) => s.floorId === open.floorId);
  for (const p of ends)
    if (leaves.has(p) && upright(p.s)) {
      delete p.s.ja, delete p.s.jb;
      p.s[p.e === "a" ? "sa" : "sb"] = 0;
    }
  const room = open.roomId ? b.floors.find((f) => f.id === open.floorId)?.rooms.find((r) => r.id === open.roomId) : null;
  if (!room || room.points.length < 3) return { pieces: here, exits: [] };

  // ---- an open room: cut at its walls, and on from there for a little
  const poly = room.points;
  const cut = here.flatMap((s) => {
    const marks = [0, 1];
    const [dx, dz] = [s.b[0] - s.a[0], s.b[2] - s.a[2]];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length]!;
      const [ex, ez] = [q[0] - p[0], q[1] - p[1]];
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) return;
      const t = ((p[0] - s.a[0]) * ez - (p[1] - s.a[2]) * ex) / den;
      const u = ((p[0] - s.a[0]) * dz - (p[1] - s.a[2]) * dx) / den;
      if (t > 1e-4 && t < 1 - 1e-4 && u >= 0 && u <= 1) marks.push(t);
    });
    marks.sort((x, y) => x - y);
    return marks.slice(1).map((t1, i) => part(s, marks[i]!, t1));
  });
  const joint = (s: Dressed, e: "a" | "b") => `${s.cable}|${Math.round(s[e][0] * 40)},${Math.round(s[e][2] * 40)}`;
  const inside = cut.map((s) => pointInPolygon([(s.a[0] + s.b[0]) / 2, (s.a[2] + s.b[2]) / 2], poly));
  const away = new Map<string, number>();
  cut.forEach((s, i) => inside[i] && (away.set(joint(s, "a"), 0), away.set(joint(s, "b"), 0)));
  const exits: Exit[] = [];
  const told = new Set<string>();
  cut.forEach((s, i) => {
    if (inside[i] || upright(s)) return;
    for (const e of ["a", "b"] as const) {
      const at = joint(s, e);
      if (away.get(at) !== 0 || told.has(at)) continue;
      told.add(at);
      exits.push({ cable: s.cable, floorId: s.floorId, at: s[e], lane: [...(s[e === "a" ? "oa" : "ob"] ?? [0, 0])] as Vec2, into: e === "b", watts: s.power, to: s.to });
    }
  });
  const len = (s: Dressed) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]);
  for (let again = true; again; ) {
    again = false;
    cut.forEach((s, i) => {
      if (inside[i]) return;
      const [p, q] = [joint(s, "a"), joint(s, "b")];
      for (const [x, y] of [[p, q], [q, p]] as const) {
        const d = (away.get(x) ?? Infinity) + len(s);
        if (d < Math.min(FADE, away.get(y) ?? Infinity) - 1e-6) away.set(y, d), (again = true);
      }
    });
  }
  const seen = (d: number) => Math.max(0, 1 - d / FADE);
  const pieces = cut.flatMap((s, i): Dressed[] => {
    if (inside[i]) return [s];
    const [da, db] = [away.get(joint(s, "a")) ?? Infinity, away.get(joint(s, "b")) ?? Infinity];
    const l = len(s);
    // only as far as something is left of it
    const reach = (FADE - Math.min(da, db)) / l;
    if (reach <= 0.01) return [];
    const p = reach >= 1 ? s : da <= db ? part(s, 0, reach) : part(s, 1 - reach, 1);
    const [sa, sb] = [seen(reach < 1 && da > db ? FADE : Math.min(da, db + l)), seen(reach < 1 && da <= db ? FADE : Math.min(db, da + l))];
    return [{ ...p, sa: Math.min(p.sa ?? 1, sa), sb: Math.min(p.sb ?? 1, sb) }];
  });
  return { pieces, exits };
}

/** A stretch of a piece (0..1 along it). */
function part<T extends Dressed>(s: T, t0: number, t1: number): T {
  if (t0 <= 0 && t1 >= 1) return s;
  const at = (t: number): V3 => [0, 1, 2].map((i) => s.a[i]! + (s.b[i]! - s.a[i]!) * t) as V3;
  const lane = (t: number): Vec2 => [0, 1].map((i) => (s.oa?.[i] ?? 0) + ((s.ob?.[i] ?? 0) - (s.oa?.[i] ?? 0)) * t) as Vec2;
  return { ...s, a: at(t0), b: at(t1), oa: lane(t0), ob: lane(t1), dist: s.dist + t0 * Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]) };
}
