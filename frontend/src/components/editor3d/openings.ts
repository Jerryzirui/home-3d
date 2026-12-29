// Doors and windows in the 3D house (#909): the middle handle slides the chosen one along its wall, the side handles
// change its width, the top one its height; the distances to both corners show on the way. Sliding follows the plan's own
// rule (editor/openings.ts slideOnEdge). The drawn house bends on the way (bend.ts) and is built when it lands.

import { snapTolerance } from "../../geometry/snap-guides.ts";
import { openingHost } from "../../geometry/walls.ts";
import type { Floor, Opening, Room, Vec2 } from "../../model.ts";
import { round, wallPeers } from "../editor/helpers.ts";
import { bentOf, gapBend, type Gap } from "./bend.ts";
import { alongLine, Handles, type Handle } from "./handles.ts";
import type { House } from "./house.ts";
import type { P3 } from "./marks.ts";
import type { Drag, HouseTool, LiveStep, Point } from "./types.ts";

/** The least width and height, as the panel's fields have it (m). */
const LEAST = 0.3;

/** The wall a door or window is in: from `a` along `u`, `len` long. */
interface Host {
  room: Room;
  edge: number;
  a: Vec2;
  u: Vec2;
  len: number;
}

function hostOf(floor: Floor | undefined, o: Opening | undefined): Host | null {
  const host = floor && o ? openingHost(o, floor.rooms, floor.walls ?? []) : null;
  if (!host) return null;
  const a = host.room.points[host.edge];
  const b = host.room.points[(host.edge + 1) % host.room.points.length];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return len < 0.05 ? null : { ...host, a, u: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], len };
}

const gapOf = (o: Pick<Opening, "offset" | "width" | "sill" | "height">): Gap => ({ l: o.offset - o.width / 2, r: o.offset + o.width / 2, low: o.sill, top: o.sill + o.height });

/**
 * A side of an opening pulled to `t` metres along its wall while the other side stays: the new width and centre. It lands
 * on the wall's ends and the sides of its neighbours within `tolerance`, else the width goes by the grid. Pure.
 */
export function pullSide(was: Pick<Opening, "offset" | "width">, side: -1 | 1, t: number, wall: { from: number; to: number }, stops: readonly number[], grid: number, tolerance: number): { offset: number; width: number } {
  const fixed = was.offset - (side * was.width) / 2;
  const most = side > 0 ? wall.to - fixed : fixed - wall.from;
  let w = (t - fixed) * side;
  const stop = stops.filter((v) => Math.abs(v - t) <= tolerance && (v - fixed) * side >= LEAST).sort((p, q) => Math.abs(p - t) - Math.abs(q - t))[0];
  w = stop !== undefined ? (stop - fixed) * side : Math.round(w / grid) * grid;
  // one that reached further than its wall already keeps what it has
  w = round(Math.min(Math.max(most, Math.min(was.width, LEAST)), Math.max(LEAST, w)));
  return { width: w, offset: round(fixed + (side * w) / 2) };
}

/** The top edge pulled to `y` metres above the floor: level with another one's within `tolerance`, else by the grid. Pure. */
export function pullTop(was: Pick<Opening, "sill">, y: number, ceiling: number, tops: readonly number[], grid: number, tolerance: number): number {
  const level = tops.filter((v) => Math.abs(v - y) <= tolerance).sort((p, q) => Math.abs(p - y) - Math.abs(q - y))[0];
  const h = level !== undefined ? level - was.sill : Math.round((y - was.sill) / grid) * grid;
  return round(Math.max(LEAST, Math.min(h, Math.max(LEAST, ceiling - was.sill))));
}

type What = "slide" | "start" | "end" | "top";

interface State {
  handles: Handles;
  held: What | null;
}
const states = new WeakMap<House, State>();
const stateOf = (h: House): State => {
  let s = states.get(h);
  if (!s) states.set(h, (s = { handles: new Handles(h, "opening-"), held: null }));
  return s;
};

function chosen(h: House): Opening | undefined {
  const { ed } = h;
  if (!ed.isEditor || ed._placing || ed._furnitureId || ed._deviceId || !ed._openingId) return undefined;
  return h.plan?.openings.find((o) => o.id === ed._openingId);
}

const on = (w: Host, t: number, y: number): P3 => [w.a[0] + w.u[0] * t, y, w.a[1] + w.u[1] * t];

/** The top as it is seen: a cut wall stands as high as the cut only. */
const seenTop = (h: House, floor: Floor, g: Gap) => (h.ed._wall3d === "cut" ? Math.max(g.low + 0.05, Math.min(g.top, floor.cut_height)) : g.top);

function handlesOf(h: House, floor: Floor, o: Opening, w: Host): Handle[] {
  const g = gapOf(o);
  const top = seenTop(h, floor, g);
  const y = (g.low + top) / 2;
  const way: P3 = [w.u[0], 0, w.u[1]];
  return [
    { key: "slide", at: on(w, o.offset, y), way },
    { key: "start", at: on(w, g.l, y), way, beside: "slide" },
    { key: "end", at: on(w, g.r, y), way, beside: "slide" },
    { key: "top", at: on(w, o.offset, top), way: [0, 1, 0], beside: "slide" },
  ];
}

function sync(h: House): void {
  const s = stateOf(h);
  if (s.held) return;
  const o = chosen(h);
  const w = hostOf(h.plan, o);
  const fixed = !!o && h.ed.isFixedItem("opening", o.id);
  // locked: no arrows, for nothing there can be pulled (#920)
  s.handles.set(o && w && !fixed ? handlesOf(h, h.plan!, o, w) : [], { main: "slide" });
  // not over the line that says what just changed
  s.handles.say(o && w && !fixed && !h.live.on && !h.ed.planNote() ? h.ed.t("edit_opening_hint") : null);
}

function press(h: House, p: Point): Drag | "view" | null {
  const { ed } = h;
  if (!ed.isEditor || ed._placing) return null;
  const s = stateOf(h);
  let what = s.handles.at(p) as What | null;
  if (what === null) {
    // the door itself: a mouse takes what it presses, a finger only the chosen one (move.ts)
    const hit = p.hit();
    if (hit?.kind !== "opening" || (p.type === "touch" && ed._openingId !== hit.id)) return null;
    if (ed._openingId !== hit.id) ed.selectFrom3d("opening", hit.id);
    what = "slide";
  }
  const id = ed._openingId;
  if (!id) return null;
  ed._fixedHint = ed.isFixedItem("opening", id);
  if (ed._fixedHint) return "view";
  const base = h.live.begin();
  const floor = base.floors.find((f) => f.id === ed._floorId);
  const o = floor?.openings.find((x) => x.id === id);
  const w = hostOf(floor, o);
  const fv = h.floorDrawn;
  const up: P3 = what === "top" ? [0, 1, 0] : w ? [w.u[0], 0, w.u[1]] : [1, 0, 0];
  const g = o && gapOf(o);
  const foot = w && g ? on(w, what === "start" ? g.l : what === "end" ? g.r : g.l + o!.width / 2, what === "top" ? 0 : p.hit()?.y ?? (g.low + g.top) / 2) : null;
  const at = (q: Point) => (foot && fv ? alongLine(h.viewer.rayAt(q.x, q.y).ray, [foot[0], fv.group.position.y + foot[1], foot[2]], up) : null);
  const from = at(p);
  if (!floor || !o || !w || !g || from === null) {
    h.live.cancel();
    return "view";
  }
  s.held = what;
  let now = { offset: o.offset, width: o.width, height: o.height };
  const peers = wallPeers(floor, o);
  const reach = ed.reachOf(floor, o, w.room, w.edge);
  const wall = { from: -reach[0], to: w.len + reach[1] };
  const stops = [0, w.len, ...peers.flatMap((q) => [q.offset - q.width / 2, q.offset + q.width / 2])];
  const tops = floor.openings.filter((q) => q.id !== id).map((q) => q.sill + q.height);
  const ceiling = (o.wall && floor.walls?.find((q) => q.id === o.wall)?.height) || w.room.ceiling_height || floor.height;
  const near = snapTolerance(1 / h.metresPerPixel([foot![0], foot![2]]));
  const thick = w.room.wall_thickness?.[w.edge] ?? 0;
  const bent = bentOf(h);
  bent.begin(gapBend(w.a, w.u, Math.max(base.settings.wall_exterior, thick, 0.2) + 0.1, g, () => gapOf({ ...o, ...now })), new Set([id]));
  const end = () => {
    s.held = null;
    h.marks.clear("opening-");
    h.labels.clear("openingsize-");
  };
  return {
    move(q) {
      const to = at(q);
      if (to === null) return;
      const go = to - from;
      const grid = q.free ? 0.01 : base.settings.grid;
      const tol = q.free ? 0 : near;
      const next =
        what === "slide"
          ? { ...now, offset: ed.slideOnEdge(w.room, w.edge, o.offset + go, o.width, peers, q.free, near, reach).offset }
          : what === "top"
            ? { ...now, height: pullTop(o, g.top + go, ceiling, q.free ? [] : tops, grid, tol) }
            : { ...now, ...pullSide(o, what === "start" ? -1 : 1, (what === "start" ? g.l : g.r) + go, wall, q.free ? [] : stops, grid, tol) };
      if (h.live.step && next.offset === now.offset && next.width === now.width && next.height === now.height) return;
      now = next;
      // only what the handle is for: the rest of the opening stays as it was typed
      const patch = what === "slide" ? { offset: now.offset } : what === "top" ? { height: now.height } : { offset: now.offset, width: now.width };
      h.live.set((f) => void (f.openings = f.openings.map((x) => (x.id === id ? { ...x, ...patch } : x))), []);
      bent.step();
    },
    drop() {
      const floorNow = h.live.step?.floor;
      const moved = now.offset !== o.offset || now.width !== o.width || now.height !== o.height;
      end();
      if (!moved || !floorNow) {
        bent.cancel();
        h.live.cancel();
        return;
      }
      bent.drop(floorNow);
      if (h.live.drop() && p.type === "touch") ed.sayChange("note_changed");
    },
    cancel() {
      end();
      bent.cancel();
      h.live.cancel();
    },
  };
}

/** On the way: its outline, and how far it is to both corners, or how wide or high it is now. */
function live(h: House, step: LiveStep | null): void {
  const s = stateOf(h);
  if (!step || !s.held) return;
  const o = step.floor.openings.find((x) => x.id === h.ed._openingId);
  const w = hostOf(step.floor, o);
  if (!o || !w) return;
  const g = gapOf(o);
  const { marks, labels, ed } = h;
  // the top handle shows the whole height, over a cut wall too
  const top = s.held === "top" ? g.top : seenTop(h, step.floor, g);
  marks.set("select-opening", { points: [on(w, g.l, g.low), on(w, g.r, g.low), on(w, g.r, top), on(w, g.l, top)], fill: 0.12, width: 3 });
  s.handles.set(handlesOf(h, step.floor, o, w), { main: "slide", hot: s.held });
  const line = (key: string, a: P3, b: P3, text: string) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const show = long > 0.01;
    marks.set(`opening-${key}`, show ? { points: [a, b], open: true, color: "#ffffff", width: 2 } : null);
    labels.text(`openingsize-${key}`, show ? { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], side: "on", keep: true, rank: 5 } : null, text);
  };
  const y = seenTop(h, step.floor, g) + 0.12;
  if (s.held !== "top") {
    line("from", on(w, 0, y), on(w, g.l, y), ed.m(g.l, 2));
    line("to", on(w, g.r, y), on(w, w.len, y), ed.m(w.len - g.r, 2));
    const tick = (key: string, t: number) => marks.set(`opening-${key}`, { points: [on(w, t, y - 0.1), on(w, t, y + 0.1)], open: true, color: "#ffffff", width: 3 });
    tick("t0", 0);
    tick("t1", g.l);
    tick("t2", g.r);
    tick("t3", w.len);
  }
  if (s.held === "start" || s.held === "end") labels.text("openingsize-w", { at: on(w, o.offset, g.low), side: "under", keep: true, rank: 5 }, ed.m(o.width, 2));
  if (s.held === "top") labels.text("openingsize-h", { at: on(w, o.offset, g.top), side: "over", gap: 28, keep: true, rank: 5 }, ed.m(o.height, 2));
}

export const openings: HouseTool = { id: "openings", sync, press, live };
