// The colours the house is built with (#436, ported from NeonPlan 3D 3.1, MIT, (c) 2026 Mastershort): the neon ones,
// which every look and palette style recolours in the shader, or natural materials for the homely styles (wood floors,
// light walls, fabric and wood furniture, white window frames, a grey roof). Switching between them builds the house
// once; nothing is added per frame. Several views on a page share this module: each sets its own palette (and the
// light look, furniture.ts) before it models anything (viewer3d.ts `usePalette`).

import { hasDressedShell } from "../surface-materials.ts";

let natural = false;
let cutTop: number | null = null;
let tints = false;
let facade: number | null = null;
let frames: number | null = null;
let doors: number | null = null;

/** Every colour table: the object the models read, and its two sets of colours. */
const tables: { live: object; neon: object; nat: object }[] = [];

/** Natural materials on or off, with the colour of the cut wall tops (null: light like the walls). Whether anything changed. */
export function setNaturalPalette(on: boolean, top: number | null = null): boolean {
  const t = on ? top : null;
  const changed = on !== natural || t !== cutTop;
  natural = on;
  cutTop = t;
  // the tables take the colours in place: the models read plain properties (modelling reads them very often)
  if (changed) for (const tb of tables) Object.assign(tb.live, natural ? tb.nat : tb.neon);
  return changed;
}

export function naturalPalette(): boolean {
  return natural;
}

let trueColours = false;
let ownColours = false;

/**
 * Items' own role colours as they are (#602): in Realistic and the natural styles a placed item's colour for a role (a
 * kitchen's dark green fronts, a navy wardrobe) is built in with the wall colours' mark and shown as it is. High contrast
 * draws it lifted to full colour and keeps it only while it is bright and strong (#609). `items`: only the items' own
 * colours, as in Day (#877: its shader lifted them a second time, a cream rug was white with an orange edge); wood,
 * fabric and screens without one follow the look there. Whether anything changed.
 */
export function setTrueColours(on: boolean, items = on): boolean {
  const changed = on !== trueColours || items !== ownColours;
  trueColours = on;
  ownColours = items;
  return changed;
}

/** Items' own colours are built in as they are: Realistic, the natural styles and Day. */
export function ownColouring(): boolean {
  return ownColours;
}

/** Real colours all over: Realistic and the natural styles. */
export function trueColouring(): boolean {
  return trueColours;
}

/** Runs `make` in the palette of Neon, Day or Realistic, whatever the house is built in now, and puts that back (#912). */
export function inPaletteOf<T>(look: "neon" | "day" | "real", make: () => T): T {
  const was = [natural, cutTop, trueColours, ownColours] as const;
  setNaturalPalette(false, null);
  setTrueColours(look === "real", look !== "neon");
  try {
    return make();
  } finally {
    setNaturalPalette(was[0], was[1]);
    setTrueColours(was[2], was[3]);
  }
}

/** What the models are built from now: a part of every cache key of modelled pieces. */
export function paletteKey(): string {
  return (natural ? `nat${cutTop ?? ""}` : "") + (tints ? `w${facade ?? ""}` : "") + (frames === null ? "" : `f${frames}`) + (doors === null ? "" : `d${doors}`);
}

/**
 * The mark of a wall colour in the geometry (#437): its vertex colour is stored this much too high on each channel
 * (a colour never reaches it otherwise), the themed shader takes it off and lets the colour through as it is (the
 * styles and Realistic turn the neon colours grey otherwise; floors have their exact tints for this).
 */
export const WALL_TINT = 2;

/**
 * An own floor colour (#644) carries its material's structure in the mark: so many times WALL_TINT too high. 1: none of
 * the shader's (a pattern of its own lies on it, surface-fx.ts), 2 planks, 3 tile joints, 4 a fine grain. The shader reads
 * it back, so a dark colour does not turn planks into carpet.
 */
export const FLOOR_MARK = { own: 1, planks: 2, joints: 3, grain: 4 } as const;

/**
 * The mark of a sign (S5 of the style packs, #783): a warning's floor, a door's padlock. A palette or natural materials
 * show it exactly as it is, whatever the style says of signal colours, so no style can hide a leak or a jammed lock. The
 * four looks that ship map it as before. Counts on from FLOOR_MARK.
 */
export const SIGN_MARK = 5;

/** The mark of a lit lamp's shade in a colour of its own (#923): every look shows it as it is, undimmed; in Realistic it lights itself. */
export const LIT_MARK = 6;

/**
 * The mark of a colour someone chose for a door, a frame, tiles, a lamp's shade or a stair (#927): every look shows it, also
 * those that map all other colours to their own (High contrast fills, Neon). Where natural materials show it is an own
 * colour like any other.
 */
export const CHOSEN_MARK = 7;

/** A colour with the mark of a sign. */
export const signColor = <C extends { r: number; g: number; b: number; setRGB(r: number, g: number, b: number): C }>(c: C): C => c.setRGB(c.r + SIGN_MARK * WALL_TINT, c.g + SIGN_MARK * WALL_TINT, c.b + SIGN_MARK * WALL_TINT);

/** How many times WALL_TINT a stored red channel carries (0: no own colour); the shader's `own` in theme.ts. */
export const markOf = (r: number): number => Math.floor(r / WALL_TINT + 0.25);

/** "#rrggbb" as a colour number, null for anything else (a wall colour, the facade colour: #437). */
export function hexColor(hex: string | null | undefined): number | null {
  return typeof hex === "string" && /^#[0-9a-fA-F]{6}$/.test(hex) ? parseInt(hex.slice(1), 16) : null;
}

/** The parts of a building whose wall colours matter here (a Building, without importing it). */
interface Tinted {
  settings?: { facade_color?: string | null; frame_color?: string | null; door_color?: string | null; roof?: { material?: string | null; color?: string | null; sections?: { material?: string | null; color?: string | null }[] } | null };
  floors: { rooms: { floor_color?: string | null; wall_color?: string | null; wall_colors?: (string | null)[] | null; facades?: (string | null)[] | null; wall_tiles?: (object | null)[] | null }[]; openings?: { frame_color?: string | null; leaf_color?: string | null; leaf_color_out?: string | null }[]; walls?: { color?: string | null }[] }[];
}

/** Whether a building has a wall, floor or facade colour at all. */
export function hasWallColours(b: Tinted | null | undefined): boolean {
  // a roof covering or colour and a facade finish show the same way (#635)
  return !!b && (hasDressedShell(b) || hexColor(b.settings?.facade_color) !== null || hexColor(b.settings?.frame_color) !== null || hexColor(b.settings?.door_color) !== null || b.floors.some((f) => f.openings?.some((o) => [o.frame_color, o.leaf_color, o.leaf_color_out].some((c) => hexColor(c) !== null)) || f.rooms.some((r) => r.wall_tiles?.some(Boolean))) || b.floors.some((f) => f.rooms.some((r) => hexColor(r.wall_color) !== null || hexColor(r.floor_color) !== null || !!r.wall_colors?.some((c) => hexColor(c) !== null)) || !!f.walls?.some((w) => hexColor(w.color) !== null)));
}

/**
 * Wall colours on or off (#437): they are built into the walls only where they show (the Homely styles and Realistic;
 * Neon and the other looks keep their own wall colour), with the facade colour (null: the outer sides stay like the
 * walls). The frames' and the doors' colours are given for every look. Whether anything changed.
 */
export function setWallTints(on: boolean, facadeHex: string | null | undefined = null, frameHex: string | null | undefined = null, doorHex: string | null | undefined = null): boolean {
  const f = on ? hexColor(facadeHex) : null;
  // the frames and the doors keep their colour in every look (#927)
  const w = hexColor(frameHex);
  const d = hexColor(doorHex);
  const changed = on !== tints || f !== facade || w !== frames || d !== doors;
  tints = on;
  facade = f;
  frames = w;
  doors = d;
  return changed;
}

/** Wall colours are built into the walls now. */
export function wallTinting(): boolean {
  return tints;
}

/** The colour of the outer sides of the walls (null: like the walls). */
export function facadeColor(): number | null {
  return facade;
}

/** The house's colour of window and door frames (null: the style's own, #923). */
export function frameColor(): number | null {
  return frames;
}

/** The house's colour of the doors inside it (null: the style's own, #923). */
export function doorColor(): number | null {
  return doors;
}

/** The colour of cut wall tops in the natural palette (null = light, like the walls). */
export function cutTopColor(): number | null {
  return cutTop;
}

/**
 * A colour table that holds its natural twin's colours while natural materials are on (a getter in the twin is read
 * each time the palette changes).
 */
export function palette<T extends object>(neon: T, nat: T): T {
  const live = { ...neon };
  tables.push({ live, neon: { ...neon }, nat });
  if (natural) Object.assign(live, nat);
  return live;
}
