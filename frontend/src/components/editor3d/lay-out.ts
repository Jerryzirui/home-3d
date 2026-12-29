// Where the bar of a chosen item, its knob, the reason, the button for the free place, the angle and the distances go
// (#907): one place decides for all of them, so that they never cover each other or a button that is fixed at an edge of
// the picture, and stay off the item they belong to. Pure; labels.ts asks once a frame.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Spot {
  x: number;
  y: number;
}
export type Side = "over" | "under" | "on" | "right";

export interface Ask {
  /** Its point in the picture (px), and its size. */
  p: Spot;
  w: number;
  h: number;
  side: Side;
  gap: number;
  /** It cannot give way (the knob on its ring): the others keep off it. */
  fixed?: boolean;
  /** How far from its point it was in the last picture: it goes on there while that is about as good. */
  last?: Spot | null;
}

/** Between two labels, and to the edge of the picture (px). */
const APART = 6;
const EDGE = 8;

const cross = (a: Box, b: Box, by = 0) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + by) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + by);

export const meet = (a: Box, b: Box): boolean => cross(a, b) > 0;

/**
 * How far up or down (px) a room's name goes to lie on none of `marks` (devices, other names): as little as possible, no
 * further than its own height and a half; 0 when there is no such place. `last` stays while it is free.
 */
export function offMarks(name: Box, marks: readonly Box[], last = 0): number {
  const free = (dy: number) => !marks.some((m) => meet({ ...name, y: name.y + dy }, m));
  if (free(0)) return 0;
  if (last && free(last)) return last;
  const ways = marks.flatMap((m) => [m.y - APART / 2 - name.h - name.y, m.y + m.h + APART / 2 - name.y]);
  return ways.filter((dy) => Math.abs(dy) <= name.h * 1.5 && free(dy)).sort((a, b) => Math.abs(a) - Math.abs(b))[0] ?? 0;
}

/** A box beside a point, before anything else is looked at. */
export function beside({ p, w, h, side, gap }: Pick<Ask, "p" | "w" | "h" | "side" | "gap">): Spot {
  if (side === "right") return { x: p.x + gap, y: p.y - h / 2 };
  return { x: p.x - w / 2, y: side === "on" ? p.y - h / 2 : side === "under" ? p.y + gap : p.y - gap - h };
}

/**
 * A place for each, the first with the first right. `taken`: the fixed buttons over the picture; `about`: the item in
 * hand, which they rather leave in sight. One that finds nothing free goes where it covers least.
 */
export function layOut(asks: readonly Ask[], taken: readonly Box[], about: Box | null, pic: { w: number; h: number }): Spot[] {
  const hard: Box[] = [...taken, ...asks.filter((a) => a.fixed && a.w).map((a) => ({ ...beside(a), w: a.w, h: a.h }))];
  return asks.map((a) => {
    const want = beside(a);
    if (a.fixed || !a.w) return round(want);
    const { w, h } = a;
    const [right, low] = [Math.max(EDGE, pic.w - w - EDGE), Math.max(EDGE, pic.h - h - EDGE)];
    const inX = (x: number) => Math.min(Math.max(EDGE, x), right);
    const inY = (y: number) => Math.min(Math.max(EDGE, y), low);
    // over the item means over all of it, not only over its point
    if (about && a.side === "over") want.y = Math.min(want.y, about.y - a.gap - h);
    const cost = (x: number, y: number) => {
      const box = { x, y, w, h };
      let c = Math.hypot(x - want.x, y - want.y);
      if (about) c += cross(box, about) * (160 / (w * h) + 600 / (about.w * about.h + 1));
      for (const o of hard) {
        const over = cross(box, o, APART);
        if (over) c += 3000 + over;
      }
      return a.last && Math.hypot(x - a.p.x - a.last.x, y - a.p.y - a.last.y) < 1 ? c - 24 : c;
    };
    let best = { x: inX(want.x), y: inY(want.y) };
    let least = cost(best.x, best.y);
    if (least > 0.5) {
      const near = about ? [...hard, about] : hard;
      const xs = new Set([best.x, ...near.flatMap((o) => [inX(o.x - w - APART), inX(o.x + o.w + APART)])]);
      const ys = new Set([best.y, ...near.flatMap((o) => [inY(o.y - h - APART), inY(o.y + o.h + APART)])]);
      if (a.last) {
        xs.add(inX(a.p.x + a.last.x));
        ys.add(inY(a.p.y + a.last.y));
      }
      for (const x of xs)
        for (const y of ys) {
          if (Math.hypot(x - want.x, y - want.y) - 24 >= least) continue;
          const c = cost(x, y);
          if (c < least) [least, best] = [c, { x, y }];
        }
    }
    hard.push({ ...best, w, h });
    return round(best);
  });
}
const round = ({ x, y }: Spot): Spot => ({ x: Math.round(x), y: Math.round(y) });

/** The outline round points of the picture: the sides of the smallest convex shape. */
function outline(points: readonly Spot[]): Spot[] {
  const pts = [...points].sort((p, q) => p.x - q.x || p.y - q.y);
  const half = (list: readonly Spot[]) => {
    const out: Spot[] = [];
    for (const p of list) {
      for (let n = out.length; n > 1 && (out[n - 1].x - out[n - 2].x) * (p.y - out[n - 2].y) - (out[n - 1].y - out[n - 2].y) * (p.x - out[n - 2].x) <= 0; n--) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(pts), ...half(pts.reverse())];
}

/** How far (px) a point is from the shape round `points`; 0 inside it. */
export function awayFrom(p: Spot, points: readonly Spot[]): number {
  const o = outline(points);
  let least = Infinity;
  let inside = o.length > 2;
  o.forEach((a, i) => {
    const b = o[(i + 1) % o.length];
    const [ux, uy] = [b.x - a.x, b.y - a.y];
    if (ux * (p.y - a.y) - uy * (p.x - a.x) < 0) inside = false;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * ux + (p.y - a.y) * uy) / (ux * ux + uy * uy || 1)));
    least = Math.min(least, Math.hypot(p.x - a.x - ux * t, p.y - a.y - uy * t));
  });
  return inside ? 0 : least;
}

export interface Knob {
  /** How many times the ring's own radius, and how far (degrees) from the item's front. */
  grow: number;
  slide: number;
}
const GROW = [1, 1.2, 1.45, 1.75, 2.1, 2.6, 3.2];
const SLIDE = [0, 30, -30, 60, -60, 90, -90, 135, -135, 180];

/**
 * How large the ring is and where on it the knob sits: `need` px from the item, in the picture and off the fixed buttons,
 * before the item's front if that can be. `at`: the knob's point for a try; `last`: kept while it still serves.
 */
export function placeKnob(at: (k: Knob) => Spot | null, item: readonly Spot[], need: number, taken: readonly Box[], pic: { w: number; h: number }, last: Knob | null): Knob {
  const reach = 18;
  const bad = (k: Knob, least: number): number => {
    const p = at(k);
    if (!p) return Infinity;
    const box = { x: p.x - reach, y: p.y - reach, w: 2 * reach, h: 2 * reach };
    const out = box.x < 0 || box.y < 0 || box.x + box.w > pic.w || box.y + box.h > pic.h;
    return Math.max(0, least - awayFrom(p, item)) * 20 + (out ? 3000 : 0) + (taken.some((o) => cross(box, o) > 0) ? 1500 : 0);
  };
  if (last && bad(last, need - 6) === 0 && (last.slide === 0 || bad({ grow: last.grow, slide: 0 }, need) > 0)) {
    // (a ring that grew comes back when the item is larger in the picture again)
    const i = GROW.indexOf(last.grow);
    if (i <= 0 || bad({ ...last, grow: GROW[i - 1] }, need + 6) > 0) return last;
  }
  let best: Knob = { grow: 1, slide: 0 };
  let least = Infinity;
  for (const grow of GROW)
    for (const slide of SLIDE) {
      const cost = (grow - 1) * 80 + Math.abs(slide) * 1.5;
      if (cost >= least) continue;
      const c = cost + bad({ grow, slide }, need);
      if (c < least) [least, best] = [c, { grow, slide }];
    }
  return best;
}
