// Where the camera stands to show one place of the floor well (#914): not with a wall between them. Pure.

import type { Vec2 } from "../../model.ts";

/** The camera's angle from straight above (rad): so steep, a cut wall hides only what stands right behind it. */
export const SPOT_PHI = 0.5;
/** A cut wall nearer than this on the camera's side stands before the place (m). */
const BEFORE = 0.9;
const EIGHTH = Math.PI / 4;
/** The way it looks now first, then the smallest turn that helps. */
const TURNS = [0, 1, -1, 2, -2, 3, -3, 4];

const cross = (a: Vec2, b: Vec2, c: Vec2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const meets = (p: Vec2, q: Vec2, a: Vec2, b: Vec2) => cross(p, q, a) * cross(p, q, b) < 0 && cross(a, b, p) * cross(a, b, q) < 0;

/** The turn of the camera (rad, the viewer's theta) nearest to `theta` from which no wall stands before `at`. */
export function clearTheta(walls: readonly (readonly [Vec2, Vec2])[], at: Vec2, theta: number): number {
  for (const n of TURNS) {
    const t = theta + n * EIGHTH;
    const to: Vec2 = [at[0] + Math.sin(t) * BEFORE, at[1] + Math.cos(t) * BEFORE];
    if (!walls.some(([a, b]) => meets(at, to, a, b))) return t;
  }
  return theta;
}
