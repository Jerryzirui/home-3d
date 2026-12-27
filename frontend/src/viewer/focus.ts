// The open room is the subject of the picture (#806): it keeps its light and colour, all else becomes quiet: towards
// the colour of the dark (or, on a light look, of the haze) outside, without edge lines, lamps' glow or stickers. What
// stands between the camera and the room's floor is cut away along the line of sight.
//
// How: one small picture of the floor (`RoomField`, made when a room opens) holds for every spot how far it is from the
// open room with its walls (room-ground.ts), and from the walls in front of it; every material of the scene reads it at
// the end of its shader. No extra pass, no extra mesh, no material of its own per thing. The programs carry this only while a room is open: the house and floor views run as before.
// The second set is compiled ahead, in slices, once the view is at rest (viewer3d.ts), so the first room opens smoothly.

import { AdditiveBlending, CustomBlending, DataTexture, LinearFilter, MultiplyBlending, RGBAFormat, UnsignedByteType, Vector3, Vector4, Material, type Object3D } from "three";
import type { Vec2 } from "../model.ts";
import { frontDistance, groundDistance, type RoomGround } from "./room-ground.ts";

/** The distances the picture holds (metres): from this far inside to this far outside. */
const NEAREST = -0.3;
const RANGE = 1.2;
/** The picture's size (px each way) and how far it reaches around its rooms (metres): past it all is far. */
export const FIELD_PX = 192;
export const FIELD_MARGIN = 1;

export interface FieldBox {
  x0: number;
  z0: number;
  w: number;
  d: number;
}

/**
 * The part of the world the picture covers: the open room (while the light goes from one room to the next, both) and a
 * margin. Over the whole house one dot of it was as wide as a wall, and a corner came out as a stair (#831).
 */
export function fieldBox(rooms: readonly (readonly Vec2[])[]): FieldBox {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const r of rooms) for (const [x, z] of r) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  if (x0 > x1) return { x0: 0, z0: 0, w: 1, d: 1 };
  return { x0: x0 - FIELD_MARGIN, z0: z0 - FIELD_MARGIN, w: x1 - x0 + 2 * FIELD_MARGIN, d: z1 - z0 + 2 * FIELD_MARGIN };
}

/** Writes how far each dot of the picture is from something into channel `c` of `out` (four a dot); `at` says how far. */
export function roomField(at: (x: number, z: number) => number, box: FieldBox, out: Uint8Array, c: number, px = FIELD_PX): void {
  for (let j = 0, i = c; j < px; j++) {
    const z = box.z0 + ((j + 0.5) / px) * box.d;
    for (let k = 0; k < px; k++, i += 4) out[i] = Math.round(Math.min(1, Math.max(0, (at(box.x0 + ((k + 0.5) / px) * box.w, z) - NEAREST) / RANGE)) * 255);
  }
}

/** How quiet looks in a style: what the rest fades towards, how much of itself it keeps, how much of its colour. */
export interface QuietLook {
  haze: readonly [number, number, number];
  keep: number;
  colour: number;
  /** The open room's own light: 1 as it is, less lifts what lies in the dark of an unlit room. */
  lift: number;
  /** What the power flow keeps, where that is not the usual. */
  flow?: { keep: number; colour: number };
}

/** The numbers every material of a view shares. `on`: the programs carry the focus (they compile with it). */
export function makeFocusUniforms() {
  return {
    on: false,
    shared: {
      uFocus: { value: 0 },
      uFMap: { value: null as DataTexture | null },
      uFBox: { value: new Vector4(0, 0, 1, 1) },
      uFMix: { value: 0 },
      /** From where to where the room goes up, and how wide its edge is (metres). */
      uFY: { value: new Vector3(0, 3, 0.04) },
      uFCam: { value: new Vector3() },
      uFHaze: { value: new Vector3() },
      uFLook: { value: new Vector3(0.4, 0.5, 1) },
      /** What is left of the lines of the quiet part. */
      uFEdge: { value: 0.1 },
      /** 1: the room on its own, nothing else of the house is drawn. */
      uFOnly: { value: 0 },
    },
  };
}
export type FocusUniforms = ReturnType<typeof makeFocusUniforms>;

/** What a material adds to the picture: a surface or a see-through layer; light; shade; an edge line; a wall as glass. */
type Role = "solid" | "light" | "shade" | "line" | "pane";

function roleOf(m: Material): Role {
  if ((m as { isLineBasicMaterial?: boolean }).isLineBasicMaterial) return "line";
  if ((m.userData.fp3dFold as { role?: string } | undefined)?.role === "glass") return "pane";
  if (m.blending === MultiplyBlending) return "shade";
  return m.blending === AdditiveBlending || m.blending === CustomBlending ? "light" : "solid";
}

const VERT_DECL = "varying vec3 vFp3dF;\nvarying float vFp3dThing;\nvarying float vFp3dHung;\n#ifdef FP3D_FLOOR\nattribute float fold;\n#endif";
const VERT = `{
  vec4 fp3dFw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    fp3dFw = instanceMatrix * fp3dFw;
  #endif
  vFp3dF = (modelMatrix * fp3dFw).xyz;
  // furniture shares the walls' mesh (build.ts): it is no part of a wall it stands against
  #ifdef FP3D_WALL
    vFp3dThing = fold < -0.5 || fold > 63.5 ? 1.0 : 0.0;
  #endif
  vFp3dHung = FP3D_HUNG;
  // the lawn lies among the floors once more (outdoor.ts)
  #ifdef FP3D_FLOOR
    vFp3dHung = fract(fold);
  #endif
  // a lamp or a camera on a wall that is off (lamp-colors.ts) is a small device as well
  #ifdef FP3D_LAMP
    vFp3dHung = unlit > 1.5 ? 0.3125 : 0.0;
  #endif
}`;
/** What hangs flat on a wall says so in its fold value (HUNG in geo.ts), where the mesh has one. */
const HUNG = "fract(fold)";

const FRAG_DECL = `varying vec3 vFp3dF;
varying float vFp3dThing;
varying float vFp3dHung;
uniform float uFocus;
uniform sampler2D uFMap;
uniform vec4 uFBox;
uniform float uFMix;
uniform vec3 uFY;
uniform vec3 uFCam;
uniform vec3 uFHaze;
uniform vec3 uFLook;
uniform float uFEdge;
uniform float uFOnly;
// how far a spot of the ground is from the open room with its walls, and from those of its walls that stand in front of
// it (metres; negative in it); from one room to the next, and from one side of a room to the next, it glides
vec2 fp3dRoom(vec2 p) {
  vec4 t = texture2D(uFMap, (p - uFBox.xy) * uFBox.zw);
  return mix(t.rg, t.ba, uFMix) * ${RANGE.toFixed(1)} - ${(-NEAREST).toFixed(1)};
}`;

/** How far beyond the room's walls still counts as them (metres): the picture's own rounding. */
const EDGE = "0.012";
/** What lies on a wall in front goes with it: its edge lines, its light, its pane; a cupboard that touches it stays whole. */
const FRONT: Record<Role, string> = { solid: "-0.004", line: "0.05", light: "0.03", shade: "0.03", pane: "0.03" };

/**
 * What stands before the room goes: its own walls on the camera's side, whole walls down to a low kerb that shows where
 * they are, and of the rooms beside it whatever covers the room on the way from the eye.
 */
const cut = (role: Role): string => `float fp3dFront = ${FRONT[role]};
vec2 fp3dAt = fp3dRoom(vFp3dF.xz);
#ifdef FP3D_WALL
  // a cupboard of this room stands up to the middle of the wall: it stays whole; what comes further, from the room
  // beside, goes. A wall goes with its very faces, which lie a little inside the room at places (they stayed as thin
  // lines in the air)
  fp3dFront = vFp3dThing > 0.5 ? -9.0 : 0.05;
  // (half the wall, and the edge but for the 3 mm of the picture's own steps: a worktop beside ends on that very line)
  fp3dAt.x += 0.069 * step(0.5, vFp3dThing);
#endif
#ifdef FP3D_LAMP
  // the wide shade of a lamp close to the wall in the room beside reaches through it
  fp3dAt.x += 0.1;
  // a lamp that hangs in the open room, seen from above, hangs before what one looks at: every other dot of it goes
  // (a smoke alarm there is drawn faint by the glass, fold.ts)
  if (vFp3dF.y > uFY.x + 1.7 && uFCam.y > vFp3dF.y && uFocus > 0.5 && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5) discard;
#endif
// a picture or a mirror goes with the wall it hangs on: else its back hangs in the air
// (what closes the cut walls stays, room-caps.ts)
if (vFp3dHung > 0.2) fp3dFront = vFp3dHung > 0.4 ? -9.0 : vFp3dHung > 0.34 ? 0.5 : 0.2;
// a small device there is one to use: three of four dots of it go (its wall is glass: that draws it faint already)
if (vFp3dHung > 0.29 && vFp3dHung < 0.34) {
  fp3dFront = -9.0;${role === "pane" ? "" : `
  if (fp3dAt.y < 0.2 && uFocus > 0.5 && ${role === "line" ? "true" : "max(mod(floor(gl_FragCoord.x), 2.0), mod(floor(gl_FragCoord.y), 2.0)) > 0.5"}) discard;`}
}
float fp3dD = fp3dAt.x;
float fp3dKerb = uFY.x + 0.1;
float fp3dGrain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
if (fp3dD <= ${EDGE} && fp3dGrain < uFocus) {
  if (fp3dAt.y < fp3dFront${role === "line" ? "" : " && vFp3dF.y > fp3dKerb"}) discard;${role === "solid" || role === "line" ? `
  // a stair goes on up to the floor above, with the railing there: the open room ends where its walls end
  if (vFp3dF.y > uFY.y + 0.12 && uFCam.y > vFp3dF.y) discard;` : ""}
} else if (fp3dGrain < uFocus && fp3dAt.y < -0.15 && (vFp3dHung > 0.45 || vFp3dHung > 0.2 && vFp3dHung < 0.4)) {
  // what hangs on the far side of a wall that went goes too: a strip of it stayed above the kerb
  discard;
} else if (vFp3dF.y > fp3dKerb && fp3dGrain < uFocus) {
  if (uFOnly < 1.0) {
    // where the look goes on to the floor: does it pass the room on its way down, or end in it?
    vec2 fp3dWay = (vFp3dF.xz - uFCam.xz) * ((vFp3dF.y - fp3dKerb) / max(0.01, uFCam.y - vFp3dF.y));
    float fp3dStep = min(1.0, (fp3dD + 0.12) / max(0.01, length(fp3dWay)));
    if (min(fp3dRoom(vFp3dF.xz + fp3dWay * fp3dStep).x, fp3dRoom(vFp3dF.xz + fp3dWay).x) < 0.0) discard;
  }
}
// under the walls, seen from above through a wall that went, lies the lawn: it is no part of the room
float fp3dDeep = uFY.z < 0.1 && fp3dD > -0.29 ? 0.02 : 0.3;
// a lawn drawn level with the floor reaches in under the walls: a bright green strip along the room where one went
float fp3dUnder = uFY.z < 0.1 && vFp3dHung > 0.03 && vFp3dHung < 0.09 ? 1.0 : 0.0;
// what is seen through a hole in the room's own floor belongs to the picture: the stairs going down from a landing (#869)
float fp3dHole = 0.0;
if (fp3dUnder < 0.5 && vFp3dF.y < uFY.x - 0.02 && uFCam.y > uFY.x) {
  // (not what shows below a wall that went)
  vec2 fp3dSill = fp3dRoom(mix(uFCam.xz, vFp3dF.xz, (uFCam.y - uFY.x) / (uFCam.y - vFp3dF.y)));
  fp3dHole = step(fp3dSill.x, -0.02) * step(0.0, fp3dSill.y);
}
if ((fp3dD > ${EDGE} || vFp3dF.y < uFY.x - fp3dDeep || vFp3dF.y > uFY.y + 0.3) && fp3dHole < 0.5 && fp3dGrain < uFocus * uFOnly) discard;`;

/**
 * Where the quiet begins, and how far on it is full: at the outside of the room's walls. What the room beside has there
 * must not keep its own colour, or thin bright lines stand along that outside (#869): its walls meet it, its floor goes in
 * under it, and its light starts at the middle of the wall. (What closes the cut walls is the room's own, room-caps.ts.)
 */
const FROM: Record<Role, string> = { solid: "-0.004, 0.012", pane: "-0.004, 0.012", shade: "-0.004, 0.012", light: "-0.05, 0.015", line: `${EDGE}, 0.012` };
const quiet = (role: Role): string => `vec2 fp3dFrom = uFY.z > 0.1 || vFp3dHung > 0.4 ? vec2(${EDGE}, uFY.z) : ${role === "solid" ? `vFp3dF.y < uFY.x + 0.03 ? vec2(-0.02, 0.015) : ` : ""}vec2(${FROM[role]});
float fp3dQ = uFocus * (1.0 - fp3dHole) * max(max(fp3dUnder, smoothstep(fp3dFrom.x, fp3dFrom.x + fp3dFrom.y, fp3dD)), max(smoothstep(0.17 * fp3dDeep, fp3dDeep, uFY.x - vFp3dF.y), smoothstep(0.02, 0.3, vFp3dF.y - uFY.y)));`;

const SOLID = `vec3 fp3dC = gl_FragColor.rgb;
fp3dC = mix(uFHaze, mix(vec3(dot(fp3dC, vec3(0.299, 0.587, 0.114))), fp3dC, uFLook.y), uFLook.x);
float fp3dL = mix(uFLook.z, 1.0, smoothstep(0.25, 0.7, dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114))));
gl_FragColor.rgb = mix(pow(max(gl_FragColor.rgb, 0.0), vec3(mix(1.0, fp3dL, uFocus))), fp3dC, fp3dQ);`;
const END: Record<Role, string> = {
  solid: SOLID,
  pane: SOLID,
  // several lamps in one room add up to plain white: seen alone it needs less of it (by day least), and the floor keeps its colour
  light: "gl_FragColor.rgb *= (1.0 - mix(0.2, 0.6, uFHaze.r) * uFocus) * (1.0 - 0.9 * fp3dQ);",
  shade: "gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), fp3dQ);",
  line: "gl_FragColor.a *= mix(1.0, uFEdge, fp3dQ);",
};

/**
 * A door or a window goes with its wall as a whole (#869): its frame lies round the wall's faces, its sill, its handle
 * and an open leaf stand out into the room, and each of them stayed in the air by itself. So every part asks where the
 * opening sits in the wall (openings.ts), not where the part is.
 */
const HOME_VERT = "vFp3dHome = (modelMatrix * vec4(fp3dHome.x, 0.0, fp3dHome.y, 1.0)).xz;";
const HOME_CUT = "vec2 fp3dSeat = fp3dRoom(vFp3dHome);\nif (max(fp3dSeat.x, fp3dSeat.y) < 0.0 && fp3dGrain < uFocus) discard;";

/** Marks the material of the parts of doors and windows; their geometry says where each opening sits (`fp3dHome`). */
export function ofOpenings<T extends Material>(m: T): T {
  m.userData.fp3dOpening = true;
  return m;
}
/** (The realistic look draws a lit twin of the material.) */
const isOpening = (m: Material): boolean => !!((m.userData.fp3dBasic as Material | undefined) ?? m).userData.fp3dOpening;

/** Adds the focus to a compiled shader's text; false when it has none of three.js's usual places (a shader of its own). */
export function focusShader(shader: { vertexShader: string; fragmentShader: string }, role: Role, opening = false): boolean {
  if (shader.fragmentShader.includes("uFocus")) return true;
  const at = "#include <project_vertex>", end = "#include <colorspace_fragment>";
  if (!shader.vertexShader.includes(at) || !shader.fragmentShader.includes(end) || !shader.fragmentShader.includes("#include <common>")) return false;
  shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${VERT_DECL}${opening ? "\nattribute vec2 fp3dHome;\nvarying vec2 vFp3dHome;" : ""}`).replace(at, `${at}\n${VERT.replace("FP3D_HUNG", shader.vertexShader.includes("attribute float fold") ? HUNG : "0.0")}${opening ? `\n${HOME_VERT}` : ""}`);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${FRAG_DECL}${opening ? "\nvarying vec2 vFp3dHome;" : ""}`)
    .replace(/void main\s*\(\)\s*\{/, (main) => `${main}\n${cut(role)}${opening ? `\n${HOME_CUT}` : ""}`)
    .replace(end, `${end}\n{\n${quiet(role)}\n${END[role]}\n}`);
  return true;
}

const DRESSED = "fp3dFocus";

/** Every material under `root` can carry the focus from now on; the ones that can already are left alone. Hands them all back. */
export function dressFocus(root: Object3D, u: FocusUniforms): Set<Material> {
  const all = new Set<Material>();
  root.traverse((o) => {
    const m = (o as { material?: Material | Material[] }).material;
    for (const x of m ? (Array.isArray(m) ? m : [m]) : []) all.add(x);
  });
  for (const m of all) {
    if (m.userData[DRESSED]) continue;
    m.userData[DRESSED] = true;
    const before = m.onBeforeCompile;
    // three.js tells materials without a key of their own apart by the text of their patch: that stays the one from before
    const text = before.toString();
    const key = m.customProgramCacheKey === Material.prototype.customProgramCacheKey ? () => text : m.customProgramCacheKey;
    m.onBeforeCompile = function (shader, renderer) {
      before.call(m, shader, renderer);
      // the numbers belong to the material whichever program it runs: three.js keeps one list of them for both
      Object.assign(shader.uniforms, u.shared);
      if (u.on) focusShader(shader, roleOf(m), isOpening(m));
    };
    m.customProgramCacheKey = () => `${key.call(m)}${u.on ? `|focus-${roleOf(m)}${isOpening(m) ? "-opening" : ""}` : ""}`;
  }
  return all;
}

/** One room as the picture holds it: its ground, and which of its walls stand in front now. */
export interface FieldRoom {
  ground: RoomGround;
  front: number;
}

/** The picture of the open room: how it is shown now, and how it will be (the next room, or this one from another side). */
export class RoomField {
  readonly texture: DataTexture;
  private readonly data = new Uint8Array(FIELD_PX * FIELD_PX * 4).fill(255);
  /** What each half of the picture holds, and the part of the world both show. */
  private readonly held: [FieldRoom | null, FieldRoom | null] = [null, null];
  box: FieldBox = { x0: 0, z0: 0, w: 1, d: 1 };

  constructor() {
    this.texture = new DataTexture(this.data, FIELD_PX, FIELD_PX, RGBAFormat, UnsignedByteType);
    this.texture.magFilter = this.texture.minFilter = LinearFilter;
  }

  /** Both halves (`a` as shown now, `b` as it goes to); only what changed is worked out. */
  write(a: FieldRoom, b: FieldRoom): void {
    const box = fieldBox([...a.ground.parts, ...(b.ground === a.ground ? [] : b.ground.parts)]);
    if (box.x0 !== this.box.x0 || box.z0 !== this.box.z0 || box.w !== this.box.w || box.d !== this.box.d) {
      this.box = box;
      this.held[0] = this.held[1] = null;
    }
    const { data, held } = this;
    [a, b].forEach((r, half) => {
      const had = held[half], other = held[1 - half];
      const same = (x: FieldRoom | null) => x?.ground === r.ground;
      const copy = (c: number) => { for (let i = half * 2 + c, j = (1 - half) * 2 + c; i < data.length; i += 4, j += 4) data[i] = data[j]!; };
      if (same(had) && had!.front === r.front) return;
      if (!same(had)) {
        if (same(other)) copy(0);
        else roomField((x, z) => groundDistance(r.ground, x, z), box, data, half * 2);
      }
      if (same(other) && other!.front === r.front) copy(1);
      else roomField((x, z) => frontDistance(r.ground, r.front, x, z), box, data, half * 2 + 1);
      held[half] = { ...r };
      this.texture.needsUpdate = true;
    });
  }

  dispose(): void {
    this.texture.dispose();
  }
}

/** A colour of the screen ("#rrggbb") as the numbers a finished pixel has. */
export const screenColour = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
