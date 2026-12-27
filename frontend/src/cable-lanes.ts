// Cables that share a way run side by side (#871). The routes follow the walls, so the feed between two boards, a board's
// own tree and the sun's cable often want the same line; drawn on top of each other they read as one cable, or as two
// that push against each other. Here every straight run gets a lane, and every corner the offset that keeps both its runs
// in theirs. The offsets are in px, not in metres: how far that is in the house depends on how near the picture is
// (flow-style.ts). Pure code.

import type { Vec2 } from "./model.ts";

type V3 = readonly [number, number, number];

export interface LanePiece {
  floorId: string;
  a: V3;
  b: V3;
  dist: number;
  /** Pieces of one cable, or of one board's tree. */
  cable: string;
  /** The room it needs on either side of its middle (px). */
  half: number;
}

/** What a piece is moved by at its two ends (px, along the plan's x and z). */
export interface Laned {
  oa: Vec2;
  ob: Vec2;
}

/** Runs closer than this share a way (m): also the two sides of one wall. */
const NEAR = 0.42;
/** Along each other for less than this is only a crossing (m). */
const LEAST = 0.2;
/** One over the other, by more than this, are apart already (m). */
const OVER = 0.6;
/** The last of a cable's way to its device: there it leaves its lane (m). */
const TAPER = 0.35;
/** Two runs are parallel up to this sine. */
const PARALLEL = 0.06;
/** Runs this close to one another are on the same line (m). */
const SAME = 0.05;
/** How many corners two cables are followed to see which of them turns off to which side. */
const FOLLOW = 8;

interface Run {
  id: number;
  floorId: string;
  cable: string;
  /** Along it, and to its left. */
  u: Vec2;
  n: Vec2;
  /** Its place along `n`, and where it starts and ends along `u`. */
  p: number;
  from: number;
  to: number;
  y: number;
  ends: [number, number];
  /** Its widest place, and how far beside its way it runs (px). */
  half: number;
  lane: number;
}

interface Joint {
  at: Vec2;
  /** Pieces that meet there (upright ones do not count: they stay on the spot). */
  pieces: number[];
}

const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
const cross = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0];

/** The pieces with their lanes; a long last piece comes back as two. `inside`: whether a point of the plan is in a room. */
export function laneCables<T extends LanePiece>(pieces: readonly T[], inside: (floorId: string, at: Vec2) => boolean): (T & Laned)[] {
  const joints: Joint[] = [];
  const known = new Map<string, number>();
  const joint = (p: T, end: V3): number => {
    const key = `${p.floorId}|${p.cable}|${Math.round(end[0] * 40)},${Math.round(end[2] * 40)}`;
    let i = known.get(key);
    if (i === undefined) known.set(key, (i = joints.push({ at: [end[0], end[2]], pieces: [] }) - 1));
    return i;
  };
  const way = pieces.map((p) => {
    const d: Vec2 = [p.b[0] - p.a[0], p.b[2] - p.a[2]];
    const l = Math.hypot(d[0], d[1]);
    return { l, u: (l > 0.02 ? [d[0] / l, d[1] / l] : [0, 0]) as Vec2, ja: joint(p, p.a), jb: joint(p, p.b) };
  });
  way.forEach((w, i) => {
    if (w.l <= 0.02) return;
    joints[w.ja]!.pieces.push(i);
    joints[w.jb]!.pieces.push(i);
  });

  // ---- pieces that go straight on are one run
  const up = pieces.map((_, i) => i);
  const root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i]!)));
  for (const j of joints)
    for (const [k, a] of j.pieces.entries()) for (const b of j.pieces.slice(k + 1)) if (Math.abs(cross(way[a]!.u, way[b]!.u)) < PARALLEL) up[root(a)] = root(b);
  const runs = new Map<number, Run>();
  pieces.forEach((piece, i) => {
    const w = way[i]!;
    if (w.l <= 0.02) return;
    const r = root(i);
    let run = runs.get(r);
    if (!run) {
      const lead = way[r]!.l > 0.02 ? way[r]!.u : w.u;
      const u: Vec2 = lead[0] < -1e-6 || (Math.abs(lead[0]) <= 1e-6 && lead[1] < 0) ? [-lead[0], -lead[1]] : lead;
      const n: Vec2 = [-u[1], u[0]];
      runs.set(r, (run = { id: r, floorId: piece.floorId, cable: piece.cable, u, n, p: dot(n, joints[w.ja]!.at), from: Infinity, to: -Infinity, y: (piece.a[1] + piece.b[1]) / 2, ends: [w.ja, w.ja], half: 0, lane: 0 }));
    }
    run.half = Math.max(run.half, piece.half);
    for (const j of [w.ja, w.jb]) {
      const s = dot(run.u, joints[j]!.at);
      if (s < run.from) (run.from = s), (run.ends[0] = j);
      if (s > run.to) (run.to = s), (run.ends[1] = j);
    }
  });
  const list = [...runs.values()];

  // ---- which of them share a way
  const share = new Map<Run, Run[]>();
  for (const [i, a] of list.entries())
    for (const b of list.slice(i + 1)) {
      if (a.floorId !== b.floorId || a.cable === b.cable || Math.abs(cross(a.u, b.u)) >= PARALLEL || Math.abs(a.p - dot(a.n, joints[b.ends[0]]!.at)) >= NEAR) continue;
      if (Math.min(a.to, b.to) - Math.max(a.from, b.from) < LEAST || Math.abs(a.y - b.y) > OVER) continue;
      share.set(a, [...(share.get(a) ?? []), b]);
      share.set(b, [...(share.get(b) ?? []), a]);
    }

  /** The run a cable goes on with after `run` in this direction: the longest that leaves it there. */
  const next = (run: Run, end: 0 | 1): { run: Run; end: 0 | 1; u: Vec2 } | null => {
    let best: Run | null = null;
    for (const i of joints[run.ends[end]]!.pieces) {
      const r = runs.get(root(i))!;
      if (r !== run && (!best || r.to - r.from > best.to - best.from)) best = r;
    }
    if (!best) return null;
    const s = dot(best.u, joints[run.ends[end]]!.at);
    const on: 0 | 1 = s - best.from < best.to - s ? 1 : 0;
    return { run: best, end: on, u: on ? best.u : [-best.u[0], -best.u[1]] };
  };
  /** Which of two runs keeps left on the way in this direction: over 0 the first, under 0 the second, 0 no matter. */
  const keepsLeft = (a: Run, b: Run, end: 0 | 1, left = FOLLOW): number => {
    const t: Vec2 = end ? a.u : [-a.u[0], -a.u[1]];
    const [ea, eb] = [dot(t, joints[a.ends[end]]!.at), dot(t, joints[b.ends[dot(b.u, t) > 0 ? 1 : 0]]!.at)];
    const [na, nb] = [next(a, end), next(b, dot(b.u, t) > 0 ? 1 : 0)];
    const turn = (n: typeof na, goesOn: boolean) => (goesOn || !n ? 0 : Math.atan2(cross(t, n.u), dot(t, n.u)));
    const [ta, tb] = [turn(na, ea > eb + NEAR), turn(nb, eb > ea + NEAR)];
    if (Math.abs(ta - tb) > 0.1) return ta - tb;
    return left && na && nb && Math.abs(ea - eb) <= NEAR ? keepsLeft(na.run, nb.run, na.end, left - 1) : 0;
  };

  // ---- the lanes of each group: next to each other, away from the outer wall
  const done = new Set<Run>();
  for (const start of list) {
    if (done.has(start) || !share.has(start)) continue;
    const group: Run[] = [];
    const open = [start];
    done.add(start);
    while (open.length) {
      const r = open.pop()!;
      group.push(r);
      for (const o of share.get(r)!) if (!done.has(o)) done.add(o), open.push(o);
    }
    const at = (r: Run) => dot(start.n, joints[r.ends[0]]!.at);
    const score = new Map(group.map((r) => [r, share.get(r)!.reduce((n, o) => n + Math.sign(keepsLeft(r, o, 1)) - Math.sign(keepsLeft(r, o, 0)), 0) * (dot(r.u, start.u) > 0 ? 1 : -1)]));
    group.sort((a, b) => (Math.abs(at(a) - at(b)) > SAME ? at(a) - at(b) : score.get(a)! - score.get(b)! || (a.cable < b.cable ? -1 : a.cable > b.cable ? 1 : a.id - b.id)));
    let most = 0;
    for (const [i, r] of group.entries()) {
      r.lane = Math.max(0, ...group.slice(0, i).filter((o) => share.get(r)!.includes(o)).map((o) => o.lane + o.half + r.half));
      most = Math.max(most, r.lane);
    }
    const longest = group.reduce((x, r) => (r.to - r.from > x.to - x.from ? r : x));
    const mid = (longest.from + longest.to) / 2;
    const side = (d: number) => inside(start.floorId, [longest.u[0] * mid + longest.n[0] * (longest.p + d), longest.u[1] * mid + longest.n[1] * (longest.p + d)]);
    const [low, high] = [side(-0.4), side(0.4)];
    const by = low === high ? -most / 2 : high ? 0 : -most;
    // `n` of a run may look the other way than the group's
    for (const r of group) r.lane = (r.lane + by) * (dot(r.n, start.n) > 0 ? 1 : -1);
  }

  // ---- the corners: each on the lanes of the runs that meet there; a cable's end stays where its device is
  const off = joints.map((j): Vec2 => {
    const meet = [...new Set(j.pieces.map((i) => runs.get(root(i))!))];
    if (j.pieces.length < 2 || !meet.some((r) => r.lane)) return [0, 0];
    let [a, b, c, x, y] = [0, 0, 0, 0, 0];
    for (const r of meet) {
      a += r.n[0] * r.n[0];
      b += r.n[0] * r.n[1];
      c += r.n[1] * r.n[1];
      x += r.n[0] * r.lane;
      y += r.n[1] * r.lane;
    }
    const det = a * c - b * b;
    if (Math.abs(det) < 0.02) return [x / meet.length, y / meet.length];
    const v: Vec2 = [(c * x - b * y) / det, (a * y - b * x) / det];
    const far = Math.hypot(v[0], v[1]);
    const cap = 2 * Math.max(...meet.map((r) => Math.abs(r.lane)));
    return far > cap ? [(v[0] / far) * cap, (v[1] / far) * cap] : v;
  });
  return pieces.flatMap((p, i) => {
    const w = way[i]!;
    const [oa, ob] = [off[w.ja]!, off[w.jb]!];
    const run = runs.get(root(i));
    if (w.l <= 2 * TAPER || !run?.lane) return [{ ...p, oa, ob }];
    // to its device it leaves its lane on the last bit only
    const lane: Vec2 = [run.n[0] * run.lane, run.n[1] * run.lane];
    const cuts = [...(joints[w.ja]!.pieces.length < 2 ? [TAPER] : []), ...(joints[w.jb]!.pieces.length < 2 ? [w.l - TAPER] : [])];
    const len = Math.hypot(w.l, p.b[1] - p.a[1]);
    const spot = (s: number): [number, number, number] => [p.a[0] + w.u[0] * s, p.a[1] + ((p.b[1] - p.a[1]) * s) / w.l, p.a[2] + w.u[1] * s];
    const marks = [0, ...cuts, w.l];
    return marks.slice(1).map((s, k) => ({
      ...p,
      a: k ? spot(marks[k]!) : p.a,
      b: k < marks.length - 2 ? spot(s) : p.b,
      dist: p.dist + (marks[k]! / w.l) * len,
      oa: k ? lane : oa,
      ob: k < marks.length - 2 ? lane : ob,
    }));
  });
}
