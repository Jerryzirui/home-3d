// The editor's hands in the 3D house (#907): the few places where the viewer asks the editor first. Everything behind
// it (tools, marks, a thing that follows the pointer) is the editor's own lazy chunk, components/editor3d; without an
// editor the field is null and the view is as it was. Types only: nothing of this file is in the bundle.

import type { Object3D } from "three";

export interface EditHook {
  /**
   * A press with the first pointer (`type`: mouse, touch, pen; `device`: the pin it went down on). True: the hook takes
   * the drag; false: the view turns; undefined: not the hook's (the roof and energy tools have their own grab).
   */
  grab(x: number, y: number, type: string, device: string | null): boolean | undefined;
  /** The taken pointer moves. `free`: Alt or Shift is held. False: nothing of the hook's is held. */
  drag(x: number, y: number, free: boolean): boolean;
  drop(): boolean;
  /** A second finger came down: the drag goes back and the fingers move the view. */
  yield(): boolean;
  /** A click on a device's badge, at a point of the view: true when the editor took it for what lies under the badge. */
  badge(device: string, x: number, y: number, type: string): boolean;
  tap(x: number, y: number): boolean;
  /** The arrow keys turn the view (nothing is chosen that they would move). */
  arrows(): boolean;
  /** Before a frame is drawn (floors may have been built anew), and after it (the camera stands where it was drawn from). */
  ready(): void;
  drawn(): void;
  /** Puts the box round the chosen items where they are held; false: they stand where the plan has them. */
  ghost(box: Object3D): boolean;
}

/** How a pressed thing follows the pointer: its new place for a screen point, and metres per pixel there when seen almost level. */
export interface Carry {
  at(x: number, y: number): [number, number] | null;
  perPx: number | null;
}
