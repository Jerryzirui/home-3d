// How the edited floor stands in the half of the picture beside the plan (#907): as large as it can in what the fixed
// buttons leave free. For the rooms alone; the house view (viewer/fit.ts) takes the garden in. Pure.

import type { Angle, P3 } from "../../viewer/fit.ts";
import type { Box } from "./lay-out.ts";

/** The share of it the floor fills. */
const FILL = 0.92;

/** The free rectangle in which something `ratio` times as wide as high stands largest. */
export function freeBox(taken: readonly Box[], pic: { w: number; h: number }, ratio: number): Box {
  const cuts = (max: number, at: readonly number[]) => [...new Set([0, max, ...at.filter((v) => v > 0 && v < max)])].sort((a, b) => a - b);
  const xs = cuts(pic.w, taken.flatMap((b) => [b.x, b.x + b.w]));
  const ys = cuts(pic.h, taken.flatMap((b) => [b.y, b.y + b.h]));
  let best: Box = { x: 0, y: 0, ...pic };
  let most = 0;
  for (const x of xs)
    for (const y of ys)
      for (const x1 of xs)
        for (const y1 of ys) {
          const [w, h] = [x1 - x, y1 - y];
          // (of two that serve it as well, the larger)
          const size = Math.min(w / ratio, h) + w * h * 1e-6;
          if (w <= 0 || h <= 0 || size <= most) continue;
          if (taken.some((b) => b.x < x1 && b.x + b.w > x && b.y < y1 && b.y + b.h > y)) continue;
          [most, best] = [size, { x, y, w, h }];
        }
  return best;
}

/** The point to look at so that `p` stands at `spot` of the picture, seen from `angle` at `radius`. */
export function lookPast(p: P3, spot: { x: number; y: number }, angle: Angle & { radius: number }, fov: number, pic: { w: number; h: number }): P3 {
  const [st, ct, sp, cp] = [Math.sin(angle.theta), Math.cos(angle.theta), Math.sin(angle.phi), Math.cos(angle.phi)];
  const px = (angle.radius * 2 * Math.tan((fov * Math.PI) / 360)) / pic.h;
  const [dx, dy] = [(spot.x - pic.w / 2) * px, (spot.y - pic.h / 2) * px];
  return [p[0] - ct * dx - st * cp * dy, p[1] + sp * dy, p[2] + st * dx - ct * cp * dy];
}

/** Distance and point to look at so that `points` fill what is free of the picture, seen from `angle`. */
export function frameIn(points: readonly P3[], angle: Angle, fov: number, pic: { w: number; h: number }, taken: readonly Box[]): { radius: number; target: P3 } {
  const [st, ct, sp, cp] = [Math.sin(angle.theta), Math.cos(angle.theta), Math.sin(angle.phi), Math.cos(angle.phi)];
  // the camera's right, its up, and the way to it
  const axes: [P3, P3, P3] = [[ct, 0, -st], [-st * cp, sp, -ct * cp], [st * sp, cp, ct * sp]];
  const ps = points.map((p) => axes.map((v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2]));
  const span = (list: readonly number[]) => [Math.min(...list), Math.max(...list)];
  const [[x0, x1], [y0, y1], [z0, z1]] = [0, 1, 2].map((i) => span(ps.map((p) => p[i])));
  const free = freeBox(taken, pic, (x1 - x0) / Math.max(0.1, y1 - y0));
  const f = pic.h / 2 / Math.tan((fov * Math.PI) / 360);
  let [a, b, radius] = [(x0 + x1) / 2, (y0 + y1) / 2, (z1 - z0) * 2 + 4];
  const d = (z0 + z1) / 2;
  // what is near looks larger: a few rounds of "how does it stand, how much is it off"
  for (let i = 0; i < 24; i++) {
    const far = (p: number[]) => f / Math.max(0.05 * radius, d + radius - p[2]);
    const [l, r] = span(ps.map((p) => pic.w / 2 + (p[0] - a) * far(p)));
    const [t, u] = span(ps.map((p) => pic.h / 2 - (p[1] - b) * far(p)));
    a += (((l + r) / 2 - free.x - free.w / 2) * radius) / f;
    b -= (((t + u) / 2 - free.y - free.h / 2) * radius) / f;
    radius = Math.max(z1 - d + 0.5, radius * Math.max((r - l) / (free.w * FILL), (u - t) / (free.h * FILL)));
  }
  return { radius, target: [0, 1, 2].map((i) => a * axes[0][i] + b * axes[1][i] + d * axes[2][i]) as unknown as P3 };
}
