// Pull a wall of the 3D house with an arrow (#908). The chosen room has one on each straight wall. The geometry is the
// plan's (geometry/move-wall.ts, as pointer.ts case "edge"): both rooms change, doors and windows stay in their wall, what
// hangs on it or stands against it goes along. The drawn house bends on the way (bend.ts) and is built when it lands.

import { roomEdgeFrame } from "../../geometry/wall-frame.ts";
import type { WallPull, WallStep } from "../../geometry/move-wall.ts";
import { pointInPolygon, type Room, type Vec2 } from "../../model.ts";
import { heldView, loadHeldView } from "../editor/lazy.ts";
import { bentOf, wallBend } from "./bend.ts";
import { alongLine, HANDLE_CSS, Handles, type Handle } from "./handles.ts";
import type { House } from "./house.ts";
import type { P3 } from "./marks.ts";
import type { Drag, HouseTool, LiveStep, Point } from "./types.ts";

/** A straight wall of a room: its longest edge, and its two ends (edges in line with each other are one wall). */
export interface Run {
  edge: number;
  a: Vec2;
  b: Vec2;
}

const dist = (a: Vec2, b: Vec2) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** The straight walls of a room, the longest first; stubs shorter than `least` have none. Pure. */
export function wallRuns(room: Pick<Room, "points">, least = 0.3): Run[] {
  const pts = room.points;
  const n = pts.length;
  if (n < 3) return [];
  const dir = (i: number): Vec2 | null => {
    const [a, b] = [pts[i % n], pts[(i + 1) % n]];
    const l = dist(a, b);
    return l < 0.005 ? null : [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  const inLine = (i: number, j: number) => {
    const [u, v] = [dir(i), dir(j)];
    return !u || !v || (Math.abs(u[0] * v[1] - u[1] * v[0]) < 0.002 && u[0] * v[0] + u[1] * v[1] > 0);
  };
  // begin at a real corner
  let first = 0;
  while (first < n && inLine((first + n - 1) % n, first)) first++;
  const out: Run[] = [];
  for (let k = 0; k < n; ) {
    const from = first + k;
    let to = from;
    let edge = from % n;
    while (to + 1 < first + n && inLine(to, to + 1)) {
      to++;
      if (dist(pts[to % n], pts[(to + 1) % n]) > dist(pts[edge], pts[(edge + 1) % n])) edge = to % n;
    }
    const run = { edge, a: pts[from % n], b: pts[(to + 1) % n] };
    if (dist(run.a, run.b) >= least) out.push(run);
    k += to - from + 1;
  }
  return out.sort((p, q) => dist(q.a, q.b) - dist(p.a, p.b));
}

/** How far it is from a point of an outline straight across the room in direction `d`: to the next wall. Pure. */
export function acrossRoom(pts: readonly Vec2[], from: Vec2, d: Vec2): number | null {
  let best: number | null = null;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const e: Vec2 = [b[0] - a[0], b[1] - a[1]];
    const c = d[0] * e[1] - d[1] * e[0];
    if (Math.abs(c) < 1e-9) return;
    const w: Vec2 = [a[0] - from[0], a[1] - from[1]];
    const s = (w[0] * e[1] - w[1] * e[0]) / c;
    const t = (w[0] * d[1] - w[1] * d[0]) / c;
    if (s > 0.02 && t >= -1e-6 && t <= 1 + 1e-6 && (best === null || s < best)) best = s;
  });
  return best;
}

interface State {
  handles: Handles;
  /** The wall that is held: its run, the pull, and how far it is now. */
  held: { key: string; roomId: string; run: Run; pull: WallPull; next: WallStep | null; side: 1 | -1 } | null;
}
const states = new WeakMap<House, State>();
const stateOf = (h: House): State => {
  let s = states.get(h);
  if (!s) states.set(h, (s = { handles: new Handles(h, "wall-"), held: null }));
  return s;
};

/** The room chosen alone, as select.ts marks it. */
function chosen(h: House): Room | undefined {
  const { ed } = h;
  if (!ed.isEditor || ed._tool !== "select" || ed._placing || ed._furnitureId || ed._deviceId || ed._openingId || ed._outdoorId || ed._wallId) return undefined;
  return h.plan?.rooms.find((r) => r.id === ed._roomId);
}

const flat = (p: Vec2): P3 => [p[0], 0, p[1]];

/** A handle in the middle of each wall; `by`: the held one goes along. */
function handlesOf(room: Room): Handle[] {
  return wallRuns(room).map((w) => {
    const l = dist(w.a, w.b);
    return { key: String(w.edge), at: flat([(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]), way: [-(w.b[1] - w.a[1]) / l, 0, (w.b[0] - w.a[0]) / l], span: [flat(w.a), flat(w.b)] };
  });
}

function sync(h: House): void {
  const s = stateOf(h);
  bentOf(h).follow(h.plan);
  if (s.held) return;
  const room = chosen(h);
  if (room) void loadHeldView().catch(() => undefined);
  s.handles.set(room ? handlesOf(room) : [], { fixed: !!room && h.ed.isFixedItem("room", room.id) });
}

function press(h: House, p: Point): Drag | "view" | null {
  const { ed } = h;
  const s = stateOf(h);
  const key = s.handles.at(p);
  const room = key !== null ? chosen(h) : undefined;
  if (!room) return null;
  if (ed.isFixedItem("room", room.id)) {
    ed._fixedHint = true;
    return "view";
  }
  const run = wallRuns(room).find((w) => String(w.edge) === key);
  const kit = heldView();
  const fv = h.floorDrawn;
  if (!run || !kit || !fv) return "view";
  const base = h.live.begin();
  const floor = base.floors.find((f) => f.id === ed._floorId);
  const pull = floor && kit.pullWall(floor, room.id, run.edge, base.settings);
  const mid: Vec2 = [(run.a[0] + run.b[0]) / 2, (run.a[1] + run.b[1]) / 2];
  const n = pull?.normal ?? [0, 0];
  const at = (q: Point) => alongLine(h.viewer.rayAt(q.x, q.y).ray, [mid[0], fv.group.position.y, mid[1]], [n[0], 0, n[1]]);
  const from = at(p);
  const still = pull?.step(0);
  if (!floor || !pull || !still || from === null) {
    h.live.cancel();
    return "view";
  }
  const inward = roomEdgeFrame(room, run.edge).n;
  const side = inward[0] * n[0] + inward[1] * n[1] > 0 ? 1 : -1;
  // a room that gets a step keeps its floor on the way, and the others grow over it
  const stepped = pull.rooms.filter((id) => still.rooms.find((r) => r.id === id)?.points.length !== floor.rooms.find((r) => r.id === id)?.points.length);
  const floors = new Map(pull.rooms.map((id): [string, -1 | 0 | 1 | "step"] => [id, stepped.includes(id) ? "step" : !stepped.length ? 0 : id === room.id ? (-side as 1 | -1) : side]));
  const held: NonNullable<State["held"]> = { key: key!, roomId: room.id, run, pull, next: null, side };
  s.held = held;
  // the walls beside it: their far side goes along outside the house and where one room goes round the corner (an L);
  // another room behind them keeps its side
  const thick = Math.max(base.settings.wall_exterior, base.settings.wall_interior, ...floor.rooms.flatMap((r) => (r.wall_thickness ?? []).map((t) => t ?? 0))) + 0.04;
  const { a, d, t0, t1 } = pull.line;
  const endOf = (t: number, out: number) => {
    const at = (k: number): Vec2 => [a[0] + d[0] * (t + out * 0.3) + n[0] * k, a[1] + d[1] * (t + out * 0.3) + n[1] * k];
    const [p, q] = [at(0.15), at(-0.15)].map((v) => floor.rooms.find((r) => pointInPolygon(v, r.points))?.id);
    return (p || q) && !(p === q && pull.rooms.includes(p!)) ? 0.01 : thick;
  };
  const bent = bentOf(h);
  bent.begin(wallBend(pull.line, [endOf(t0, -1), endOf(t1, 1)], () => held.next?.s ?? 0, floors), pull.openings);
  const near = 8 * h.metresPerPixel(mid);
  /** What stops it, in words. */
  let stopped: "note_wall_small" | "note_wall_stop" | null = null;
  const end = () => {
    s.held = null;
    h.marks.clear("wall-");
    h.labels.clear("wallsize-");
    s.handles.say(null);
  };
  return {
    move(q) {
      const to = at(q);
      if (to === null) return;
      const raw = to - from;
      const next = pull.step(q.free ? Math.round(raw * 100) / 100 : pull.snap(raw, base.settings.grid, near));
      if (!next) return;
      stopped = Math.abs(raw - next.s) > 0.1 ? (next.small ? "note_wall_small" : "note_wall_stop") : null;
      s.handles.say(stopped ? ed.t(stopped) : next.moved.size || pull.openings.size ? ed.t("edit_wall_takes") : null);
      if (held.next?.s === next.s) return;
      held.next = next;
      h.live.set((f) => kit.applyWallStep(f, next), pull.ids);
      bent.step();
    },
    drop() {
      const moved = held.next && h.live.step?.floor;
      end();
      if (moved) bent.drop(moved);
      else bent.cancel();
      if (!h.live.drop()) return;
      ed.noteWall(room.id, base, pull);
      if (stopped) ed.sayChange(stopped);
      else if (p.type === "touch") ed.sayChange("note_changed");
    },
    cancel() {
      end();
      bent.cancel();
      h.live.cancel();
    },
  };
}

/** The wall on its way: where it was, how far it went, and the new size of the rooms beside it. */
function live(h: House, step: LiveStep | null): void {
  const s = stateOf(h);
  const { held, handles } = s;
  if (!step || !held?.next) return;
  const { ed } = h;
  const { pull, run, side, next } = held;
  const by = next.s;
  const n = pull.normal;
  const moved = (p: Vec2): Vec2 => [p[0] + n[0] * by, p[1] + n[1] * by];
  const own = step.floor.rooms.find((r) => r.id === held.roomId)!;
  h.marks.set("select", { points: own.points, fill: 0.12, width: 3 });
  h.marks.set("wall-was", { points: [run.a, run.b], open: true, color: "#ffffff", width: 3, dash: 9 });
  // the held handle keeps its name: a corner that came in gives the edges new numbers
  const mid = moved([(run.a[0] + run.b[0]) / 2, (run.a[1] + run.b[1]) / 2]);
  const near = (o: Handle) => Math.hypot(o.at[0] - mid[0], o.at[2] - mid[1]);
  const list = handlesOf(own);
  const it = list.reduce<Handle | null>((best, o) => (!best || near(o) < near(best) ? o : best), null);
  const hot: Handle = { key: held.key, at: flat(mid), way: [n[0], 0, n[1]] };
  handles.set([hot, ...list.filter((o) => o !== it && o.key !== held.key)], { hot: held.key });
  const grew = -by * side;
  h.labels.text("wallsize-by", { at: flat(mid), side: "under", gap: 28, keep: true }, `${grew < 0 ? "\u2212" : "+"} ${ed.m(Math.abs(grew), 2)}`);
  // across each room, at one place where they share it
  const { a, d, t0, t1 } = pull.line;
  const put = (t: number): Vec2 => moved([a[0] + d[0] * t, a[1] + d[1] * t]);
  let at: number | null = null;
  for (const id of [held.roomId, ...pull.rooms.filter((r) => r !== held.roomId)]) {
    const room = step.floor.rooms.find((r) => r.id === id);
    const spans = room?.points.flatMap((p, i) => {
      const q = room.points[(i + 1) % room.points.length];
      const [m0, m1] = [put(0), put(1)];
      const off = (v: Vec2) => Math.abs((v[0] - m0[0]) * (m1[1] - m0[1]) - (v[1] - m0[1]) * (m1[0] - m0[0]));
      if (off(p) > 0.01 || off(q) > 0.01) return [];
      const ts = [p, q].map((v) => (v[0] - m0[0]) * d[0] + (v[1] - m0[1]) * d[1]);
      const [lo, hi] = [Math.max(t0, Math.min(...ts)), Math.min(t1, Math.max(...ts))];
      return hi - lo > 0.05 ? [[lo, hi] as const] : [];
    });
    const span = spans?.sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
    let line: [Vec2, Vec2] | null = null;
    if (room && span) {
      const t: number = at !== null && at > span[0] + 0.05 && at < span[1] - 0.05 ? at : span[0] + (span[1] - span[0]) * 0.3;
      at ??= t;
      const way = (id === held.roomId ? side : -side) as number;
      const far = acrossRoom(room.points, put(t), [n[0] * way, n[1] * way]);
      if (far !== null) line = [put(t), [put(t)[0] + n[0] * way * far, put(t)[1] + n[1] * way * far]];
    }
    h.marks.set(`wall-size-${id}`, line && { points: line, open: true, color: "#ffffff", width: 2 });
    h.labels.text(`wallsize-${id}`, line && { at: flat([(line[0][0] + line[1][0]) / 2, (line[0][1] + line[1][1]) / 2]), side: "on", keep: true }, line ? `${room!.name} ${ed.m(dist(...line), 2)}`.trim() : "");
  }
}

export const walls: HouseTool = { id: "walls", css: HANDLE_CSS, sync, press, live };
