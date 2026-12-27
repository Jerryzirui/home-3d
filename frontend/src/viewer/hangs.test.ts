import { test } from "node:test";
import assert from "node:assert/strict";
import type { Material } from "three";
import type { Floor, Furniture, Opening, Vec2 } from "../model.ts";
import { buildFloorGeometry } from "./build.ts";
import { makeFoldable } from "./fold.ts";
import { lampWall } from "./hangs.ts";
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
