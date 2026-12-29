// Where the 3D view's colours end up in each look (#403): the neon colour of every colour role, and the shaders' mapping
// of a neon surface colour into a look, in plain TypeScript. viewer/theme.ts builds the shaders from these numbers and
// viewer/furniture.ts draws with the role colours; the editor shows a role's colour in the look without three.js.

import type { Theme } from "./themes.ts";

/** The neon colour of each role (and a lighter top for some), as the models are built; the looks map them in the shaders. */
export const ROLE_NEON = {
  body: 0x172238,
  bodyTop: 0x1d2b47,
  fabric: 0x1a2644,
  fabricTop: 0x22325a,
  cushion: 0x243661,
  wood: 0x19233c,
  woodTop: 0x202d4b,
  white: 0x1d2946,
  whiteTop: 0x26375e,
  // door and drawer fronts (#478): drawn like "white" until the placed item has a colour for them
  front: 0x1d2946,
  frontTop: 0x26375e,
  metal: 0x2a3a60,
  dark: 0x0b111f,
  glass: 0x1c3a52,
  plant: 0x12302e,
  plantTop: 0x1a4540,
  pot: 0x1d2640,
  accent: 0x2b8fb3,
  paint: 0x2a4a78,
};

/**
 * The role colours the homely styles build with (#436, from NeonPlan 3D 3.1, MIT, (c) 2026 Mastershort): light bodies,
 * blue-grey fabric, wood, white, metal, glass, green plants. Real colours: the styles' shader only shades them.
 */
export const ROLE_NATURAL: typeof ROLE_NEON = {
  body: 0xe8e3db,
  bodyTop: 0xf2efe9,
  fabric: 0x8e97a5,
  fabricTop: 0xa4acb9,
  cushion: 0xb4bbc5,
  wood: 0xa67a52,
  woodTop: 0xbd9067,
  white: 0xedebe7,
  whiteTop: 0xf8f7f4,
  front: 0xedebe7,
  frontTop: 0xf8f7f4,
  metal: 0x9da3ab,
  dark: 0x40454d,
  glass: 0xa9cfe0,
  plant: 0x4b8a49,
  plantTop: 0x66a861,
  pot: 0xcdbfae,
  accent: 0x2b8fb3,
  paint: 0x7f93ad,
};

/**
 * The roles that Realistic draws in real colours (#875, #890): wood is wood, fabric is fabric, painted furniture is white. From the navy they are built
 * with, its shader made a neutral grey. An item's own colour for the role stays over it.
 */
export const REAL_ROLES = ["wood", "fabric", "cushion", "white", "front", "body"] as const;

/** Whether Realistic shows this role in its natural colour. */
export const isRealRole = (role: string): role is (typeof REAL_ROLES)[number] => (REAL_ROLES as readonly string[]).includes(role);

/** Hex "#rrggbb" to 0–1 channels (black for anything else). */
const rgbOf = (h: string): [number, number, number] => {
  const n = parseInt(h.replace("#", ""), 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/**
 * A neon surface colour (0–1, linear as the shader sees it) in a palette style (#436): spread between the palette's dark
 * and light by its brightness (on a perceptual scale, so the dark neon tones still spread apart), with some of its
 * hue. The shader's mapping (viewer/theme.ts), before the style's light; signal colours stay when the style keeps them.
 */
export function paletteSurface(p: { dark: string; light: string; hue: number; lift: number; contrast: number }, c: [number, number, number], signal = true): [number, number, number] {
  if (signal && isSignal(c)) return c;
  const mx = Math.max(...c);
  const t = Math.min(1, Math.max(0, p.lift + Math.sqrt(Math.max(0, lumaOf(c))) * p.contrast * PALETTE_SPREAD));
  const dark = rgbOf(p.dark).map(srgbToLinear);
  const light = rgbOf(p.light).map(srgbToLinear);
  return dark.map((d, i) => {
    const g = d + (light[i] - d) * t;
    return g * (1 - p.hue) + g * (c[i] / Math.max(mx, 0.001)) * p.hue;
  }) as [number, number, number];
}

/** How far a palette's contrast spreads the neon brightness (its square root, 0–0.3 for the house's surfaces). */
export const PALETTE_SPREAD = 0.5;

const srgbToLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));

/** The Day look's surface mapping (#86). */
export const DAY = { base: 0.22, gain: 5.8, max: 0.97, hue: 0.12 };

/** A neon surface colour (0–1) in the Day look: the shader's mapping. */
export function daySurface(c: [number, number, number]): [number, number, number] {
  const mx = Math.max(...c);
  const l = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  const g = Math.min(DAY.max, Math.max(0, DAY.base + l * DAY.gain));
  return c.map((v) => g * (1 - DAY.hue) + g * (v / Math.max(mx, 0.001)) * DAY.hue) as [number, number, number];
}

/**
 * An own model in its file's colours (#652) in a dark look: toned down to the room's dim light, with a trace of its navy
 * so a black sofa keeps off the floor; the outlines stay the brightest. A dark
 * style's palette tones alike. `neonOwn` is the shader's mapping, for tests.
 */
export const NEON_OWN = { gain: 0.38, base: [0.008, 0.012, 0.024] } as const;

export function neonOwn(c: [number, number, number]): [number, number, number] {
  return c.map((v, k) => v * NEON_OWN.gain + NEON_OWN.base[k]) as [number, number, number];
}

/**
 * A colour someone chose (palette.ts CHOSEN_MARK) in a dark style (`darkLook`), #927: the whole colour alike, so its hue
 * stays, never lighter than chosen, and less of it the brighter it is: nothing shades it there, and a full white shone
 * among navy walls. A brighter colour stays the brighter one. `softChosen` is the shader's mapping (linear), for tests.
 */
export const CHOSEN_SOFT = { gain: 0.59, full: 0.35 };

export function softChosen(c: [number, number, number]): [number, number, number] {
  const t = Math.min(1, lumaOf(c) / CHOSEN_SOFT.full);
  const k = 1 + (CHOSEN_SOFT.gain - 1) * t * t * (3 - 2 * t);
  return c.map((v) => v * k) as [number, number, number];
}

/** A palette whose light end is darker than this (linear) makes a dark style: own colours are toned down in it. */
export const DARK_LIGHT = NEON_OWN.gain;
/** How the light end of a palette is weighed for that. */
export const LIGHT_WEIGHT = [0.45, 0.88, 0.17] as const;

/** Whether a style is dark, by its own values: neon's colours as built, or a palette with a dark light end. */
export function darkLook(s: DrawnStyle): boolean {
  if (s.natural) return false;
  if (!s.palette) return s.base === "neon";
  return rgbOf(s.palette.light).reduce((sum, v, i) => sum + srgbToLinear(v) * LIGHT_WEIGHT[i], 0) < DARK_LIGHT;
}

/** Neon's contrast lift (#88): surfaces brighter than the floors (walls, then items) are lifted a notch, floors and
 * slabs stay as built, signal colours and lines are left alone. `neonSurface` is the shader's mapping, for tests. */
export const NEON_LIFT = { from: 0.105, gain: 54, max: 0.4 };
export function neonSurface(c: [number, number, number]): [number, number, number] {
  const mx = Math.max(...c);
  const mn = Math.min(...c);
  const sat = mx > 0 ? (mx - mn) / mx : 0;
  if (mx > 0.45 && sat > 0.45) return c;
  const l = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  const k = 1 + Math.min(NEON_LIFT.max, Math.max(0, (l - NEON_LIFT.from) * NEON_LIFT.gain));
  return c.map((v) => v * k) as [number, number, number];
}

export const BLUEPRINT_FILL = { lo: [0.02, 0.06, 0.16], hi: [0.12, 0.28, 0.52] } as const;
const isSignal = (c: readonly number[]) => {
  const mx = Math.max(...c);
  const mn = Math.min(...c);
  return mx > 0.45 && (mx - mn) / mx > 0.45;
};
const lumaOf = (c: readonly number[]) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

/** A neon surface colour (0–1) in the High contrast look: the shader's mapping (signal colours stay). */
export function blueprintSurface(c: [number, number, number]): [number, number, number] {
  if (isSignal(c)) return c;
  const t = Math.min(1, Math.max(0, lumaOf(c) * 5));
  return BLUEPRINT_FILL.lo.map((lo, i) => lo + (BLUEPRINT_FILL.hi[i] - lo) * t) as [number, number, number];
}

/** A neon surface colour (0–1) in the Realistic look, off the floors: the shader's mapping (signal colours stay). */
export function realisticSurface(c: [number, number, number]): [number, number, number] {
  if (isSignal(c)) return c;
  const mx = Math.max(...c);
  const g = Math.min(0.86, Math.max(0, 0.3 + lumaOf(c) * 3.2));
  const base = [g, g * 0.97, g * 0.93];
  // a violet keeps its hue (#588): the navy cast is taken out of the neon colours only (all have green >= red)
  const violet = c[2] >= c[0] && c[0] > c[1];
  const hue = c.map((v, i) => v / Math.max(mx, 0.001) / (violet ? 1 : [0.21, 0.4, 1.0][i]));
  const hm = Math.max(...hue, 1e-9);
  return base.map((b, i) => b * 0.5 + b * (hue[i] / hm) * 0.5) as [number, number, number];
}

/**
 * A marked own colour (a wall colour, an item's own role colour: palette.ts WALL_TINT) in the Realistic look, before its
 * lights: a notch up, the whole colour alike and no further than its brightest channel allows, so it keeps its hue
 * (#614: a channel-wise clip turned a pale blue or a light grey with a tint white or off-hue). The shader's mapping, for
 * tests.
 */
export const OWN_LIFT = 1.3;

export function realisticOwn(c: [number, number, number]): [number, number, number] {
  const k = Math.min(OWN_LIFT, 1 / Math.max(...c, 0.001));
  return c.map((v) => v * k) as [number, number, number];
}

/** Where a surface colour ends up in a look (0–1 in and out), floors and lines aside: what the contrast tests hold to the standard. */
export function themedSurface(theme: Theme, c: [number, number, number]): [number, number, number] {
  if (theme === "day") return isSignal(c) ? c : daySurface(c);
  if (theme === "blueprint") return blueprintSurface(c);
  if (theme === "realistic") return realisticSurface(c);
  return neonSurface(c);
}

/** What of a style (looks.ts) decides how a surface ends up: its classic look, and natural materials or a palette over it. */
export interface DrawnStyle {
  base: Theme;
  natural?: boolean;
  palette?: { dark: string; light: string; hue: number; lift: number; contrast: number } | null;
  signal?: boolean;
}

/** A screen that is off, where a style shows real colours. */
export const SCREEN_OFF = "#101215";

/** Parts of the house itself that take a colour: how they are built in neon, and in natural materials. */
export const HOUSE_NEON = { wall: 0x131d31, frame: 0x1f3052, leaf: 0x1c2c4d, front: 0x111a30, garage: 0x1c2c4d };
export const HOUSE_NATURAL: typeof HOUSE_NEON = { wall: 0xf0ede8, frame: 0xf3f3f1, leaf: 0xdcd7cd, front: 0x464b53, garage: 0x9f9f9f };

const hexNum = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const linearToSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

/** A surface of the house as a style shows it, "#rrggbb", before its light and shade: the shader works on linear channels (#923). */
function drawn(neon: number, natural: number, style: DrawnStyle): string {
  if (style.natural) return hexNum(natural);
  const c = rgbOf(hexNum(neon)).map(srgbToLinear) as [number, number, number];
  const out = style.palette ? paletteSurface(style.palette, c, !!style.signal) : themedSurface(style.base, c);
  return `#${out.map((v) => Math.round(linearToSrgb(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, "0")).join("")}`;
}

/** A role's colour as the 3D view shows it in a look (#403), "#rrggbb": what an item part without a colour of its own has. */
export function roleInLook(role: string, look: Theme | DrawnStyle): string | null {
  const style = typeof look === "string" ? { base: look } : look;
  const neon = (ROLE_NEON as Record<string, number>)[role];
  if (neon === undefined) return null;
  const natural = ROLE_NATURAL[role as keyof typeof ROLE_NEON];
  return style.base === "realistic" && !style.palette && isRealRole(role) ? hexNum(natural) : drawn(neon, natural, style);
}

/** The colour of the walls, of window and door frames or of a door's leaf in a style, while nobody chose one (#923). */
export const houseInLook = (part: keyof typeof HOUSE_NEON, style: DrawnStyle): string => drawn(HOUSE_NEON[part], HOUSE_NATURAL[part], style);
