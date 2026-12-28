// Dragging furniture and devices over the floor of the 3D house (#907), with the plan's own rules: its snapping, its
// locks, its one step of Undo. A mouse takes what it presses; a finger moves only what is chosen already, else it turns
// the house. An item may go anywhere: whether it fits is said (fit.ts, #910), never enforced.

import { snapTolerance, type Guide } from "../../geometry/snap-guides.ts";
import type { Floor, Vec2 } from "../../model.ts";
import { itemSpot } from "../editor/item-snap.ts";
import { patchItem, round } from "../editor/helpers.ts";
import type { House } from "./house.ts";
import { chooseItem } from "./select.ts";
import type { Drag, HouseTool, Point } from "./types.ts";

type Step = (at: Vec2, p: Point) => { change: (floor: Floor) => void; guides?: Guide[] };

function press(h: House, p: Point): Drag | "view" | null {
  const { ed } = h;
  if (!ed.isEditor) return null;
  // with a card in hand a drag turns the house, a tap places it
  if (ed._placing) return "view";
  const hit = p.hit();
  if (hit?.kind !== "furniture" && hit?.kind !== "device") return null;
  const { kind, id } = hit;
  const chosen = kind === "device" ? ed._deviceId === id : ed.selection().includes(id);
  if (p.type === "touch" && !chosen) return null;
  if (kind === "furniture") chooseItem(h, id);
  else if (!chosen) ed.selectFrom3d("device", id);
  const set = kind === "furniture" ? ed.selection() : [id];
  const locked = set.some((x) => ed.isFixedItem(kind, x));
  ed._fixedHint = locked;
  if (locked) return "view";
  const base = h.live.begin();
  const floor = base.floors.find((f) => f.id === ed._floorId);
  const from = kind === "device" ? floor?.placements.find((d) => d.entity_id === id) : floor?.furniture.find((f) => f.id === id);
  const carry = from && h.carry(from, p, kind === "furniture" ? hit.y : undefined);
  if (!floor || !from || !carry) {
    h.live.cancel();
    return null;
  }
  const grid = base.settings.grid;
  const onGrid = (v: number, free: boolean) => round(Math.round(v / (free ? 0.01 : grid)) * (free ? 0.01 : grid));
  let step: Step;
  if (kind === "device") step = ([x, z], q) => ({ change: (f) => patchItem(f.placements.find((d) => d.entity_id === id), { x: onGrid(x, q.free), z: onGrid(z, q.free) }) });
  else if (set.length > 1) {
    // several keep their places to each other: the same step for all, no wall and no guide
    const ids = new Set(set);
    step = ([x, z], q) => {
      const [dx, dz] = [onGrid(x - from.x, q.free), onGrid(z - from.z, q.free)];
      return { change: (f) => f.furniture.forEach((m) => ids.has(m.id) && Object.assign(m, { x: round(m.x + dx), z: round(m.z + dz) })) };
    };
  } else {
    const item = floor.furniture.find((f) => f.id === id)!;
    const lines = ed.alignLinesFor(floor, id);
    const tolerance = snapTolerance(1 / h.metresPerPixel([item.x, item.z]));
    step = ([x, z], q) => {
      const { guides, ...pose } = itemSpot(floor, item, x, z, { grid, free: q.free, lines, tolerance, wallInterior: base.settings.wall_interior });
      return { change: (f) => patchItem(f.furniture.find((m) => m.id === id), pose), guides };
    };
  }
  const end = () => showGuides(h, []);
  return {
    move(q) {
      const at = carry(q);
      if (!at) return;
      const { change, guides } = step(at, q);
      h.live.set(change, set);
      showGuides(h, guides ?? []);
    },
    drop() {
      end();
      h.live.drop();
    },
    cancel() {
      end();
      h.live.cancel();
    },
  };
}

/** The lines that hold the item, on the floor: the line alone is enough. */
export function showGuides(h: House, guides: readonly Guide[], _item?: Vec2): void {
  for (let i = 0; i < 4; i++) {
    const g = guides[i];
    h.marks.set(`guide-${i}`, g ? { points: [g.a, g.b], open: true, width: 2, dash: 6 } : null);
  }
}

/** A tap with a library card in hand places it there. */
function tap(h: House, p: Point): boolean {
  const { ed } = h;
  if (!ed._placing || !ed.isEditor) return false;
  const at = p.floor();
  if (at) ed.placeArmed(ed.placeTarget(at, p.free, 1 / h.metresPerPixel(at)));
  return true;
}

export const move: HouseTool = { id: "move", press, tap };
