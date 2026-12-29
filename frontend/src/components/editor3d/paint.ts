// Paint and tile walls, and lay floors in the 3D house (#913, #923): "Colours" opens a row of colours at the bottom of the picture. With one
// in hand a tap on a room (its floor or one of its walls) paints it, a long press paints every room of the floor. A drag
// turns the house as always. The colours are the ones of the room's own form (wall_color, wall_colors, floor_material,
// floor_color, wall_tiles).

import { html, nothing, render } from "lit";
import { colourField } from "../../colour-field-tag.ts";
import { colourReset } from "../../colour-reset.ts";
import type { I18nKey } from "../../i18n.ts";
import { FLOOR_MATERIALS, type Room, type WallTiles } from "../../model.ts";
import { packItem } from "../../packs.ts";
import { FLOOR_REAL } from "../../surface-materials.ts";
import { uiIcon } from "../../ui-icons.ts";
import { hasWallColours } from "../../viewer/palette.ts";
import { barIcon } from "../editor/item-bar-view.ts";
import { PART_HEIGHT, PLAIN_TILES, putTiles, setWallTiles } from "../editor/wall-tiles.ts";
import type { House } from "./house.ts";
import type { P3 } from "./marks.ts";
import { wallAt } from "./pick.ts";
import type { HouseTool, Point } from "./types.ts";

/** What is in hand: a wall colour (null: none of its own), a floor's material, a colour over the floor's material, or tiles. */
export type Paint = { wall: string | null } | { material: string } | { floor: string | null } | { tiles: WallTiles | null };
type Side = "walls" | "floor" | "tiles";

const WALLS: readonly (readonly [string, I18nKey])[] = [
  ["#f4f1ec", "paint_white"],
  ["#e6dccb", "wallpaint_cream"],
  ["#c9785a", "colour_preset_terracotta"],
  ["#8fa88a", "wallpaint_sage"],
  ["#54738f", "paint_blue"],
  ["#2b3a4e", "paint_dark_blue"],
  ["#dcb352", "wallpaint_yellow"],
];

/** Tiles to start with: other sizes and colours are in the room's own form. */
const TILES: readonly (readonly [Omit<WallTiles, "height">, I18nKey])[] = [
  [{ w: PLAIN_TILES.w, h: PLAIN_TILES.h, color: PLAIN_TILES.color, grout: PLAIN_TILES.grout }, "tiles_white_flat"],
  [{ w: 0.15, h: 0.15, color: "#f4f2ea", grout: "#c3bfb4" }, "tiles_white_square"],
  [{ w: 0.6, h: 0.3, color: "#a9a7a1", grout: "#7f7d78" }, "tiles_grey_large"],
  [{ w: 0.6, h: 0.3, color: "#d9ccb6", grout: "#b5a78f" }, "tiles_sand_large"],
  [{ w: 0.075, h: 0.15, color: "#6f9284", grout: "#d5d9d3" }, "tiles_green"],
  [{ w: 0.2, h: 0.1, color: "#2f3236", grout: "#8a8c8f" }, "tiles_black"],
];
/** A tile's picture on its button: its colour, its shape and its joints. */
const tilePicture = (t: Omit<WallTiles, "height">): string => {
  const k = 26 / Math.max(t.w, t.h);
  return `background:linear-gradient(${t.grout} 2px,transparent 2px) 0 5px/100% ${Math.max(7, t.h * k)}px,linear-gradient(90deg,${t.grout} 2px,transparent 2px) 6px 0/${Math.max(7, t.w * k)}px 100%,${t.color};border-color:${t.grout}`;
};

/** A little before the view's own long press (viewer/controls.ts HOLD_MS), which would open a device. */
const HOLD_MS = 480;
const SLACK_PX = 6;

/** Paints a whole room. False: it was like that already. Pure but for `room`. */
export function paintRoom(room: Room, p: Paint): boolean {
  const was = JSON.stringify([room.wall_color ?? null, room.wall_colors ?? null, room.floor_material, room.floor_color ?? null, room.wall_tiles ?? null]);
  if ("tiles" in p) putTiles(room, null, p.tiles);
  else if ("wall" in p) {
    if (p.wall) room.wall_color = p.wall;
    else delete room.wall_color;
    delete room.wall_colors;
  } else if ("material" in p) {
    // a new floor shows as it is, not under the colour of the old one
    room.floor_material = p.material;
    delete room.floor_color;
  } else if (p.floor) room.floor_color = p.floor;
  else delete room.floor_color;
  return was !== JSON.stringify([room.wall_color ?? null, room.wall_colors ?? null, room.floor_material, room.floor_color ?? null, room.wall_tiles ?? null]);
}

/** Where the paint goes: a room, and with "One wall" its wall. */
interface Target {
  roomId: string;
  edge: number | null;
}

interface State {
  on: boolean;
  side: Side;
  one: boolean;
  /** Tiles up to PART_HEIGHT only. */
  part: boolean;
  hand: Partial<Record<Side, Paint>>;
  at: Target | "all" | null;
  ui: HTMLElement | null;
  /** Takes back the listeners of the mouse over the picture. */
  off: (() => void) | null;
  hold: (() => void) | null;
}

const states = new WeakMap<House, State>();
const stateOf = (h: House): State => {
  let s = states.get(h);
  if (!s) states.set(h, (s = { on: false, side: "walls", one: false, part: false, hand: {}, at: null, ui: null, off: null, hold: null }));
  return s;
};

/** A shower, a glass screen: one paints the wall that shows through it. */
const isPane = (type: string) => type === "shower" || !!packItem(type)?.parts.some((q) => q.color === "glass" && q.h > 0.5 && !q.screen);

function target(h: House, x: number, y: number): Target | null {
  const { floorDrawn: fv, plan } = h;
  const s = stateOf(h);
  if (!fv || !plan) return null;
  // (through the glass of a shower to the wall behind it, #917)
  const wall = wallAt(h.viewer, fv, plan, x, y, (id) => isPane(plan.furniture.find((f) => f.id === id)?.type ?? ""));
  if (s.side !== "floor" && s.one) return wall && { roomId: wall.roomId, edge: wall.edge };
  if (wall) return { roomId: wall.roomId, edge: null };
  const at = h.floorPoint(x, y);
  const roomId = at && h.ed.roomAt(at);
  return roomId ? { roomId, edge: null } : null;
}

function apply(h: House, at: Target | "all"): void {
  const { ed } = h;
  const s = stateOf(h);
  const p = s.hand[s.side];
  const rooms = ed.floor?.rooms ?? [];
  if (!p) return;
  if (at !== "all" && at.edge !== null && "wall" in p) {
    const room = rooms.find((r) => r.id === at.roomId);
    if (room && (room.wall_colors?.[at.edge] ?? null) !== p.wall) ed.setWallColour(room, at.edge, p.wall);
    return;
  }
  if (at !== "all" && at.edge !== null && "tiles" in p) {
    const room = rooms.find((r) => r.id === at.roomId);
    const was = room?.wall_tiles?.[at.edge] ?? null;
    // other tiles go on the same part of the wall (#927)
    const next = p.tiles && { ...p.tiles, ...(was?.start ? { start: was.start } : {}), ...(was?.end != null ? { end: was.end } : {}) };
    if (room && JSON.stringify(was) !== JSON.stringify(next)) setWallTiles(ed, room, at.edge, next);
    return;
  }
  const meant = (r: Room) => at === "all" || r.id === at.roomId;
  if (!rooms.some((r) => meant(r) && paintRoom(structuredClone(r), p))) return;
  // the first colour of a home brings a look that shows colours, and the panel says so
  if (!hasWallColours(ed._doc) && !("material" in p)) ed._notice = s.side === "tiles" ? ed.t("own_colour_shown") : s.side === "walls" ? ed.t("wall_colors_shown") : ed.t("floor_colour_shown");
  ed.change((_, f) => f.rooms.filter(meant).forEach((r) => paintRoom(r, p)));
}

// ---------------------------------------------------------------- what shows

function mark(h: House): void {
  const { ed, plan } = h;
  const s = stateOf(h);
  const at = s.on ? s.at : null;
  const rooms = (plan?.rooms ?? []).filter((r) => r.points.length > 2 && at && (at === "all" || r.id === at.roomId));
  h.marks.clear("paint-");
  h.labels.clear("paint-");
  if (!plan || !at || !rooms.length) return;
  const walls = s.side !== "floor";
  if (at === "all") {
    rooms.forEach((r) => h.marks.set(`paint-${r.id}`, { points: r.points, width: 3 }));
    const all = rooms.flatMap((r) => r.points);
    const mid = (i: 0 | 1) => (Math.min(...all.map((p) => p[i])) + Math.max(...all.map((p) => p[i]))) / 2;
    return h.labels.text("paint-at", { at: [mid(0), 0.3, mid(1)], side: "on" }, ed.t(walls ? "wallpaint_all_walls" : "wallpaint_all_floors"));
  }
  const [room] = rooms;
  const name = { room: room.name || ed.t("room") };
  if (at.edge !== null) {
    const [a, b] = [room.points[at.edge], room.points[(at.edge + 1) % room.points.length]];
    if (!a || !b) return;
    const own = room.wall_heights?.[at.edge] ?? plan.height;
    const high = typeof own === "number" ? own : plan.height;
    const top = ed._wall3d === "cut" ? Math.min(high, plan.cut_height) : high;
    const pts: P3[] = [[a[0], 0.02, a[1]], [b[0], 0.02, b[1]], [b[0], top, b[1]], [a[0], top, a[1]]];
    h.marks.set("paint-at", { points: pts, width: 3 });
    return h.labels.text("paint-at", { at: [(a[0] + b[0]) / 2, top, (a[1] + b[1]) / 2] }, ed.t("wallpaint_at_wall", name));
  }
  h.marks.set("paint-at", { points: room.points, width: 3 });
  const mid = (i: 0 | 1) => (Math.min(...room.points.map((p) => p[i])) + Math.max(...room.points.map((p) => p[i]))) / 2;
  // over the room's own name, where the names are on
  h.labels.text("paint-at", { at: [mid(0), 0, mid(1)], side: ed._names3d ? "over" : "on", gap: 22 }, ed.t(walls ? "wallpaint_at_walls" : "wallpaint_at_floor", name));
}

function draw(h: House): void {
  const { ed } = h;
  const s = stateOf(h);
  if (!s.ui?.isConnected) {
    s.ui = document.createElement("div");
    s.ui.className = "fp3d-paint";
    s.ui.addEventListener("pointerdown", (e) => e.stopPropagation());
    h.layer.append(s.ui);
  }
  s.ui.toggleAttribute("data-on", s.on);
  const free = ed.isEditor && !ed._placing && !ed.houseTool && !!ed.floor?.rooms.length;
  if (!free) return void render(nothing, s.ui);
  if (!s.on) return void render(html`<button class="fp3d-paint-open" @click=${() => start(h)}>${barIcon("colour")} ${ed.t("wallpaint")}</button>`, s.ui);
  const walls = s.side !== "floor";
  const tiles = s.side === "tiles";
  const hand = s.hand[s.side];
  const take = (p: Paint) => {
    s.hand[s.side] = p;
    draw(h);
  };
  const go = (side: Side) => {
    s.side = side;
    s.at = null;
    draw(h);
    mark(h);
  };
  // the tiles in hand go on to the other height
  const part = () => {
    s.part = !s.part;
    if (hand && "tiles" in hand && hand.tiles) s.hand.tiles = { tiles: { ...hand.tiles, height: s.part ? PART_HEIGHT : null } };
    go("tiles");
  };
  const same = (p: Paint) => JSON.stringify(p) === JSON.stringify(hand);
  const high = (t: Omit<WallTiles, "height">): WallTiles => ({ height: s.part ? PART_HEIGHT : null, ...t });
  const swatches: [Paint, string, string][] = tiles
    ? TILES.map(([t, name]) => [{ tiles: high(t) }, tilePicture(t), ed.t(name)])
    : walls
    ? WALLS.map(([hex, name]) => [{ wall: hex }, `background:${hex}`, ed.t(name)])
    : FLOOR_MATERIALS.map((m) => [{ material: m }, `background:#${FLOOR_REAL[m].toString(16).padStart(6, "0")}`, ed.t(`mat_${m}` as I18nKey)]);
  const none: Paint = tiles ? { tiles: null } : walls ? { wall: null } : { floor: null };
  const own = hand && ("wall" in hand ? hand.wall : "floor" in hand ? hand.floor : null);
  const other = !!own && !swatches.some(([p]) => same(p));
  const undo = ed.t(tiles ? "wall_tiles_none" : "colour_reset");
  const name = !hand ? "" : same(none) ? undo : (swatches.find(([p]) => same(p))?.[2] ?? own ?? "");
  const wall = walls && s.one;
  const say = !hand ? ed.t(tiles ? (wall ? "tiles_pick_wall" : "tiles_pick") : wall ? "wallpaint_pick_wall" : "wallpaint_pick") : ed.t(wall ? "wallpaint_tap_wall" : "wallpaint_tap", { colour: name });
  render(
    html`<div class="fp3d-paint-bar" role="group" aria-label=${ed.t("wallpaint")}>
      <div class="fp3d-paint-say"><span role="status">${say}</span><button class="fp3d-paint-x" aria-label=${ed.t("close")} title=${ed.t("close")} @click=${() => stop(h)}>${uiIcon("x")}</button></div>
      <div class="fp3d-paint-rows"><div class="fp3d-paint-row">
        <button class="fp3d-paint-word" aria-pressed=${s.side === "walls"} @click=${() => go("walls")}>${ed.t("wallpaint_walls")}</button>
        <button class="fp3d-paint-word" aria-pressed=${tiles} @click=${() => go("tiles")}>${ed.t("wallpaint_tiles")}</button>
        <button class="fp3d-paint-word" aria-pressed=${!walls} @click=${() => go("floor")}>${ed.t("wallpaint_floor")}</button>
        ${walls ? html`<button class="fp3d-paint-word fp3d-paint-one" aria-pressed=${s.one} @click=${() => ((s.one = !s.one), go(s.side))}>${ed.t("wallpaint_one")}</button>` : nothing}
        ${tiles ? html`<button class="fp3d-paint-word fp3d-paint-one" aria-pressed=${s.part} title=${ed.t("tiles_part_hint")} @click=${part}>${ed.t("tiles_part")}</button>` : nothing}
      </div>
      <div class="fp3d-paint-row">
        ${swatches.map(([p, look, label]) => html`<button class="fp3d-paint-sw" style=${look} aria-label=${label} title=${label} aria-pressed=${same(p)} @click=${() => take(p)}></button>`)}
        <button class="fp3d-paint-sw fp3d-paint-none" aria-label=${undo} title=${undo} aria-pressed=${!!hand && same(none)} @click=${() => take(none)}>${uiIcon("undo")}</button>
        ${tiles ? nothing : html`<span class="fp3d-paint-other">${ed.t("wallpaint_other")}
          ${colourField({ value: other ? own : null, label: ed.t("wallpaint_other"), t: (k, v) => ed.t(k, v), onChange: (hex) => hex && take(walls ? { wall: hex } : { floor: hex }) })}${colourReset({ value: other ? own : null, fallback: null, label: ed.t("colour_reset"), onReset: () => take(none) })}</span>`}
      </div></div>
    </div>`,
    s.ui,
  );
}

// ---------------------------------------------------------------- in hand, and put down

function start(h: House): void {
  const s = stateOf(h);
  const { host } = h.viewer;
  if (h.ed._tool !== "select") h.ed.setTool("select");
  h.ed.selectFrom3d("room", null);
  s.on = true;
  s.at = null;
  // a mouse shows beforehand what a click paints
  let last: PointerEvent | null = null;
  const look = () => {
    const e = last;
    last = null;
    if (!e || !s.on) return;
    const r = host.getBoundingClientRect();
    const at = target(h, e.clientX - r.left, e.clientY - r.top);
    if (JSON.stringify(at) === JSON.stringify(s.at)) return;
    s.at = at;
    mark(h);
  };
  const over = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.buttons) return;
    if (!last) requestAnimationFrame(look);
    last = e;
  };
  host.addEventListener("pointermove", over);
  s.off = () => host.removeEventListener("pointermove", over);
  draw(h);
  mark(h);
}

function stop(h: House): void {
  const s = stateOf(h);
  s.on = false;
  s.at = null;
  s.off?.();
  s.hold?.();
  s.off = s.hold = null;
  draw(h);
  mark(h);
}

/** A press that stays where it is paints every room; a drag turns the house, a second finger zooms. */
function hold(h: House, x: number, y: number): void {
  const s = stateOf(h);
  s.hold?.();
  const { host } = h.viewer;
  const end = () => {
    clearTimeout(timer);
    for (const n of ["pointermove", "pointerup", "pointercancel", "pointerdown"]) window.removeEventListener(n, on as EventListener, true);
    s.hold = null;
  };
  const on = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    if (e.type !== "pointermove" || Math.hypot(e.clientX - r.left - x, e.clientY - r.top - y) > SLACK_PX) end();
  };
  const timer = setTimeout(() => {
    end();
    s.at = "all";
    apply(h, "all");
    mark(h);
    // the view lets go of the press: no tap and no long press of its own after it
    host.querySelector("canvas")?.dispatchEvent(new PointerEvent("pointercancel", { pointerId: lastPointer }));
  }, HOLD_MS);
  for (const n of ["pointermove", "pointerup", "pointercancel", "pointerdown"]) window.addEventListener(n, on as EventListener, true);
  s.hold = end;
}
let lastPointer = 1;
let watching = false;

function sync(h: House): void {
  if (!watching) {
    watching = true;
    window.addEventListener("pointerdown", (e) => (lastPointer = e.pointerId), true);
  }
  const { ed } = h;
  const s = stateOf(h);
  // something chosen, a card or another tool in hand: the colours are put away
  if (s.on && (!ed.isEditor || ed._tool !== "select" || ed._placing || ed.houseTool || ed._wallView || ed._furnitureId || ed._deviceId || ed._openingId || ed._roomId || ed._outdoorId || ed._wallId)) return stop(h);
  draw(h);
  mark(h);
}

export const paint: HouseTool = {
  id: "paint",
  css: `.fp3d-paint{position:absolute;z-index:3;left:10px;top:60px;pointer-events:none;color:var(--fp3d-text);font-size:14px}
.fp3d-paint button{pointer-events:auto;font:inherit;font-weight:600;color:inherit;cursor:pointer;touch-action:manipulation}
.fp3d-paint :focus-visible{outline:2px solid var(--fp3d-accent);outline-offset:2px}
.fp3d-paint-open{display:flex;align-items:center;gap:8px;min-height:40px;padding:0 14px 0 10px;border:1px solid var(--fp3d-line);border-radius:999px;background:var(--fp3d-chrome-solid);box-shadow:var(--fp3d-shadow)}
.fp3d-paint[data-on]{left:0;right:0;top:auto;bottom:12px;display:flex;justify-content:center;padding:0 8px}
.fp3d-paint-bar{pointer-events:auto;display:grid;gap:6px;box-sizing:border-box;max-width:100%;padding:6px 10px 10px;border:1px solid var(--fp3d-line);border-radius:14px;background:var(--fp3d-chrome-solid);box-shadow:var(--fp3d-shadow)}
.fp3d-paint-rows{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 12px}
.fp3d-paint-say{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--fp3d-muted)}
.fp3d-paint-x{display:grid;place-items:center;width:40px;height:36px;margin-right:-6px;border:0;background:none}
.fp3d-paint-row{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px}
.fp3d-paint-word{display:flex;align-items:center;gap:6px;flex:none;min-height:40px;box-sizing:border-box;padding:0 12px;border:1px solid transparent;border-radius:9px;background:none}
.fp3d-paint-word[aria-pressed=true]{background:color-mix(in srgb,var(--fp3d-accent) 20%,transparent);color:var(--fp3d-accent)}
.fp3d-paint-one{border-color:var(--fp3d-line)}
.fp3d-paint-other{display:flex;align-items:center;gap:6px;padding-left:4px;font-weight:600}
.fp3d-paint-sw{flex:none;display:grid;place-items:center;width:40px;height:40px;border:1px solid rgba(255,255,255,.3);border-radius:9px}
.fp3d-paint-sw[aria-pressed=true]{box-shadow:0 0 0 2px var(--fp3d-chrome-solid),0 0 0 4px var(--fp3d-accent)}
.fp3d-paint-none{background:none}
.fp3d-house:has(.fp3d-paint[data-on])~.fp3d-hint{display:none}
.fp3d-phone .fp3d-paint:not([data-on]){left:auto;right:12px;top:118px}
/* a phone with a door or window in hand: its handles have the room (its colours are in its own sheet) */
.fp3d-phone .fp3d-house:has(>.fp3d-house-label[data-label^="opening-"])>.fp3d-paint:not([data-on]){display:none}`,
  sync,
  press(h, p: Point) {
    if (!stateOf(h).on) return null;
    if (stateOf(h).hand[stateOf(h).side]) hold(h, p.x, p.y);
    return "view";
  },
  tap(h, p) {
    const s = stateOf(h);
    if (!s.on) return false;
    s.at = target(h, p.x, p.y);
    if (s.at) apply(h, s.at);
    mark(h);
    return true;
  },
  key(h, e) {
    if (e.key !== "Escape" || !stateOf(h).on) return false;
    stop(h);
    return true;
  },
};
