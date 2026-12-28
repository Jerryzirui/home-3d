// The camera beside the plan (#907, "Both"): the edited floor fills its half when that opens or changes size, and what is
// chosen in the plan comes into the picture when it is outside. A view the person turned stays as it is.

import type { Floor, Vec2 } from "../../model.ts";
import { openingHost } from "../../geometry/walls.ts";
import { stillFitted, type P3 } from "../../viewer/fit.ts";
import { frameIn } from "./framing.ts";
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

function sync(h: House): void {
  const s = of(h);
  const sel = h.ed.sheetSelection();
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
