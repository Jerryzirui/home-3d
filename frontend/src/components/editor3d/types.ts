// The editor in the 3D house (#907). This folder is one lazy chunk of the editor (home-3d-editor-house-<hash>.js): the
// everyday view and the plan never load it.
//
//   house.ts    House: what every tool works with. Screen point -> floor point, wall face, thing under the pointer;
//               a point of the house -> screen; the parts below; who gets a press, a tap or a key.
//   live.ts     Live: a change of the draft while the pointer is down. One undo step, Escape and a second finger take it
//               back, nothing is modelled anew on the way.
//   lifts.ts    Lifts: the things that follow the pointer, taken out of the floor's merged meshes and moved as they are.
//   marks.ts    Marks: lines and filled shapes lying on a floor or standing on a wall.
//   labels.ts   Labels: HTML (a name, a bar of buttons) held at a point of the house.
//   tools.ts    the one place where the tools register; each tool is a file of its own.
//
// A tool is an object with only the functions it needs. The tools are asked in the order of tools.ts; the first one that
// takes a press, a tap or a key has it. Handles come before select and move, so a press on an arrow is not a press on
// what lies behind it.
//
// Coordinates: x and z are the plan's metres, y is metres above the floor the editor shows (ed.floor). Texts go through
// ed.t(), sizes through ed.m(), so units and languages follow the editor.

import type { Building, Floor, Vec2 } from "../../model.ts";
import type { House } from "./house.ts";

/** What lies under the pointer, the nearest thing first. `id` is the plan's id (a device: its entity). */
export interface Hit {
  kind: "furniture" | "opening" | "device" | "room";
  id: string;
  /** Height above the floor where it was hit (m). */
  y: number;
}

/** The side of a wall that looks at the pointer. */
export interface WallHit {
  roomId: string;
  /** The room's edge: from points[edge] to the next one. */
  edge: number;
  /** Metres along the edge from its start, and above the floor. */
  offset: number;
  y: number;
  /** The point in the plan. */
  at: Vec2;
}

/** A press, a move or a tap. What lies there is looked up only when a tool asks, and once. */
export interface Point {
  x: number;
  y: number;
  /** mouse, touch or pen. */
  type: string;
  /** Shift or Alt is held, or the snap switch is off: no snapping. */
  free: boolean;
  hit(): Hit | null;
  /** The same, and where that is a room only, a small item the pointer just missed: what a press or a tap takes. */
  near(): Hit | null;
  wall(): WallHit | null;
  /** The point on the floor, or at a height above it. */
  floor(y?: number): Vec2 | null;
}

/** What a tool does with a press it took. Moves come one per frame, once the pointer left its spot (5 px). */
export interface Drag {
  move(p: Point): void;
  /** Let go. `moved`: false after a plain press. */
  drop(moved: boolean): void;
  /** Escape, a second finger, another plan: everything as before the press. */
  cancel(): void;
}

export interface HouseTool {
  /** For the debugger and the tests. */
  id: string;
  /** Rules for what the tool puts into the labels layer; loaded with the tool. */
  css?: string;
  /** The selection, the plan or the tool in hand changed, or a drag began or ended: draw your marks and labels anew. */
  sync?(h: House): void;
  /** A press. Return what to do with the drag; null leaves it to the next tool, "view" lets it turn the house at once. */
  press?(h: House, p: Point): Drag | "view" | null;
  /** A tap (nothing was dragged). True: it is dealt with. */
  tap?(h: House, p: Point): boolean;
  /** A key while the 3D house has the editor. True: it is dealt with. */
  key?(h: House, e: KeyboardEvent): boolean;
  /** Before a frame: what depends on where the camera stands. */
  frame?(h: House): void;
  /** A live change took a step (`next`: the draft with it), or ended (null): a colour, a distance, a reason. */
  live?(h: House, step: LiveStep | null): void;
}

export interface LiveStep {
  /** The plan as it was at the press, and as it would be now. */
  base: Building;
  next: Building;
  floor: Floor;
  /** The furniture and devices that move, with what stands on them. */
  ids: readonly string[];
  /** Those in hand: the change was asked for them. */
  own: readonly string[];
}
