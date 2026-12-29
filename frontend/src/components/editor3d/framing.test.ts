import assert from "node:assert/strict";
import { test } from "node:test";
import { frameIn, freeBox, lookPast } from "./framing.ts";
import { whole } from "./labels.ts";

const PIC = { w: 420, h: 270 };
const TAKEN = [{ x: 10, y: 10, w: 225, h: 90 }, { x: 350, y: 10, w: 60, h: 44 }, { x: 12, y: 170, w: 44, h: 90 }];

test("the largest free part for the shape of the house", () => {
  const b = freeBox(TAKEN, PIC, 2);
  assert.ok(!TAKEN.some((t) => t.x < b.x + b.w && t.x + t.w > b.x && t.y < b.y + b.h && t.y + t.h > b.y));
  assert.deepEqual(b, { x: 56, y: 100, w: 364, h: 170 });
  assert.deepEqual(freeBox([], PIC, 2), { x: 0, y: 0, w: 420, h: 270 });
});

test("the floor stands inside the free part, and fills it", () => {
  const pts = [0, 12].flatMap((x) => [0, 8].flatMap((z) => [0, 1].map((y) => [x, y, z] as const)));
  const [theta, phi, fov] = [-0.6, 0.8, 38];
  const { radius, target: t } = frameIn(pts, { theta, phi }, fov, PIC, TAKEN);
  const [st, ct, sp, cp] = [Math.sin(theta), Math.cos(theta), Math.sin(phi), Math.cos(phi)];
  const f = PIC.h / 2 / Math.tan((fov * Math.PI) / 360);
  const seen = pts.map((p) => {
    const d = [p[0] - t[0], p[1] - t[1], p[2] - t[2]];
    const depth = radius - (d[0] * st * sp + d[1] * cp + d[2] * ct * sp);
    return [PIC.w / 2 + ((d[0] * ct - d[2] * st) * f) / depth, PIC.h / 2 - ((-d[0] * st * cp + d[1] * sp - d[2] * ct * cp) * f) / depth];
  });
  const b = freeBox(TAKEN, PIC, 2);
  for (const [x, y] of seen) assert.ok(x > b.x - 2 && x < b.x + b.w + 2 && y > b.y - 2 && y < b.y + b.h + 2, `${x},${y}`);
  const wide = Math.max(...seen.map((s) => s[0])) - Math.min(...seen.map((s) => s[0]));
  const high = Math.max(...seen.map((s) => s[1])) - Math.min(...seen.map((s) => s[1]));
  assert.ok(wide > b.w * 0.8 || high > b.h * 0.8, `${wide} x ${high}`);
});

test("a chosen thing stands where the sheet leaves room", () => {
  const [theta, phi, radius, fov] = [0.7, 0.9, 12, 38];
  const p = [14, 0.4, 11] as const;
  const t = lookPast(p, { x: 130, y: 70 }, { theta, phi, radius }, fov, PIC);
  const [st, ct, sp, cp] = [Math.sin(theta), Math.cos(theta), Math.sin(phi), Math.cos(phi)];
  const f = PIC.h / 2 / Math.tan((fov * Math.PI) / 360);
  const d = [p[0] - t[0], p[1] - t[1], p[2] - t[2]];
  const depth = radius - (d[0] * st * sp + d[1] * cp + d[2] * ct * sp);
  assert.ok(Math.abs(PIC.w / 2 + ((d[0] * ct - d[2] * st) * f) / depth - 130) < 1);
  assert.ok(Math.abs(PIC.h / 2 - ((-d[0] * st * cp + d[1] * sp - d[2] * ct * cp) * f) / depth - 70) < 1);
});

test("a room's name stays whole at the picture's edge", () => {
  assert.deepEqual(whole(150, 80, 300), { x: 110, dx: 0 });
  assert.deepEqual(whole(290, 80, 300), { x: 216, dx: -34 });
  assert.deepEqual(whole(10, 80, 300), { x: 4, dx: 34 });
});
