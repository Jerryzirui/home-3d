// How far before the camera depth begins (#852). The nearer, the less it can tell apart far away: from 10 cm, right for a
// room, a phone held upright (its camera 70 m from the house) could not tell the lawn from the ground 2 cm under it,
// and both tore into stripes while the house turned.

/** Depth begins here in a room (m). */
export const NEAR_PLANE = 0.1;
/** From this far on (m) it moves away with the camera; nothing of a home stands that close to a camera out there. */
const FAR_FROM = 12;

/** Where depth begins for a camera `radius` m from what it looks at. */
export const nearPlane = (radius: number): number => Math.max(NEAR_PLANE, (radius - FAR_FROM) * 0.15);

/** What a material's depth is moved by: `factor` a pixel's slope each, `units` the smallest step the depth can tell. */
export interface DepthPull {
  polygonOffset: true;
  polygonOffsetFactor: number;
  polygonOffsetUnits: number;
}
export const pulled = (factor: number, units = factor): DepthPull => ({ polygonOffset: true, polygonOffsetFactor: factor, polygonOffsetUnits: units });

/**
 * The floor and what is painted on it (#869). The furniture (a rug with it) lies back by one pixel's slope, behind its own
 * edge lines (#417). While the floor did not, and its pattern, its shade and the light came forward by one to three,
 * they were drawn through a rug: seen from far or at a low angle one pixel of floor is deeper than a rug is thick.
 * With the same slope for all, only the real height counts; the paint comes before its floor by a few steps.
 */
export const FLOOR_DEPTH = { floor: pulled(1), pattern: pulled(1, -4), shadow: pulled(1, -5), glow: pulled(1, -6) } as const;
