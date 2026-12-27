import { test } from "node:test";
import assert from "node:assert/strict";
import type { Material } from "three";
import type { Floor, Furniture, Opening, Vec2 } from "../model.ts";
import { buildFloorGeometry } from "./build.ts";
import { makeFoldable } from "./fold.ts";
import { lampWall } from "./hangs.ts";
import { frontDistance, frontWalls, wallsOf } from "./room-ground.ts";
import { FLAT, HUNG, HUNG_DEEP, HUNG_UP, HUNG_UP_SMALL, ON_WALL, ON_WALL_UP, SMALL } from "./geo.ts";

// Two rooms side by side, 4 m x 4 m each: the outer walls' inner faces lie on the lines, the wall between them is 12 cm.
const thing = (id: string, x: number, z: number, rotation: number, more: Partial<Furniture> = {}): Furniture => ({ id, type: "shelf", x, z, rotation, w: 0.6, d: 0.04, h: 0.8, mount_y: 1.2, ...more }) as Furniture;
const window: Opening = { id: "w", type: "window", room_id: "a", edge: 0, offset: 2.8, width: 1.2, height: 1.2, sill: 0.9, hinge: "left", swing: "in" } as unknown as Opening;
const floorOf = (furniture: Furniture[]): Floor => ({
  id: `f${furniture.map((f) => f.id).join("")}`, name: "", elevation: 0, height: 2.5, cut_height: 1.4,
  rooms: ([[[0, 0], [4, 0], [4, 4], [0, 4]], [[4, 0], [8, 0], [8, 4], [4, 4]]] as Vec2[][]).map((points, i) => ({ id: "ab"[i]!, name: "", points })),
  openings: [window], furniture, placements: [], outdoor: [], walls: [],
}) as unknown as Floor;
/** The fold kinds of an item's triangles, what is on top of them, and the direction its wall faces. */
function foldsOf(item: Furniture, others: Furniture[] = []) {
  const g = buildFloorGeometry(floorOf([...others, item]), 0.24, 0.12);
  const at = g.furnitureTris.find((t) => t.id === item.id)!;
  const f = Array.from(g.walls.getAttribute("fold").array.slice(at.start * 3, at.end * 3) as Float32Array);
  const v = f.map((x) => Math.floor(x));
  const kinds = [...new Set(v.map((x) => Math.floor(x / 16)))].sort((a, b) => a - b);
  const on = v.find((x) => x >= ON_WALL);
  return { kinds, top: f.length ? f[0]! - v[0]! : -1, faces: on === undefined ? undefined : g.buckets[on % 16], geo: g };
}

test("what hangs on a wall knows which wall: it goes with that one, whole or cut (#869)", () => {
  const picture = foldsOf(thing("p", 1, 0.02, 0));
  assert.deepEqual(picture.kinds, [ON_WALL / 16, ON_WALL_UP / 16], "the part above the cut height on its own");
  assert.equal(picture.top, HUNG);
  assert.ok(picture.faces && picture.faces[1] < -0.99, "the wall that looks up the plan");
  const cupboard = foldsOf(thing("c", 1, 0.175, 0, { d: 0.35 }));
  assert.equal(cupboard.top, HUNG_DEEP);
  assert.equal(cupboard.faces, undefined, "it stays, with the lamp under it");
  const left = foldsOf(thing("l", 0.02, 2, 270));
  assert.ok(left.faces && left.faces[0] < -0.99);
  // the wall between the rooms never turns to glass but in the editor
  assert.equal(foldsOf(thing("i", 3.92, 2, 90)).faces, null);
});

test("a small device is faint with its wall, a big one stays, and so does what is outside or at a window (#869)", () => {
  assert.equal(foldsOf(thing("t", 1, 0.015, 0, { w: 0.09, d: 0.03, h: 0.09, entity: "climate.a" })).top, SMALL);
  const tv = foldsOf(thing("tv", 1, 0.03, 0, { w: 1.2, d: 0.06, h: 0.7, entity: "media_player.a" }));
  assert.equal(tv.top, FLAT);
  assert.equal(tv.faces, undefined);
  assert.equal(foldsOf(thing("bell", 1, -0.255, 180, { w: 0.05, d: 0.03, h: 0.15, entity: "camera.a" })).faces, undefined, "its front is what one sees");
  assert.equal(foldsOf(thing("curtain", 2.8, 0.05, 0, { w: 1.4, d: 0.1, h: 1.4, mount_y: 0.8 })).faces, undefined, "the window's frame stays as well");
  assert.equal(foldsOf(thing("free", 2, 2, 0)).faces, undefined);
});

test("a small device at the ceiling is told from a bigger thing there, and from the same device lower down (#869)", () => {
  const puck = { w: 0.12, d: 0.12, h: 0.04, entity: "binary_sensor.smoke" };
  assert.equal(foldsOf(thing("up", 2, 2, 0, { ...puck, mount_y: 2.46 })).top, HUNG_UP_SMALL);
  assert.equal(foldsOf(thing("low", 2, 2, 0, { ...puck, mount_y: 0.7 })).top, 0);
  assert.equal(foldsOf(thing("wall", 1, 0.02, 0, { ...puck, d: 0.04, h: 0.12, mount_y: 2.38 })).top, SMALL, "on a wall just under the ceiling it goes with the wall");
  assert.equal(foldsOf(thing("big", 2, 2, 0, { ...puck, w: 0.6, d: 0.6, mount_y: 2.46 })).top, 0);
  assert.ok(HUNG_UP_SMALL > 0.155 && HUNG_UP_SMALL < 0.2 && HUNG_UP < 0.155);
});

test("what stands on a wall shelf goes with it (#869)", () => {
  const shelf = thing("s", 1, 0.075, 0, { w: 0.8, d: 0.15, h: 0.03, mount_y: 1.3 });
  const books = foldsOf(thing("b", 1.1, 0.075, 0, { w: 0.2, d: 0.14, h: 0.2, mount_y: 1.33 }), [shelf]);
  assert.ok(books.faces && books.faces[1] < -0.99);
});

test("a lamp or a camera on a wall of a room knows it, one on the outer face or in the middle has none (#869)", () => {
  const { geo } = foldsOf(thing("x", 1, 0.02, 0));
  assert.ok(geo.buckets[lampWall(geo, { x: 1, z: 0.05, rotation: 0, lamp: "wall" }, 1.8)]![1] < -0.99);
  assert.equal(lampWall(geo, { x: 1, z: -0.3, rotation: 180, lamp: "wall" }, 1.8), -1);
  assert.equal(lampWall(geo, { x: 2, z: 2, model: "camera_dome" }, 1.8), -1);
  assert.ok(lampWall(geo, { x: 1, z: 0.05, rotation: 0, model: "camera_dome" }, 1.8) >= 0);
  // a lamp on a table by the wall stays with its table
  assert.equal(lampWall(geo, { x: 1, z: 0.05, rotation: 0, lamp: "table" }, 0.5), -1);
});

test("the shader: gone with a wall of glass, faint when small or under the ceiling, all there in the editor (#869)", () => {
  const of = (role: "plain" | "solid" | "glass") => {
    const s = { uniforms: {}, vertexShader: "#include <common>\n#include <project_vertex>", fragmentShader: "#include <common>\n#include <color_fragment>" };
    makeFoldable({ userData: {} } as unknown as Material, { standing: { value: 0 }, glass: { value: 0 } }, role).onBeforeCompile(s as never, null as never);
    return s;
  };
  for (const role of ["plain", "solid", "glass"] as const) {
    const v = of(role).vertexShader;
    assert.match(v, /if \(uGlass < 65536\) \{\s+if \(fp3dHangs > 0\.09 && fp3dHangs < 0\.22\) \{\s+bool fp3dUnder = [^;]*\.y < cameraPosition\.y;\s+fp3dFaint = fp3dUnder && fp3dHangs < 0\.155;\s+fp3dGone = fp3dUnder && !fp3dFaint;/);
    assert.match(v, /fold > 95\.5 && \(\(uGlass >> int\(mod\(fold, 16\.0\)\)\) & 1\) == 1/);
    assert.match(v, /fp3dKind == 4 \|\| fp3dKind == 7 \? fp3dStanding/);
  }
  for (const role of ["plain", "solid"] as const) assert.match(of(role).vertexShader, /if \(fp3dGone \|\| fp3dFaint\) fp3dShow = false;/);
  assert.match(of("glass").vertexShader, /fp3dShow && \(fp3dFaint \|\| fp3dGlass && fp3dWall\)/);
  assert.match(of("glass").vertexShader, /else fp3dShow = fp3dFaint;/);
  assert.match(of("glass").vertexShader, /vFp3dFaint = !fp3dFaint \? 0\.0 : fp3dHangs < 0\.19 \? 0\.4 : 1\.0;/);
  assert.match(of("glass").fragmentShader, /varying float vFp3dFaint;/);
});

/** The ends of a floor's edge lines, two by two. */
const linesOf = (geo: ReturnType<typeof buildFloorGeometry>, from = 0, to = Infinity) => {
  const p = Array.from(geo.lines.getAttribute("position").array as Float32Array);
  return Array.from({ length: Math.min(to, p.length / 3) / 2 - from / 2 }, (_, i) => [p.slice((from / 2 + i) * 6, (from / 2 + i) * 6 + 3), p.slice((from / 2 + i) * 6 + 3, (from / 2 + i) * 6 + 6)] as const);
};

test("no line of a stair hangs in the air beside it: each lies on its steps or its rail (#873)", () => {
  const stair = { type: "stairs", w: 0.9, d: 3, h: 2.5, mount_y: 0 } as Partial<Furniture>;
  for (const more of [{}, { stair_open: true }, { stair_turn: "left" }, { stair_turn: "right" }, { stair_landing: 3 }, { stair_top: 0.8 }] as Partial<Furniture>[]) for (const rotation of [0, 90, 180, 270]) {
    const geo = buildFloorGeometry(floorOf([thing("st", 2, 2, rotation, { ...stair, ...more })]), 0.24, 0.12);
    const at = geo.furnitureTris.find((t) => t.id === "st")!;
    const p = geo.walls.getAttribute("position").array;
    const tris = Array.from({ length: at.end - at.start }, (_, t) => [0, 1, 2].map((k) => Array.from(p.slice((at.start + t) * 9 + k * 3, (at.start + t) * 9 + k * 3 + 3))));
    const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]!);
    const dot = (a: number[], b: number[]) => a.reduce((n, v, i) => n + v * b[i]!, 0);
    const cross = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
    /** Whether the point lies on a triangle, or 2 cm from it at most. */
    const on = (q: number[]) => tris.some(([a, b, c]) => {
      const n = cross(sub(b!, a!), sub(c!, a!));
      const l = Math.hypot(...n);
      if (l < 1e-9 || Math.abs(dot(sub(q, a!), n)) / l > 0.02) return false;
      return [[a, b], [b, c], [c, a]].every(([u, v]) => dot(cross(sub(v!, u!), sub(q, u!)), n) / l > -0.02 * Math.hypot(...sub(v!, u!)));
    });
    const lines = linesOf(geo, at.line![0], at.line![1]);
    assert.ok(lines.length > 10);
    for (const [a, b] of lines) for (const k of [0.25, 0.5, 0.75]) {
      const q = a.map((v, i) => v + (b[i]! - v) * k);
      assert.ok(on(q), `${JSON.stringify(more)} turned by ${rotation}: a line at ${q.map((v) => v.toFixed(2))}`);
    }
  }
});

test("the outline of a wall's sloped top goes with the wall, from all four sides (#873)", () => {
  const floor = floorOf([]);
  const slopes: [number, number][] = [[2.5, 1], [1, 2.5], [2.5, 1], [1, 2.5]];
  (floor.rooms[0] as { wall_slopes?: unknown }).wall_slopes = slopes;
  floor.openings = [];
  const geo = buildFloorGeometry(floor, 0.24, 0.12);
  const ground = { parts: [floor.rooms[0]!.points], walls: wallsOf("a", geo.walls2d) };
  const sloping = linesOf(geo).filter(([a, b]) => Math.abs(a[1]! - b[1]!) > 0.01 && Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!) > 0.05);
  assert.ok(sloping.length > 30);
  for (const camera of [[2, 9], [9, 2], [2, -5], [-5, 2], [9, 9], [-5, -5]] as Vec2[]) {
    const front = frontWalls(ground, ...camera);
    assert.ok(front);
    ground.walls.forEach((w, i) => {
      const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      const across = (q: readonly number[]) => (q[0]! - w.a[0]) * w.n[0] + (q[2]! - w.a[1]) * w.n[1];
      const along = (q: readonly number[]) => ((q[0]! - w.a[0]) * (w.b[0] - w.a[0]) + (q[2]! - w.a[1]) * (w.b[1] - w.a[1])) / len;
      const own = sloping.filter(([a, b]) => [a, b].every((q) => Math.abs(across(q) - w.out) < 0.001 || Math.abs(across(q) + w.inn) < 0.001) && Math.abs(along(a) - along(b)) > 0.05 && [a, b].every((q) => along(q) > 0.3 && along(q) < len - 0.3));
      assert.ok(own.length, "both faces have one");
      // (focus.ts lets a line go up to 5 cm before the wall)
      if (front & (1 << i)) for (const line of own) for (const q of line) assert.ok(frontDistance(ground, front, q[0]!, q[2]!) < 0.05, `seen from ${camera}`);
      else for (const line of own) for (const q of line) assert.ok(frontDistance(ground, front, q[0]!, q[2]!) > 0.05, `it stays, seen from ${camera}`);
    });
  }
});
