// A tap in the 3D house chooses what lies there, and what is chosen is marked (#907). The panel follows, as in the plan.
// The box round a chosen item is the viewer's own (viewer3d.ts updateGhost).

import { centroid, polygonArea } from "../../model.ts";
import { underCloth } from "../../geometry/stands-on.ts";
import { openingHost } from "../../geometry/walls.ts";
import type { House } from "./house.ts";
import type { P3 } from "./marks.ts";
import type { HouseTool, Point } from "./types.ts";

/** Two taps this quick (ms) on a part of a block choose the part alone, as in the plan. */
const TWICE_MS = 400;
let last: { id: string; t: number } | null = null;

/** Chooses an item as the plan does: one of the chosen ones keeps them all, a second quick press takes a block's part. */
export function chooseItem(h: House, id: string): void {
  const { ed } = h;
  const now = Date.now();
  const twice = last?.id === id && now - last.t < TWICE_MS;
  last = { id, t: now };
  if (twice && ed.floor?.furniture.find((f) => f.id === id)?.group) {
    ed.selectFrom3d("furniture", id);
    ed._single = true;
  } else if (!ed.selection().includes(id) || ed._single) ed.selectFrom3d("furniture", id);
}

/** A cloth over a table is a part of it: a press takes the table, and one more on the chosen table the cloth (#917). */
export function meant(h: House, id: string): string {
  const base = h.plan && underCloth(h.plan, id);
  return base && !h.ed.selection().includes(id) ? base : id;
}

export function tap(h: House, p: Point): boolean {
  const { ed } = h;
  const hit = p.near();
  if (hit?.kind === "furniture") {
    const id = meant(h, hit.id);
    chooseItem(h, ed.selection().includes(id) ? hit.id : id);
  }
  else if (hit) ed.selectFrom3d(hit.kind, hit.id);
  else {
    // outside the rooms: a lawn, a terrace; else nothing is chosen any more
    const at = p.floor();
    const area = at && ed.outdoorAt(at);
    if (area) ed.selectFrom3d("outdoor", area);
    else ed.selectFrom3d("room", null);
  }
  // a locked thing says so (#911 offers to unlock it here)
  ed._fixedHint = !!hit && hit.kind !== "room" && ed.isEditor && ed.isFixedItem(hit.kind, hit.id);
  return true;
}

function sync(h: House): void {
  const { ed } = h;
  const floor = h.plan;
  const only = !ed._furnitureId && !ed._deviceId && !ed._placing && !ed.houseTool;
  const room = only && !ed._openingId && !ed._outdoorId && !ed._wallId ? floor?.rooms.find((r) => r.id === ed._roomId) : undefined;
  h.marks.set("select", room ? { points: room.points, fill: 0.12, width: 3 } : null);
  // the room's name is up already where the names are on
  h.labels.text("select", room && !ed._names3d ? { at: [centroid(room.points)[0], 0, centroid(room.points)[1]], side: "on" } : null, room && [room.name, ed.area(polygonArea(room.points))].filter(Boolean).join(" \u00b7 "));
  const o = only ? floor?.openings.find((x) => x.id === ed._openingId) : undefined;
  const host = o && floor ? openingHost(o, floor.rooms, floor.walls ?? []) : null;
  if (!o || !host || !floor) return h.marks.set("select-opening", null);
  const a = host.room.points[host.edge];
  const b = host.room.points[(host.edge + 1) % host.room.points.length];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const at = (s: number, y: number): P3 => [a[0] + ((b[0] - a[0]) * s) / len, y, a[1] + ((b[1] - a[1]) * s) / len];
  // a cut wall stands as high as the cut only
  const top = ed._wall3d === "cut" ? Math.max(o.sill + 0.05, Math.min(o.sill + o.height, floor.cut_height)) : o.sill + o.height;
  const [l, r] = [o.offset - o.width / 2, o.offset + o.width / 2];
  h.marks.set("select-opening", { points: [at(l, o.sill), at(r, o.sill), at(r, top), at(l, top)], fill: 0.12, width: 3 });
}

export const select: HouseTool = { id: "select", tap, sync };
