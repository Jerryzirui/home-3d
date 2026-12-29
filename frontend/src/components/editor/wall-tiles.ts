// Tiles on the walls of a room (#923), in the form of the room: for all its walls, and for one wall. The 3D house's
// "Colours" lays the same ones (editor3d/paint.ts).

import { html, nothing } from "lit";
import { edgeStartCorner } from "../../geometry/openings.ts";
import { tilesAlong } from "../../geometry/tile-part.ts";
import type { I18nKey } from "../../i18n.ts";
import type { Room, WallTiles } from "../../model.ts";
import { hasWallColours } from "../../viewer/palette.ts";
import type { Fp3dEditor } from "../editor.ts";

/** What a wall gets when it is tiled: white tiles laid flat, up to the ceiling. */
export const PLAIN_TILES: WallTiles = { height: null, w: 0.2, h: 0.1, color: "#f2f2ee", grout: "#a9aaa6" };
/** How high "part of the wall" begins (m). */
export const PART_HEIGHT = 1.2;

/** Puts tiles on one wall of a room (`edge`), or on every wall (null); no tiles takes them off. Pure but for `room`. */
export function putTiles(room: Room, edge: number | null, tiles: WallTiles | null): void {
  const n = room.points.length;
  const list = Array.from({ length: n }, (_, i) => (edge === null || edge === i ? tiles && { ...tiles } : (room.wall_tiles?.[i] ?? null)));
  if (list.some(Boolean)) room.wall_tiles = list;
  else delete room.wall_tiles;
}

/** The tiles every wall of the room has, null when they differ or there are none. */
export function sameTiles(room: Room): WallTiles | null {
  const [first] = room.wall_tiles ?? [];
  return first && room.points.every((_, i) => JSON.stringify(room.wall_tiles?.[i]) === JSON.stringify(first)) ? first : null;
}

/** One step of undo; the first tiles of a home bring a look that shows them, and the panel says so. */
export function setWallTiles(ed: Fp3dEditor, room: Room, edge: number | null, tiles: WallTiles | null): void {
  if (tiles && !hasWallColours(ed._doc)) ed._notice = ed.t("own_colour_shown");
  ed.change((_, f) => {
    const r = f.rooms.find((x) => x.id === room.id);
    if (r) putTiles(r, edge, tiles);
  });
}

/** A colour as the field takes it: null while it is the plain tiles' own, which then has nothing to reset. */
const own = (hex: string, plain: string) => (hex === plain ? null : hex);
const between = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The fields: none, the whole wall or part of it, and then the height, the size and the two colours. */
export function tileFields(ed: Fp3dEditor, room: Room, edge: number | null) {
  const now = edge === null ? sameTiles(room) : (room.wall_tiles?.[edge] ?? null);
  const set = (patch: Partial<WallTiles> | null) => {
    const next = patch && { ...(now ?? PLAIN_TILES), ...patch };
    // tiles that begin at the floor say nothing about it
    if (next && !next.from) delete next.from;
    setWallTiles(ed, room, edge, next);
  };
  // one wall: the part of it along the wall, from the corner a door's place counts from too
  const [a, b] = edge === null ? [] : [room.points[edge], room.points[(edge + 1) % room.points.length]];
  const long = a && b ? Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 1000) / 1000 : 0;
  const [first, last] = [now?.start ?? 0, Math.min(long, now?.end ?? long)];
  const along = (start: number, end: number) => {
    const next = tilesAlong(now!, start, end, long);
    if (next) setWallTiles(ed, room, edge, next);
  };
  const corner = edge === null ? "" : ed.t(`compass_${edgeStartCorner(room, edge, ed._doc.settings.north ?? 0)}` as I18nKey);
  const kind = !now ? "none" : now.height == null && !now.from ? "full" : "part";
  const from = now?.from ?? 0;
  const upTo = now?.height ?? ed.floor?.height ?? 2.5;
  // some walls have tiles, but not all the same ones
  const mixed = edge === null && !now && room.wall_tiles?.some(Boolean);
  const label = ed.t(edge === null ? "wall_tiles_all" : "wall_tiles_one");
  return html`<label class="fp3d-field fp3d-wide fp3d-wall-tiles" title=${ed.t("wall_tiles_hint")}
      ><span class="fp3d-field-label">${label}</span>
      <select
        ?disabled=${!ed.isEditor}
        @change=${(e: Event) => {
          const v = (e.target as HTMLSelectElement).value;
          if (v !== "mixed") set(v === "none" ? null : { height: v === "part" ? PART_HEIGHT : null, from: null });
        }}
      >
        ${mixed ? html`<option value="mixed" selected>${ed.t("wall_tiles_mixed")}</option>` : nothing}
        ${(["none", "full", "part"] as const).map((k) => html`<option value=${k} ?selected=${!mixed && k === kind}>${ed.t(`wall_tiles_${k}`)}</option>`)}
      </select></label
    >
    ${now
      ? html`<div class="fp3d-form fp3d-tile-fields">
          ${kind === "part"
            ? html`${ed.len(ed.t("wall_tiles_start"), from, (v) => set({ from: between(v, 0, upTo - 0.05) }), 0.05, 0)}
              ${ed.len(ed.t("wall_tiles_height"), upTo, (v) => set({ height: between(v, from + 0.05, 20) }), 0.05, 0.05)}`
            : nothing}
          ${edge !== null && long > 0.1
            ? html`${ed.len(ed.t("wall_tiles_along_start", { corner }), first, (v) => along(between(v, 0, last - 0.05), last), 0.05, 0)}
              ${ed.len(ed.t("wall_tiles_along_end", { corner }), last, (v) => along(first, between(v, first + 0.05, long)), 0.05, 0.05)}`
            : nothing}
          ${ed.len(ed.t("wall_tiles_w"), now.w, (v) => set({ w: between(v, 0.02, 3) }), 0.01, 0.02)} ${ed.len(ed.t("wall_tiles_h"), now.h, (v) => set({ h: between(v, 0.02, 3) }), 0.01, 0.02)}
          ${ed.wallColourRow(ed.t("wall_tiles_color"), own(now.color, PLAIN_TILES.color), (hex) => set({ color: hex ?? PLAIN_TILES.color }), PLAIN_TILES.color, "wall_tiles_hint")}
          ${ed.wallColourRow(ed.t("wall_tiles_grout"), own(now.grout, PLAIN_TILES.grout), (hex) => set({ grout: hex ?? PLAIN_TILES.grout }), PLAIN_TILES.grout, "wall_tiles_hint")}
        </div>`
      : nothing}`;
}
