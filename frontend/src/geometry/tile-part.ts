// Tiles on a part of a wall (#927): their start and end count from the wall's first corner, so they change with it.

import type { WallTiles } from "../model.ts";

const mm = (v: number) => Math.round(v * 1000) / 1000;

/** The tiles with this start and end; a limit at the wall's own end (`length`) is none. Null where nothing is left of them. */
export function tilesAlong(tiles: WallTiles, start: number, end: number, length: number): WallTiles | null {
  const { start: _s, end: _e, ...t } = tiles;
  const [a, b] = [mm(Math.max(0, start)), mm(Math.min(length, end))];
  if (b - a < 0.01) return null;
  return { ...t, ...(a > 0 ? { start: a } : {}), ...(b < mm(length) ? { end: b } : {}) };
}

/** What a wall's tiles are on its piece between `from` and `to` (m along it), counted from the piece's own start. */
export function tilePart(tiles: WallTiles, from: number, to: number): WallTiles | null {
  return tilesAlong(tiles, (tiles.start ?? 0) - from, (tiles.end ?? to) - from, to - from);
}
