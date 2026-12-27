import assert from "node:assert/strict";
import { test } from "node:test";
import { Color } from "three";
import { ALWAYS, cutAbove, cutLinesAbove, FURN_OFFSET, GeoBuffer, LineBuffer, pushSlab, softHalo, UPSTAIRS_OFFSET } from "./geo.ts";

test("cutAbove marks triangles above the cut, splits those across it and leaves the rest alone", () => {
  const buf = new GeoBuffer();
  const c = new Color(0x404040);
  buf.tri([0, 0, 0], [1, 0, 0], [1, 0.5, 0], c); // below
  buf.tri([0, 2, 0], [1, 2, 0], [1, 2.5, 0], c); // above
  buf.tri([0, 0, 0], [1, 0, 0], [1, 2, 0], c); // one vertex above
  buf.tri([0, 2, 0], [1, 2, 0], [1, 0, 0], c); // two vertices above
  cutAbove(buf, 0, 1.2, FURN_OFFSET);
  const folds = (tri: number) => buf.f.slice(tri * 3, tri * 3 + 3);
  assert.deepEqual(folds(0), [ALWAYS, ALWAYS, ALWAYS]);
  assert.deepEqual(folds(1), [FURN_OFFSET, FURN_OFFSET, FURN_OFFSET]);
  // the two split triangles became three each: 4 + 2 + 2
  assert.equal(buf.count, 8);
  // every vertex of an upper piece lies at or above the cut, every vertex of a lower piece at or below
  for (let tri = 0; tri < buf.count; tri++) {
    const f = buf.f[tri * 3];
    for (let k = 0; k < 3; k++) {
      const y = buf.p[(tri * 3 + k) * 3 + 1];
      if (f === FURN_OFFSET) assert.ok(y >= 1.2 - 1e-9, `upper piece vertex at ${y}`);
      else assert.ok(y <= 1.2 + 1e-9, `lower piece vertex at ${y}`);
    }
  }
});

test("cutLinesAbove splits a vertical edge at the cut height", () => {
  const lines = new LineBuffer();
  lines.seg([0, 0, 0], [0, 2, 0]);
  lines.seg([0, 0, 0], [1, 0, 0]);
  cutLinesAbove(lines, 0, 1.2, FURN_OFFSET);
  assert.equal(lines.p.length / 6, 3);
  assert.deepEqual(lines.p.slice(0, 6), [0, 0, 0, 0, 1.2, 0]);
  assert.deepEqual(lines.f.slice(0, 4), [ALWAYS, ALWAYS, ALWAYS, ALWAYS]);
  assert.deepEqual(lines.p.slice(12, 18), [0, 1.2, 0, 0, 2, 0]);
  assert.deepEqual(lines.f.slice(4, 6), [FURN_OFFSET, FURN_OFFSET]);
});

test("pushSlab closes a polygon of either turn into a prism with every face looking out", () => {
  const volume = (buf: GeoBuffer) => {
    let v = 0;
    for (let i = 0; i < buf.p.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = buf.p.slice(i, i + 9);
      v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    }
    return v;
  };
  // an L-shaped plate (3 m2 of 1 m x 1 m cells, a concave outline) pushed up 0.5 m, then pushed along x, then along z
  const l: [number, number][] = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]];
  for (const pts of [l, [...l].reverse()]) {
    const up = new GeoBuffer();
    pushSlab(up, pts.map(([x, z]) => [x, 0, z]), [0, 0.5, 0], 0x808080, 0xa0a0a0);
    assert.ok(Math.abs(volume(up) - 1.5) < 1e-9, "pushed up");
    const along = new GeoBuffer();
    pushSlab(along, pts.map(([a, c]) => [0, c, a]), [0.5, 0, 0], 0x808080, 0xa0a0a0);
    assert.ok(Math.abs(volume(along) - 1.5) < 1e-9, "pushed along x");
    const back = new GeoBuffer();
    pushSlab(back, pts.map(([a, c]) => [a, c, 0]), [0, 0, -0.5], 0x808080, 0xa0a0a0);
    assert.ok(Math.abs(volume(back) - 1.5) < 1e-9, "pushed along -z");
  }
  // nothing to draw for a line or no length
  const none = new GeoBuffer();
  pushSlab(none, [[0, 0, 0], [1, 0, 0]], [0, 1, 0], 0x808080, 0x808080);
  pushSlab(none, [[0, 0, 0], [1, 0, 0], [0, 0, 1]], [0, 0, 0], 0x808080, 0x808080);
  assert.equal(none.count, 0);
});

test("a cut post is closed with one flat lid, in the colour asked for (#869)", () => {
  const buf = new GeoBuffer();
  const lid = new Color(0x112233);
  // a post of 10 x 10 cm, 3 m high: its four sides
  const white = new Color(0xffffff);
  const ring = [[0, 0], [0, 0.1], [0.1, 0.1], [0.1, 0]];
  ring.forEach(([x, z], i) => {
    const [u, w] = ring[(i + 1) % 4]!;
    buf.tri([x!, 0, z!], [u!, 0, w!], [u!, 3, w!], white);
    buf.tri([x!, 0, z!], [u!, 3, w!], [x!, 3, z!], white);
  });
  cutAbove(buf, 0, 2.5, UPSTAIRS_OFFSET, lid);
  let area = 0;
  for (let t = 0; t < buf.count; t++) {
    if (Math.abs(buf.c[t * 9]! - lid.r) > 1e-6 || Math.abs(buf.c[t * 9 + 2]! - lid.b) > 1e-6) continue;
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = buf.p.slice(t * 9, t * 9 + 9) as number[];
    assert.deepEqual([ay, by, cy], [2.5, 2.5, 2.5]);
    assert.notEqual(buf.f[t * 3], UPSTAIRS_OFFSET, "it stays with what is under it");
    const up = (bz! - az!) * (cx! - ax!) - (bx! - ax!) * (cz! - az!);
    assert.ok(up > 0, "one sees it from above");
    area += up / 2;
  }
  assert.ok(Math.abs(area - 0.01) < 1e-6, `${area}`);
});

test("the light round a screen fades evenly on all sides and has round corners (#869)", () => {
  const buf = new GeoBuffer();
  softHalo(buf, (x, y) => [x, y, 0], { x0: -1, x1: 1, y0: 0, y1: 1 }, 0.3, new Color(1, 1, 1));
  const far = (x: number, y: number) => Math.hypot(Math.max(0, Math.abs(x) - 1), Math.max(0, -y, y - 1));
  let edge = 0;
  for (let i = 0; i < buf.p.length; i += 3) {
    const d = far(buf.p[i]!, buf.p[i + 1]!);
    assert.ok(d < 0.3 + 1e-6, `nothing sticks out at the corners: ${d}`);
    if (d > 0.3 - 1e-6) {
      edge++;
      assert.equal(buf.c[i], 0, "dark where it ends: no edge");
    }
  }
  assert.ok(edge > 20);
});
