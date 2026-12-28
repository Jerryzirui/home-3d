// "Fits the room" in the furniture library (#912): is an item too large for this room, whatever stands in it already?
// Its footprint, turned by quarters, must fit somewhere between the room's walls, and it must not be higher than the
// floor. Every kind of outline works: an L, a slanted wall, a bay. Pure.

import type { Vec2 } from "./model.ts";

/** More corners than this (a round room) are thinned out: the rectangles grow with the square of their number. */
const MOST = 14;
const EPS = 0.005;

export interface RoomSpace {
  /** The largest free rectangles of the outline (m), each as [longer side, shorter side]. */
  spans: [number, number][];
  height: number;
}

const inside = (x: number, z: number, poly: readonly Vec2[]): boolean => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
};

/** Does the segment a-b run through the inside of the box? (Liang-Barsky) */
function crosses(a: Vec2, b: Vec2, x0: number, z0: number, x1: number, z1: number): boolean {
  let t0 = 0;
  let t1 = 1;
  const d = [b[0] - a[0], b[1] - a[1]];
  for (const [p, q] of [
    [-d[0], a[0] - x0],
    [d[0], x1 - a[0]],
    [-d[1], a[1] - z0],
    [d[1], z1 - a[1]],
  ]) {
    if (Math.abs(p) < 1e-9) {
      if (q <= 0) return false;
    } else if (p < 0) t0 = Math.max(t0, q / p);
    else t1 = Math.min(t1, q / p);
    if (t0 >= t1) return false;
  }
  return true;
}

function lines(values: number[]): number[] {
  const all = [...values].sort((a, b) => a - b).filter((v, i, s) => !i || v - s[i - 1] > EPS);
  return all.length <= MOST ? all : Array.from({ length: MOST }, (_, i) => all[Math.round((i * (all.length - 1)) / (MOST - 1))]);
}

/** What fits between the walls of a room; `wall`: how thick they are (half of it stands inside the outline). */
export function roomSpace(points: readonly Vec2[], height: number, wall = 0): RoomSpace {
  const spans: [number, number][] = [];
  if (points.length < 3) return { spans, height };
  // along the longest wall: furniture stands square to it
  let turn = 0;
  let longest = 0;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > longest + EPS) [longest, turn] = [l, Math.atan2(b[1] - a[1], b[0] - a[0])];
  });
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const poly = points.map(([x, z]): Vec2 => [x * c + z * s, z * c - x * s]);
  // a slanted wall meets the lines of the other corners between its ends
  const slanted = poly.some((a, i) => {
    const b = poly[(i + 1) % poly.length];
    return Math.abs(b[0] - a[0]) > EPS && Math.abs(b[1] - a[1]) > EPS;
  });
  const axis = (k: 0 | 1) => {
    const own = lines(poly.map((p) => p[k]));
    return slanted ? lines([...own, ...own.slice(1).flatMap((v, i) => [1, 2, 3].map((n) => own[i] + ((v - own[i]) * n) / 4))]) : own;
  };
  const [xs, zs] = [axis(0), axis(1)];
  for (let i = 0; i < xs.length; i++)
    for (let j = i + 1; j < xs.length; j++)
      for (let k = 0; k < zs.length; k++)
        for (let l = k + 1; l < zs.length; l++) {
          const [w, d] = [xs[j] - xs[i] - wall, zs[l] - zs[k] - wall];
          if (w <= 0 || d <= 0) continue;
          const span: [number, number] = w > d ? [w, d] : [d, w];
          if (spans.some((o) => o[0] >= span[0] - EPS && o[1] >= span[1] - EPS)) continue;
          if (!inside((xs[i] + xs[j]) / 2, (zs[k] + zs[l]) / 2, poly)) continue;
          if (poly.some((a, n) => crosses(a, poly[(n + 1) % poly.length], xs[i] + EPS, zs[k] + EPS, xs[j] - EPS, zs[l] - EPS))) continue;
          for (let n = spans.length - 1; n >= 0; n--) if (spans[n][0] <= span[0] + EPS && spans[n][1] <= span[1] + EPS) spans.splice(n, 1);
          spans.push(span);
        }
  return { spans, height };
}

/** Is there a place in the room as long, deep and high as the item (width, depth, height)? */
export function fitsSpace([w, d, h]: readonly [number, number, number], room: RoomSpace): boolean {
  const [long, short] = w > d ? [w, d] : [d, w];
  return h <= room.height + 0.01 && room.spans.some((s) => long <= s[0] + 0.01 && short <= s[1] + 0.01);
}
