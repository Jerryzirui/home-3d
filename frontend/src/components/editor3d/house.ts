// The editor's hands in the 3D house (#907): what every tool works with. See types.ts for the map of this folder.

import type { Object3D } from "three";
import type { Building, Floor, Vec2 } from "../../model.ts";
import { FLAT } from "../../geometry/stands-on.ts";
import type { EditHook } from "../../viewer/edit-hook.ts";
import type { Fp3dEditor } from "../editor.ts";
import { Labels } from "./labels.ts";
import { Lifts } from "./lifts.ts";
import { Live } from "./live.ts";
import { Marks } from "./marks.ts";
import { clearTheta, SPOT_PHI } from "./look.ts";
import { badgeOver, fingerHit, hitAt, wallAt } from "./pick.ts";
import { TOOLS } from "./tools.ts";
import type { Drag, Hit, HouseTool, LiveStep, Point, WallHit } from "./types.ts";
import type { FloorDrawn, HouseLib, HouseViewer } from "./viewer.ts";

export { padUsed, renderPad } from "./pad.ts";

/** How near the camera comes to a place it shows (m). */
const SPOT_NEAR = 7;

/** A pointer that moves less than this (px) drags nothing, as in the plan. */
const START_PX = 5;

const TURNS: Record<string, "turnLeft" | "turnRight" | "up" | "down"> = { ArrowLeft: "turnLeft", ArrowRight: "turnRight", ArrowUp: "up", ArrowDown: "down" };

/** An arrow of the plan turned by quarters to a camera whose right looks along `right` (x, z). Pure. */
export function turnArrow([x, z]: readonly [number, number], right: readonly [number, number]): [number, number] {
  const [rx, rz] = Math.abs(right[0]) >= Math.abs(right[1]) ? [Math.sign(right[0]) || 1, 0] : [0, Math.sign(right[1])];
  return [x * rx - z * rz || 0, x * rz + z * rx || 0];
}

const CSS = `.fp3d-house{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.fp3d-house-label{position:absolute;left:0;top:0;width:max-content;pointer-events:none;will-change:transform}
.fp3d-house-label[data-live]{pointer-events:auto}
.fp3d-house-chip{padding:4px 10px;border-radius:999px;background:var(--fp3d-chrome-solid);color:var(--fp3d-text);border:1px solid var(--fp3d-accent);font-size:14px;font-weight:600;box-shadow:var(--fp3d-shadow)}`;

/** The value of `get`, looked up at the first call only. */
function once<T>(get: () => T): () => T {
  let v: { is: T } | undefined;
  return () => (v ??= { is: get() }).is;
}

export class House implements EditHook {
  readonly ed: Fp3dEditor;
  readonly viewer: HouseViewer;
  /** three.js, lent by the 3D bundle. */
  readonly lib: HouseLib;
  /** The layer over the picture the labels live in. */
  readonly layer: HTMLElement;
  readonly lifts = new Lifts(this);
  readonly live = new Live(this);
  readonly marks = new Marks(this);
  readonly labels = new Labels(this);
  private readonly tools: readonly HouseTool[];
  private press: { drag: Drag; x: number; y: number; type: string; moved: boolean; doc: Building } | null = null;
  private seen = "";

  constructor(ed: Fp3dEditor, viewer: HouseViewer, lib: HouseLib, layer: HTMLElement, tools: readonly HouseTool[] = TOOLS) {
    this.ed = ed;
    this.viewer = viewer;
    this.lib = lib;
    this.layer = layer;
    this.tools = tools;
    const style = document.createElement("style");
    style.textContent = CSS + tools.map((t) => t.css ?? "").join("");
    layer.replaceChildren(style);
    viewer.editHook = this;
    viewer.host.addEventListener("pointerdown", this.onName, true);
    this.sync();
  }

  /** The editor closed its 3D pane, or a tool with a grab of its own (roof, energy) took over. */
  dispose(): void {
    this.cancel();
    this.marks.clear();
    this.labels.clear();
    this.lifts.forget();
    this.layer.replaceChildren();
    this.viewer.host.removeEventListener("pointerdown", this.onName, true);
    if (this.viewer.editHook === this) this.viewer.editHook = null;
    this.viewer.invalidate();
  }

  // ------------------------------------------------------------------ the plan and the picture

  /** The floor as it is now, a live change included; and as it is drawn (it may be a moment behind). */
  get plan(): Floor | undefined {
    return this.live.step?.floor ?? this.ed.floor;
  }

  get floorDrawn(): FloorDrawn | undefined {
    return this.ed._floorId ? this.viewer.floorMap.get(this.ed._floorId) : undefined;
  }

  accent(): string {
    return getComputedStyle(this.layer).getPropertyValue("--fp3d-accent").trim() || "#37e0ff";
  }

  /** The picture's corner in the labels layer (px). */
  offset(): { x: number; y: number } {
    const a = this.viewer.host.getBoundingClientRect();
    const b = this.layer.getBoundingClientRect();
    return { x: a.left - b.left, y: a.top - b.top };
  }

  /** Where a point of the shown floor (x, metres above it, z) is in the picture; null: behind the camera. */
  screen(p: readonly [number, number, number]): { x: number; y: number } | null {
    const fv = this.floorDrawn;
    if (!fv) return null;
    const v = new this.lib.Vector3(p[0], fv.group.position.y + p[1], p[2]).project(this.viewer.camera);
    const { w, h } = this.viewer.size;
    return v.z > 1 ? null : { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
  }

  /** The plan point under a point of the picture, on the floor or on a level `y` metres above it. */
  floorPoint(x: number, y: number, up = 0): Vec2 | null {
    const fv = this.floorDrawn;
    if (!fv) return null;
    const { origin: o, direction: d } = this.viewer.rayAt(x, y).ray;
    const t = (fv.group.position.y + up - o.y) / d.y;
    return Math.abs(d.y) < 1e-4 || t <= 0 ? null : [o.x + d.x * t, o.z + d.z * t];
  }

  /** How many metres of the plan a pixel is at a plan point: snap distances in pixels become metres. */
  metresPerPixel(at: Vec2): number {
    const a = this.screen([at[0], 0, at[1]]);
    const b = this.screen([at[0] + 0.5, 0, at[1]]);
    const c = this.screen([at[0], 0, at[1] + 0.5]);
    const px = a && b && c ? Math.max(Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - a.x, c.y - a.y)) : 0;
    return px > 1 ? 0.5 / px : 0.01;
  }

  /**
   * The camera comes to a place of the floor for a clear look (a warning pressed, #914): the walls are cut (for now, the
   * person's own choice stays kept), it looks from above, and from a side where no wall stands before the place.
   */
  showSpot(at: Vec2): void {
    const y = this.floorDrawn?.group.position.y;
    const floor = this.plan;
    if (y === undefined || !floor) return;
    this.ed._wall3d = "cut";
    const now = this.viewer.getView();
    const walls = [...floor.rooms.flatMap((r) => r.points.map((p, i) => [p, r.points[(i + 1) % r.points.length]] as const)), ...(floor.walls ?? []).map((w) => [w.a, w.b] as const)];
    this.viewer.flyTo(
      { target: new this.lib.Vector3(at[0], y + 0.4, at[1]), radius: Math.min(now.radius, SPOT_NEAR), phi: Math.min(now.phi, SPOT_PHI), theta: clearTheta(walls, at, now.theta) },
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 700,
    );
  }

  /**
   * What stands at `from` follows the pointer that went down at `p`, `up` metres above the floor: returns its place for a
   * later point. A thing seen almost level follows the pointer's way on the screen (viewer3d.ts carry).
   */
  carry(from: { x: number; z: number }, p: Point, up?: number): ((q: Point) => Vec2 | null) | null {
    const fv = this.floorDrawn;
    const c = fv && this.viewer.carry(fv, from, p.x, p.y, up === undefined ? undefined : fv.group.position.y + up);
    return c ? (q) => c.at(q.x, q.y) : null;
  }

  private point(x: number, y: number, type: string, free: boolean): Point {
    let hit: Hit | null | undefined;
    let wall: WallHit | null | undefined;
    const { viewer: v } = this;
    const [fv, plan] = [this.floorDrawn, this.plan];
    return {
      x,
      y,
      type,
      free: free || !this.ed._snapOn,
      hit: () => (hit === undefined ? (hit = fv && plan ? hitAt(v, fv, plan, x, y) : null) : hit),
      wall: () => (wall === undefined ? (wall = fv && plan ? wallAt(v, fv, plan, x, y) : null) : wall),
      floor: (up) => this.floorPoint(x, y, up),
    };
  }

  // ------------------------------------------------------------------ the editor's side

  /** From the editor after every drawing: the tools look again when the plan, the selection or the tool in hand changed. */
  sync(): void {
    const { ed } = this;
    this.labels.look();
    // another plan came in under a drag (a reload, someone else's save, #382): the drag ends without a word
    if (this.press && this.live.on && ed._doc !== this.press.doc && ed._doc !== this.live.step?.next) this.cancel();
    const now = [ed._floorId, ed._tool, ed.sheetSelection(), ed.selection().join(), ed.isEditor, ed._wall3d, ed._names3d, !!ed._placing, this.live.on].join("|");
    if (now === this.seen && ed._doc === this.synced) return;
    if (ed._doc !== this.synced && !this.live.on) this.lifts.follow(this.plan);
    this.seen = now;
    this.synced = ed._doc;
    for (const t of this.tools) t.sync?.(this);
  }
  private synced: Building | null = null;

  /** A live change took a step or ended (live.ts). */
  tell(step: LiveStep | null): void {
    for (const t of this.tools) t.live?.(this, step);
  }

  /** A key while the house has the editor: true when it is dealt with. */
  key(e: KeyboardEvent): boolean {
    if (this.press) {
      // with a thing in hand no key edits the plan under it
      if (e.key === "Escape") this.cancel();
      return true;
    }
    // the picture has the focus and turned with this key already (viewer/controls.ts)
    if (e.defaultPrevented) return true;
    if (this.tools.some((t) => t.key?.(this, e))) return true;
    const turn = this.arrows() && this.ed.planHidden() && !e.ctrlKey && !e.metaKey && !e.altKey ? TURNS[e.key] : undefined;
    if (!turn) return false;
    e.preventDefault();
    this.viewer.controls.nudge(turn);
    return true;
  }

  /** The drag goes back to before the press. */
  cancel(): boolean {
    const p = this.press;
    if (!p) return false;
    this.press = null;
    this.viewer.controls.cancelGrab();
    p.drag.cancel();
    this.sync();
    return true;
  }

  /**
   * A room's name lies over what stands in its middle: a press on it is meant for the thing under it, and for the room
   * where there is none. (Else the name kept the press, and the table under it could not be taken.)
   */
  private readonly onName = (e: PointerEvent) => {
    const room = (e.target as HTMLElement).closest?.<HTMLElement>(".fp3d-pin[data-room]")?.dataset.room;
    if (!room || e.button !== 0 || this.press || this.ed.houseTool) return;
    this.nextName = room;
    this.viewer.controls.take(e);
  };
  /** A pointer is down in the house, or was a moment ago (ms). */
  get pressed(): boolean {
    return !!this.press || performance.now() - this.pressedAt < 800;
  }
  private pressedAt = -Infinity;
  private nextName: string | null = null;
  private name: string | null = null;

  // ------------------------------------------------------------------ the viewer's side (viewer/edit-hook.ts)

  grab(x: number, y: number, type: string, device: string | null): boolean | undefined {
    this.pressedAt = performance.now();
    this.pin = device;
    this.before = this.ed._openingId;
    this.finger = type === "touch";
    this.name = this.nextName;
    this.nextName = null;
    if (this.ed.houseTool) return undefined;
    const p = this.point(x, y, type, false);
    // pressed on a device's pin, which stands over whatever is behind it
    if (device) p.hit = () => ({ kind: "device", id: device, y: 0 });
    if (this.name && this.under(p)) this.name = null;
    for (const t of this.tools) {
      const drag = t.press?.(this, p);
      if (!drag) continue;
      if (drag === "view") return false;
      this.press = { drag, x, y, type, moved: false, doc: this.ed._doc };
      return true;
    }
    return false;
  }

  /** Something stands under a room's name; a rug belongs to the room. */
  private under(p: Point): boolean {
    const hit = p.hit();
    return hit?.kind === "device" || (hit?.kind === "furniture" && (this.plan?.furniture.find((f) => f.id === hit.id)?.h ?? 0) > FLAT);
  }

  drag(x: number, y: number, free: boolean): boolean {
    const p = this.press;
    if (!p) return false;
    if (!p.moved && Math.hypot(x - p.x, y - p.y) < START_PX) return true;
    p.moved = true;
    p.drag.move(this.point(x, y, p.type, free));
    return true;
  }

  drop(): boolean {
    const p = this.press;
    if (!p) return false;
    this.press = null;
    p.drag.drop(p.moved);
    if (!p.moved && this.name) this.ed.selectFrom3d("room", this.name);
    this.sync();
    return true;
  }

  yield(): boolean {
    const p = this.press;
    if (!p) return false;
    this.press = null;
    p.drag.cancel();
    this.sync();
    return true;
  }

  tap(x: number, y: number): boolean {
    this.pressedAt = performance.now();
    if (this.ed.houseTool) return false;
    const p = this.point(x, y, "", false);
    const [pin, name] = [this.pin, this.name];
    const [fv, plan] = [this.floorDrawn, this.plan];
    if (pin) p.hit = once(() => badgeOver(pin, this.finger && fv && plan ? hitAt(this.viewer, fv, plan, x, y) : null, this.before));
    else if (name) p.hit = () => ({ kind: "room", id: name, y: 0 });
    else if (this.finger && fv && plan) p.hit = once(() => fingerHit(this.viewer, fv, plan, x, y, this.ed._openingId));
    this.tools.some((t) => t.tap?.(this, p));
    return true;
  }

  /** A click on a device's badge, after its tap. True: a finger meant the door that the badge covers; it is chosen now (#929). */
  badge(device: string, x: number, y: number, type: string): boolean {
    const [fv, plan] = [this.floorDrawn, this.plan];
    if (type !== "touch" || this.ed.houseTool || this.ed._placing || !this.ed.isEditor || !fv || !plan) return false;
    // (a locked device's badge had no tap before its click)
    const hit = badgeOver(device, hitAt(this.viewer, fv, plan, x, y), this.pin === device && this.pressed ? this.before : this.ed._openingId);
    if (hit.kind !== "opening") return false;
    this.ed.selectFrom3d("opening", hit.id);
    return true;
  }

  /** The last press was a finger's: it covers more than one point (pick.ts fingerHit). */
  private finger = false;
  /** The door or window that was chosen when the last press went down. */
  private before: string | null = null;
  /** The device whose pin the last press went down on. */
  private pin: string | null = null;

  arrows(): boolean {
    return !this.ed.selectedFix;
  }

  /** An arrow key's way over the plan (keys.ts ARROWS) as it looks from here: Right goes to the right of the picture. */
  arrow([x, z]: readonly [number, number]): [number, number] {
    if (!this.ed.planHidden()) return [x, z];
    const m = this.viewer.camera.matrixWorld.elements;
    return turnArrow([x, z], [m[0], m[2]]);
  }

  ready(): void {
    for (const t of this.tools) t.frame?.(this);
    this.lifts.ready();
    this.marks.ready();
  }

  drawn(): void {
    this.labels.drawn();
  }

  ghost(box: Object3D): boolean {
    return this.lifts.ghost(box);
  }
}
