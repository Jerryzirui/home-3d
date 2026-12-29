// Tiles on the walls of a room (#923). The tiles are the wall's own triangles in the tiles' colour, cut at the height they
// reach; their joints are one more mesh per floor that lies on those triangles and draws the grid in the shader
// (tile-joints.ts). So a tiled
// wall costs no mesh per tile, stands beside windows and doors like the wall does, and is cut, folds and turns to glass with it.

import { Color } from "three";
import { pointInPolygon, type Room, type Vec2, type WallTiles } from "../model.ts";
import { type GeoBuffer, shade, sideLight } from "./geo.ts";
import { CHOSEN_MARK, hexColor, WALL_TINT } from "./palette.ts";

/** The tiles on wall `edge` of a room, null for none (or for sizes nothing can be laid with). */
export function tilesOf(room: Pick<Room, "wall_tiles">, edge: number): WallTiles | null {
  const t = room.wall_tiles?.[edge];
  return t && t.w >= 0.02 && t.h >= 0.02 && hexColor(t.color) !== null && hexColor(t.grout) !== null ? t : null;
}

interface Corner {
  p: number[];
  c: number[];
}

/** A point `t` (0 … 1) of the way from one corner to the other. */
const mix = (a: Corner, b: Corner, t: number): Corner => {
  const at = (u: number[], v: number[]) => u.map((x, i) => x + (v[i] - x) * t);
  return { p: at(a.p, b.p), c: at(a.c, b.c) };
};

/** The part of a flat polygon where `of` (its height, its place along the wall) is under (`k` 1) or over (-1) `limit`. */
function side(poly: Corner[], of: (v: Corner) => number, limit: number, k: 1 | -1): Corner[] {
  const out: Corner[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const [da, db] = [(limit - of(a)) * k, (limit - of(b)) * k];
    if (da >= 0) out.push(a);
    if (da * db < 0) out.push(mix(a, b, da / (da - db)));
  });
  return out.length >= 3 ? out : [];
}

/** Which tiled wall a side of a wall is: the room it faces, and its nearest edge that runs along that side. */
function tiledEdge(rooms: readonly Room[], x: number, z: number, nx: number, nz: number): { tiles: WallTiles; from: Vec2; along: Vec2 } | null {
  const p: Vec2 = [x + nx * 0.05, z + nz * 0.05];
  const room = rooms.find((r) => pointInPolygon(p, r.points));
  if (!room) return null;
  let best = -1;
  let least = 0.6;
  let along: Vec2 = [1, 0];
  room.points.forEach((a, i) => {
    const b = room.points[(i + 1) % room.points.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) return;
    const u: Vec2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    if (Math.abs(u[0] * nx + u[1] * nz) > 0.1) return;
    const t = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1];
    const d = Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]) + Math.max(0, -t, t - l);
    if (d < least) [best, least, along] = [i, d, u];
  });
  const tiles = best < 0 ? null : tilesOf(room, best);
  return tiles && { tiles, from: room.points[best], along };
}

/**
 * Lays the tiles on the sides of one wall: its triangles from `start` on, whose long sides run along `axis`. What lies
 * within the tiles' height and their part of the wall takes their colour (in every look, palette.ts CHOSEN_MARK) and is copied into `joints` for the grid; what is
 * beside or above stays as it is. A wall without tiles is left exactly as it was built.
 */
export function layTiles(buf: GeoBuffer, start: number, axis: Vec2, rooms: readonly Room[], joints: GeoBuffer): void {
  const end = buf.p.length / 9;
  for (let t = start; t < end; t++) {
    const tri: Corner[] = [0, 1, 2].map((k) => ({ p: buf.p.slice((t * 3 + k) * 3, (t * 3 + k) * 3 + 3), c: buf.c.slice((t * 3 + k) * 3, (t * 3 + k) * 3 + 3) }));
    const [a, b, c] = tri.map((v) => v.p);
    const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    const l = Math.hypot(n[0], n[1], n[2]);
    // the tops, the undersides, the ends and the insides of openings keep the wall's own colour
    if (l < 1e-9 || Math.abs(n[1]) > 0.1 * l || Math.abs(n[0] * axis[0] + n[2] * axis[1]) > 0.1 * l) continue;
    const [nx, nz] = [n[0] / l, n[2] / l];
    const at = tiledEdge(rooms, (a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3, nx, nz);
    if (!at) continue;
    const { tiles, from, along } = at;
    const top = tiles.height ?? Infinity;
    const bottom = tiles.from ?? 0;
    const first = tiles.start ?? 0;
    const last = tiles.end ?? Infinity;
    const height = (v: Corner) => v.p[1];
    const way = (v: Corner) => (v.p[0] - from[0]) * along[0] + (v.p[2] - from[1]) * along[1];
    const rest: Corner[][] = [];
    // cuts the wall's own part off what is left of the triangle. Without a limit nothing is cut: the tiles go as far as the wall does
    const cut = (poly: Corner[], of: (v: Corner) => number, limit: number, k: 1 | -1): Corner[] => {
      rest.push(side(poly, of, limit, k === 1 ? -1 : 1));
      return side(poly, of, limit, k);
    };
    let low = top < Infinity ? cut(tri, height, top, 1) : tri;
    if (bottom > 0) low = cut(low, height, bottom, -1);
    if (first > 0) low = cut(low, way, first, -1);
    if (last < Infinity) low = cut(low, way, last, 1);
    if (!low.length) continue;
    const fold = buf.f[t * 3];
    const light = sideLight(nx, nz);
    // the walls' own shade towards the floor (geo.ts pushPrism)
    const lit = (hex: string, y: number) => {
      const s = shade(hexColor(hex)!, (0.5 + 0.5 * Math.min(1, Math.max(0, y / 1.6))) * light);
      return [s.r, s.g, s.b].map((v) => v + CHOSEN_MARK * WALL_TINT);
    };
    const laid = low.map((v) => ({ p: v.p, c: lit(tiles.color, v.p[1]) }));
    const fans = [laid, ...rest].flatMap((poly) => Array.from({ length: Math.max(0, poly.length - 2) }, (_, i) => [poly[0], poly[i + 1], poly[i + 2]]));
    fans.forEach((f, i) => {
      if (i) return void buf.tri(f[0].p, f[1].p, f[2].p, colour(f[0].c), colour(f[1].c), colour(f[2].c), undefined, fold);
      // the first takes the triangle's own place: a wall's triangles stay together
      f.forEach((v, k) => {
        for (let j = 0; j < 3; j++) {
          buf.p[(t * 3 + k) * 3 + j] = v.p[j];
          buf.c[(t * 3 + k) * 3 + j] = v.c[j];
        }
      });
    });
    const uv = (v: Corner) => [way(v) - first, v.p[1] - bottom];
    const grout = low.map((v) => colour(lit(tiles.grout, v.p[1])));
    for (let i = 1; i + 1 < low.length; i++) joints.tri(low[0].p, low[i].p, low[i + 1].p, grout[0], grout[i], grout[i + 1], [low[0], low[i], low[i + 1]].flatMap(uv), fold, [tiles.w, tiles.h]);
  }
}

const colour = (c: number[]): Color => new Color().setRGB(c[0], c[1], c[2]);
