// A wall, a door or a window follows the pointer in the drawn house (#908, #909) without modelling the floor anew: the
// corner points of the floor's own meshes are moved. A press picks the points that can move and remembers where they
// were; each step writes them anew from there. They stay moved until the floor was built from the new plan, and go back
// when the plan does (a cancel, an undo).

import type { BufferAttribute, BufferGeometry, Mesh } from "three";
import type { Floor, Vec2 } from "../../model.ts";
import type { WallLine } from "../../geometry/wall-cargo.ts";
import type { House } from "./house.ts";
import type { FloorDrawn, Tris } from "./viewer.ts";

/** What else of a drawn floor bends with a wall (viewer3d.ts FloorView). */
type Drawn = FloorDrawn & {
  floorMesh?: Mesh;
  patternMesh?: Mesh;
  glowMesh?: Mesh;
  sunMesh?: Mesh;
  geo: { roomTris?: { roomId: string; start: number; end: number }[] };
};

type P = [number, number, number];
/** Walls and their edges; a room's floor; layers lying on the floors; a door or window that is meant itself. */
export type Part = { kind: "walls" | "lines" | "layer" | "own" } | { kind: "floor"; room: string | null };

/** How the points move. Both work on plan points (x, height, z). */
export interface Bend {
  /** Whether a triangle (or a line, or a single point) of a part takes part. */
  takes(part: Part, pts: readonly P[]): boolean;
  /** Where a point goes; the point itself when it stays. */
  to(p: P, part: Part): P;
}

// ------------------------------------------------------------------ the two bends, pure

/** Beyond a wall's face (m) things still belong to it: skirting, sills, mouldings. */
const SKIN = 0.06;

/**
 * A straight wall `s()` metres along its normal: its points go with it, the walls beside it get longer or shorter, and what
 * the wall runs over is folded onto its face. `ends`: how far beyond its two ends the walls beside it still belong to it
 * (their outer face; not where another room lies behind them). `floors`: per room that changes, the way its floor may go
 * with the wall (0: both ways). A room not named keeps its floor; one that gets a step keeps it too, a hair lower, so that
 * the floor that grows over it is the one that shows.
 */
export function wallBend(line: WallLine, ends: readonly [number, number], s: () => number, floors: ReadonlyMap<string, -1 | 0 | 1 | "step">): Bend {
  const { a, d, normal } = line;
  const [front, back] = [line.faces[0] + SKIN, line.faces[1] + SKIN];
  const [lo, hi] = [line.t0 - ends[0], line.t1 + ends[1]];
  const along = (p: P) => (p[0] - a[0]) * d[0] + (p[2] - a[1]) * d[1];
  const across = (p: P) => (p[0] - a[0]) * normal[0] + (p[2] - a[1]) * normal[1];
  const inWall = (p: P) => {
    const o = across(p);
    return o <= front && o >= -back;
  };
  return {
    takes(part, pts) {
      if (part.kind === "own") return true;
      if (part.kind === "floor" && part.room !== null) {
        const way = floors.get(part.room);
        if (way === undefined || way === "step") return way === "step";
      }
      const ts = pts.map(along);
      if (!ts.some((t) => t > lo && t < hi)) return false;
      // the pattern and the shadows on the floor of the next room reach to the corner too
      const mid = ts.reduce((q, t) => q + t, 0) / ts.length;
      if (part.kind === "layer" && (mid < lo || mid > hi)) return false;
      // a wall that goes on in line beyond the end is another wall
      return !((part.kind === "walls" || part.kind === "lines") && pts.length > 1 && (Math.min(...ts) < lo || Math.max(...ts) > hi) && pts.every(inWall));
    },
    to(p, part) {
      const by = s();
      if (part.kind === "floor" && part.room !== null) {
        const way = floors.get(part.room);
        if (way === "step") return [p[0], p[1] - 0.006, p[2]];
        if (way && way * by < 0) return p;
      }
      const t = along(p);
      if (part.kind !== "own" && (t <= lo || t >= hi)) return p;
      const o = across(p);
      let go = 0;
      if (part.kind === "own" || (o <= front && o >= -back)) go = by;
      else if (by > 0 && o > front && o < front + by) go = front + by - o;
      else if (by < 0 && o < -back && o > -back + by) go = -back + by - o;
      return go ? [p[0] + normal[0] * go, p[1], p[2] + normal[1] * go] : p;
    },
  };
}

/** A stretch of a wall: from and to metres along it, and its lower and upper edge above the floor. */
export interface Gap {
  l: number;
  r: number;
  low: number;
  top: number;
}

const EPS = 0.004;
const map = (v: number, a0: number, a1: number, b0: number, b1: number) => b0 + ((v - a0) * (b1 - b0)) / (a1 - a0 || 1);

/** The hole of a door or window goes from `was` to `now()`, on the wall from `a` along `u`; the wall round it follows. */
export function gapBend(a: Vec2, u: Vec2, reach: number, was: Gap, now: () => Gap): Bend {
  const along = (p: P) => (p[0] - a[0]) * u[0] + (p[2] - a[1]) * u[1];
  const across = (p: P) => Math.abs(-(p[0] - a[0]) * u[1] + (p[2] - a[1]) * u[0]);
  return {
    takes: (part, pts) => part.kind === "own" || ((part.kind === "walls" || part.kind === "lines") && pts.every((p) => across(p) <= reach)),
    to(p, part) {
      const g = now();
      const t = along(p);
      let [t2, y] = [t, p[1]];
      if (part.kind === "own") {
        t2 = map(t, was.l, was.r, g.l, g.r);
        if (p[1] > was.low) y = map(p[1], was.low, was.top, g.low, g.top);
      } else if (t >= was.l - EPS && t <= was.r + EPS) {
        t2 = map(t, was.l, was.r, g.l, g.r);
        if (Math.abs(y - was.top) < EPS) y = g.top;
        else if (y > was.top && y < g.top) y = g.top;
        else if (y < was.top - EPS && y > g.top) y = g.top;
      } else if (t > was.r && t < g.r) t2 = g.r;
      else if (t < was.l && t > g.l) t2 = g.l;
      return t2 === t && y === p[1] ? p : [p[0] + u[0] * (t2 - t), y, p[2] + u[1] * (t2 - t)];
    },
  };
}

// ------------------------------------------------------------------ the points of the drawn floor

interface Points {
  mesh: Mesh;
  geo: BufferGeometry;
  parts: Part[];
  /** Vertices, the part each belongs to, and where they were. */
  at: number[];
  of: number[];
  was: Float32Array;
  /** Runs of the array that go to the graphics card again. */
  runs: [number, number][];
}

interface Layer {
  bend: Bend;
  points: Points[];
}

/** The gaps between ranges of a list of `n` things. */
function between(ranges: [number, number][], n: number): [number, number][] {
  const out: [number, number][] = [];
  let at = 0;
  for (const [a, b] of ranges.filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0])) {
    if (a > at) out.push([at, a]);
    at = Math.max(at, b);
  }
  if (at < n) out.push([at, n]);
  return out;
}

export class Bent {
  private readonly h: House;
  private fv: FloorDrawn | null = null;
  private layers: Layer[] = [];
  private spec: { bend: Bend; own: ReadonlySet<string> } | null = null;
  /** The plan the bent picture shows once the drag is over. */
  private shows: Floor | null = null;

  constructor(h: House) {
    this.h = h;
  }

  /** The press: `own` are the doors and windows that go with the bend whole. */
  begin(bend: Bend, own: ReadonlySet<string>): void {
    this.spec = { bend, own };
    this.fresh();
    this.pick();
  }

  /** A step: every point where the bend has it now. */
  step(): void {
    if (this.fresh()) this.pick();
    const l = this.layers.at(-1);
    if (!l || !this.spec) return;
    for (const m of l.points) {
      const pos = m.geo.getAttribute("position") as BufferAttribute;
      const arr = pos.array as Float32Array;
      m.at.forEach((v, i) => {
        const p = l.bend.to([m.was[i * 3], m.was[i * 3 + 1], m.was[i * 3 + 2]], m.parts[m.of[i]]);
        arr[v * 3] = p[0];
        arr[v * 3 + 1] = p[1];
        arr[v * 3 + 2] = p[2];
      });
      this.upload(pos, m);
    }
    this.h.viewer.invalidate();
  }

  /** Let go: it stays until the floor is built from `plan`. */
  drop(plan: Floor | null): void {
    this.spec = null;
    this.shows = plan;
  }

  /** The drag was taken back. */
  cancel(): void {
    if (this.spec) this.undo(this.layers.pop());
    this.spec = null;
  }

  /** The draft is another one: a bent picture of a plan that is gone goes back to how it was built. */
  follow(plan: Floor | undefined): void {
    if (this.spec || !this.layers.length) return;
    if (this.fresh()) return;
    const s = this.shows;
    if (plan && s && (plan === s || (same(plan.rooms, s.rooms) && same(plan.openings, s.openings)))) return;
    while (this.layers.length) this.undo(this.layers.pop());
  }

  /** The floor was built anew: nothing of it is bent. */
  private fresh(): boolean {
    const fv = this.h.floorDrawn ?? null;
    if (fv === this.fv) return false;
    this.fv = fv;
    this.layers = [];
    return true;
  }

  private undo(l: Layer | undefined): void {
    for (const m of l?.points ?? []) {
      const pos = m.geo.getAttribute("position") as BufferAttribute | undefined;
      if (!pos || m.mesh.geometry !== m.geo) continue;
      const arr = pos.array as Float32Array;
      m.at.forEach((v, i) => arr.set(m.was.subarray(i * 3, i * 3 + 3), v * 3));
      this.upload(pos, m);
    }
    this.h.viewer.invalidate();
  }

  private upload(pos: BufferAttribute, m: Points): void {
    for (const [a, b] of m.runs) pos.addUpdateRange(a, b - a);
    pos.needsUpdate = true;
  }

  private pick(): void {
    const fv = this.fv as Drawn | null;
    if (!fv || !this.spec) return;
    const { bend, own } = this.spec;
    const points: Points[] = [];
    const add = (mesh: Mesh | undefined, step: number, parts: Part[], ranges: (n: number) => [number, number, number][]) => {
      const pos = mesh?.geometry?.getAttribute("position") as BufferAttribute | undefined;
      if (!mesh || !pos) return;
      const arr = pos.array as Float32Array;
      const m: Points = { mesh, geo: mesh.geometry, parts, at: [], of: [], was: new Float32Array(0), runs: [] };
      for (const [from, to, of] of ranges(pos.count))
        for (let i = from; i + step <= to; i += step) {
          const pts: P[] = [];
          for (let k = i; k < i + step; k++) pts.push([arr[k * 3], arr[k * 3 + 1], arr[k * 3 + 2]]);
          if (bend.takes(parts[of], pts)) for (let k = i; k < i + step; k++) m.at.push(k), m.of.push(of);
        }
      if (!m.at.length) return;
      m.was = new Float32Array(m.at.length * 3);
      m.at.forEach((v, i) => {
        m.was.set(arr.subarray(v * 3, v * 3 + 3), i * 3);
        const last = m.runs.at(-1);
        // a short stretch between two runs is cheaper sent along
        if (last && v * 3 - last[1] < 1500 && v * 3 >= last[0]) last[1] = Math.max(last[1], v * 3 + 3);
        else m.runs.push([v * 3, v * 3 + 3]);
      });
      points.push(m);
    };
    const items = fv.geo.furnitureTris;
    const whole = (n: number): [number, number, number][] => [[0, n, 0]];
    const but = (ranges: [number, number][]) => (n: number) => between(ranges, n).map(([a, b]): [number, number, number] => [a, b, 0]);
    add(fv.wallMesh, 3, [{ kind: "walls" }], but(items.map((f) => [f.start * 3, f.end * 3])));
    add(fv.group.children.find((o) => (o as Mesh).geometry === fv.geo.lines) as Mesh | undefined, 2, [{ kind: "lines" }], but(items.flatMap((f) => (f.line ? [f.line] : []))));
    const rooms = fv.geo.roomTris ?? [];
    add(fv.floorMesh, 3, [{ kind: "floor", room: null }, ...rooms.map((r): Part => ({ kind: "floor", room: r.roomId }))], (n) => [
      ...rooms.map((r, i): [number, number, number] => [r.start * 3, r.end * 3, i + 1]),
      ...between(rooms.map((r) => [r.start * 3, r.end * 3]), n).map(([a, b]): [number, number, number] => [a, b, 0]),
    ]);
    add(fv.shadowMesh, 3, [{ kind: "layer" }], but(items.flatMap((f) => (f.shadow ? [f.shadow] : []))));
    for (const m of [fv.patternMesh, fv.sunMesh]) add(m, 3, [{ kind: "layer" }], whole);
    // its triangles are an index that changes with the light: the points alone
    add(fv.glowMesh, 1, [{ kind: "layer" }], whole);
    const mine = (list: Tris[]) => (): [number, number, number][] => list.filter((r) => own.has(r.id)).map((r) => [r.start * 3, r.end * 3, 0]);
    add(fv.framesMesh, 3, [{ kind: "own" }], mine(fv.frameTris));
    add(fv.glassMesh, 3, [{ kind: "own" }], mine(fv.glassTris));
    add(fv.blindsMesh, 3, [{ kind: "own" }], mine(fv.blindTris));
    this.layers.push({ bend, points });
  }
}

const all = new WeakMap<House, Bent>();
/** One for the whole house: a pulled wall and a door slid right after it bend the same points. */
export function bentOf(h: House): Bent {
  let b = all.get(h);
  if (!b) all.set(h, (b = new Bent(h)));
  return b;
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
