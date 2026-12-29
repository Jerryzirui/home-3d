// What hangs at a window as decoration (#920): a venetian blind or a pair of curtains without a cover entity, drawn
// inside the room at a fixed place. Its colour is its owner's in every look, as a chosen frame colour is.

import { Color } from "three";
import type { OpeningInfo } from "./build.ts";
import { ALWAYS, type GeoBuffer } from "./geo.ts";
import { keepOwn, ownPaint } from "./shaped-window.ts";

type Tf = (x: number, n: number, y: number) => number[];
/** openings.ts' box, split at the cut height. */
type Box = (x0: number, x1: number, n0: number, n1: number, y0: number, y1: number, side: Color, top: Color) => void;

const SLAT = 0.05;
const HEAD = 0.05;
/** How far a curtain hangs beside the opening, the pole above it, and the cloth in one fold. */
const BESIDE = 0.18;
const POLE = 0.12;
const FOLD = 0.13;

const tone = (hex: number, k: number): Color => ownPaint(new Color(hex).multiplyScalar(k));

/** `closed` 0 … 1, `hex` the colour of the slats or the cloth. */
export function windowDressing(buf: GeoBuffer, tf: Tf, box: Box, info: OpeningInfo, dressing: { kind: "venetian" | "curtains"; closed: number }, hex: number, cut: number, bucket: number): void {
  const { width: W, sill: S, top: T, faceRoom: face } = info;
  const closed = Math.min(1, Math.max(0, dressing.closed));
  const quad = (a: [number, number, number], b: [number, number, number], y: number, col: Color, fold: number) => {
    const from = buf.c.length;
    const [p, q, r, t] = [tf(...a), tf(...b), tf(b[0], b[1], y), tf(a[0], a[1], y)];
    buf.tri(p, q, r, col, col, col, undefined, fold);
    buf.tri(p, r, t, col, col, col, undefined, fold);
    keepOwn(buf, from, col);
  };
  if (dressing.kind === "venetian") {
    const [body, light, dark] = [tone(hex, 0.92), tone(hex, 1), tone(hex, 0.7)];
    const n = face + 0.035;
    const bottom = T - closed * (T - S);
    box(-0.02, W + 0.02, face, face + 0.065, T, T + HEAD, body, light);
    // drawn up, the slats lie in a pack under the head; lowered, they stand level half way and shut at the bottom
    if (closed < 0.02) return box(-0.01, W + 0.01, face + 0.01, face + 0.06, T - 0.09, T, body, light);
    const turn = closed > 0.98 ? 1.25 : 0.45;
    const [dn, dy] = [(Math.cos(turn) * SLAT) / 2, (Math.sin(turn) * SLAT) / 2];
    const pitch = SLAT * 0.86;
    for (let y = T - pitch / 2, k = 0; y > bottom + 0.03; y -= pitch, k++) {
      const col = k % 2 ? light : body;
      const from = buf.c.length;
      const fold = y <= cut + 1e-6 ? ALWAYS : bucket;
      const p = [tf(-0.01, n + dn, y - dy), tf(W + 0.01, n + dn, y - dy), tf(W + 0.01, n - dn, y + dy), tf(-0.01, n - dn, y + dy)];
      buf.tri(p[0], p[1], p[2], col, col, dark, undefined, fold);
      buf.tri(p[0], p[2], p[3], col, dark, dark, undefined, fold);
      keepOwn(buf, from, col);
    }
    // the ladder tapes that carry the slats, and the bottom rail
    const tapes = W > 1.5 ? [0.12, W / 2, W - 0.12] : [0.12, W - 0.12];
    for (const x of tapes) box(x - 0.006, x + 0.006, n + dn, n + dn + 0.003, bottom + 0.02, T, dark, dark);
    return box(-0.01, W + 0.01, n - 0.02, n + 0.02, bottom, bottom + 0.022, body, light);
  }
  // curtains: a pole over the window and a cloth from each side, to the floor, or to just under a sill at sitting height
  const y1 = T + POLE;
  const y0 = S > 0.6 ? S - 0.15 : 0.02;
  const [metal, metalTop] = [ownPaint(new Color(0x6b6660)), ownPaint(new Color(0x8b857d))];
  // clear of the window board, which stands 7 cm into the room
  const n = face + 0.125;
  box(-BESIDE - 0.06, W + BESIDE + 0.06, n - 0.012, n + 0.012, y1, y1 + 0.024, metal, metalTop);
  for (const x of [-BESIDE - 0.09, W + BESIDE + 0.06]) box(x, x + 0.03, n - 0.022, n + 0.022, y1 - 0.01, y1 + 0.034, metal, metalTop);
  for (const x of [-BESIDE + 0.02, W + BESIDE - 0.035]) box(x, x + 0.015, face, n, y1 + 0.004, y1 + 0.018, metal, metalTop);
  const full = W / 2 + BESIDE;
  // the same cloth in as many folds, pushed together at the side when open
  const folds = Math.max(3, Math.round(full / FOLD));
  const packed = Math.min(full, folds * 0.05);
  const wide = packed + (full - packed) * closed;
  const deep = 0.022 + 0.026 * (1 - closed);
  const tones = [tone(hex, 1), tone(hex, 0.8)];
  for (const s of [0, 1]) {
    const at = (k: number): [number, number] => {
      const u = -BESIDE + (wide * k) / (folds * 2);
      return [s ? W - u : u, n + (k % 2 ? deep : -deep)];
    };
    for (let k = 0; k < folds * 2; k++) {
      const [a, b] = [at(k), at(k + 1)];
      const col = tones[(k + s) % 2];
      const part = (lo: number, hi: number, fold: number) => quad([a[0], a[1], lo], [b[0], b[1], lo], hi, col, fold);
      if (y1 <= cut + 1e-6) part(y0, y1, ALWAYS);
      else if (y0 >= cut - 1e-6) part(y0, y1, bucket);
      else {
        part(y0, cut, ALWAYS);
        part(cut, y1, bucket);
      }
    }
  }
}
