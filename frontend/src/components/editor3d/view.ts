// The camera beside the plan (#907, "Both"): the edited floor fills its half when that opens or changes size, and what is
// chosen in the plan comes into the picture when it is outside. On a phone what is chosen comes out from under its sheet. A
// view the person turned stays as it is.

import type { Floor, Vec2 } from "../../model.ts";
import { openingHost } from "../../geometry/walls.ts";
import { stillFitted, type P3 } from "../../viewer/fit.ts";
import { frameIn, freeBox, lookPast } from "./framing.ts";
import type { House } from "./house.ts";
import type { HouseTool } from "./types.ts";
import type { HouseView } from "./viewer.ts";

/** Beside the plan it looks into the rooms from so high at least (rad from straight above). */
const HIGH = 0.72;
/** A cut wall's height: what stands higher may leave the picture (m). */
const LOW = 1.2;
const FLY_MS = 420;
/** A choice this near to the picture's edge counts as outside (px). */
const RIM = 24;

interface Seen {
  /** The half, its size and its floor at the last fit. */
  key: string;
  mine: HouseView | null;
  sel: string | null;
  /** What the phone's sheet is about and how high it stands. */
  sheet?: string;
  wait?: ReturnType<typeof setTimeout>;
}
const seen = new WeakMap<House, Seen>();
const of = (h: House): Seen => {
  let s = seen.get(h);
  if (!s) seen.set(h, (s = { key: "", mine: null, sel: null }));
  return s;
};
const both = (h: House) => h.ed.shownView() === "both" && !h.ed.houseTool;

function frame(h: House): void {
  const s = of(h);
  const { viewer: v } = h;
  if (!both(h)) return void (s.key = "");
  const fv = h.floorDrawn;
  if (!fv || h.live.on || v.floorId !== fv.floor.id || !fv.floor.rooms.length) return;
  const { w, h: high } = v.size;
  const key = [w, high, fv.floor.id].join();
  if (key === s.key) return;
  const was = s.key;
  s.key = key;
  const goal = v.controls.goal;
  if (!stillFitted(v.fitted, goal) && !stillFitted(s.mine, goal)) return;
  const y = fv.floor.elevation + fv.ty;
  const points = fv.floor.rooms.flatMap((r) => r.points.flatMap(([x, z]): P3[] => [[x, y, z], [x, y + Math.min(LOW, fv.floor.height), z]]));
  const angle = { theta: goal.theta, phi: Math.min(goal.phi, HIGH) };
  const at = frameIn(points, angle, v.camera.fov, v.size, h.labels.fixed());
  // another floor flies there as the viewer does; a new size is there at once
  v.flyTo({ ...angle, radius: at.radius, target: new h.lib.Vector3(...at.target) }, was.endsWith(fv.floor.id) || !was ? 0 : FLY_MS);
  s.mine = v.controls.goal;
}

const middle = (points: readonly Vec2[]): Vec2 => [points.reduce((n, p) => n + p[0], 0) / points.length, points.reduce((n, p) => n + p[1], 0) / points.length];

/** Where a chosen thing of the floor stands. Pure. */
export function spotOf(floor: Floor, id: string): Vec2 | null {
  const thing = floor.furniture.find((f) => f.id === id) ?? floor.placements.find((p) => p.entity_id === id);
  if (thing) return [thing.x, thing.z];
  const area = floor.rooms.find((r) => r.id === id) ?? floor.outdoor?.find((a) => a.id === id);
  if (area) return middle(area.points);
  const wall = floor.walls?.find((w) => w.id === id);
  if (wall) return middle([wall.a, wall.b]);
  const o = floor.openings.find((q) => q.id === id);
  const host = o && openingHost(o, floor.rooms, floor.walls ?? []);
  if (!o || !host) return null;
  const [a, b] = [host.room.points[host.edge], host.room.points[(host.edge + 1) % host.room.points.length]];
  const t = o.offset / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** The sheet slides in; then it is seen what it covers (ms). */
const SLID_MS = 380;

/** On a phone: the chosen thing comes into the part of the picture that the sheet leaves free. */
function clear(h: House, sel: string): void {
  const s = of(h);
  const { viewer: v, plan } = h;
  const from = v.controls.goal;
  const key = `${sel}|${h.ed._sheet}`;
  const look = () => {
    if (h.ed.sheetSelection() !== sel || key !== s.sheet || h.live.on) return;
    // nothing moves under the finger, nor after the person turned the view
    if (h.pressed) return void (s.wait = setTimeout(look, SLID_MS));
    const at = h.plan && spotOf(h.plan, sel);
    const fv = h.floorDrawn;
    const goal = v.controls.goal;
    if (!at || !fv || !stillFitted(from, goal)) return;
    const p = h.screen([at[0], 0.4, at[1]]);
    const { w, h: high } = v.size;
    const taken = h.labels.fixed();
    // (the round buttons are small: what lies behind one is still seen)
    const sheets = taken.filter((b) => b.w * b.h > w * high * 0.12);
    if (p && inside(p, { x: 0, y: 0, w, h: high }, -RIM) && !sheets.some((b) => inside(p, b, RIM))) return;
    const free = freeBox(taken, v.size, 1);
    const target = lookPast([at[0], fv.group.position.y + 0.4, at[1]], { x: free.x + free.w / 2, y: free.y + free.h / 2 }, goal, v.camera.fov, v.size);
    v.flyTo({ ...goal, target: new h.lib.Vector3(...target) }, FLY_MS);
  };
  if (key === s.sheet) return;
  s.sheet = key;
  clearTimeout(s.wait);
  // a room or an area one stands in has no one place
  if (plan?.furniture.some((f) => f.id === sel) || plan?.placements.some((q) => q.entity_id === sel) || plan?.openings.some((o) => o.id === sel)) s.wait = setTimeout(look, SLID_MS);
}
const inside = (p: { x: number; y: number }, b: { x: number; y: number; w: number; h: number }, by: number) => p.x > b.x - by && p.y > b.y - by && p.x < b.x + b.w + by && p.y < b.y + b.h + by;

function sync(h: House): void {
  const s = of(h);
  const sel = h.ed.sheetSelection();
  if (sel && h.ed._sheeted && h.ed.shownView() === "3d" && !h.ed.houseTool) clear(h, sel);
  else s.sheet = undefined;
  if (sel === s.sel) return;
  s.sel = sel;
  // chosen in the house: it is in the picture, and nothing moves under the finger
  if (!sel || !both(h) || h.pressed) return;
  const { viewer: v } = h;
  const at = h.plan && spotOf(h.plan, sel);
  const p = at && h.screen([at[0], 0.4, at[1]]);
  const y = h.floorDrawn?.group.position.y;
  if (!at || y === undefined || (p && p.x > RIM && p.y > RIM && p.x < v.size.w - RIM && p.y < v.size.h - RIM)) return;
  const goal = v.controls.goal;
  const ours = stillFitted(v.fitted, goal) || stillFitted(s.mine, goal);
  v.flyTo({ ...goal, target: new h.lib.Vector3(at[0], y + 0.4, at[1]) }, FLY_MS);
  if (ours) s.mine = v.controls.goal;
}

export const view: HouseTool = { id: "view", frame, sync };
