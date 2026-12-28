// The round handles of the 3D house (#908, #909): an arrow on a wall, on the sides of a door. They are labels that let the
// pointer through, so a press on one is a press on the picture: a second finger still zooms, and the tool that drew them
// asks here which one it was. The arrow points the way it pulls, from wherever one looks.

import type { House } from "./house.ts";
import type { P3 } from "./marks.ts";
import type { Point } from "./types.ts";

export interface Handle {
  key: string;
  at: P3;
  /** The way it pulls (a direction in the house). */
  way: P3;
  /** Stands clear of this handle: where the two would touch, it moves on along its way. */
  beside?: string;
  /** Its side of the room or its opening, from end to end: seen too short, the handle is left out. */
  span?: readonly [P3, P3];
}

/** How near two handles come (px), and how near a mouse and a finger have to hit. */
const CLEAR = 46;
const HIT = { mouse: 20, touch: 30 };

interface Spot {
  x: number;
  y: number;
}

/** Where the handles go in the picture and which are left out: the first ones first. `put` is House.screen. Pure. */
export function layHandles(list: readonly Handle[], put: (p: P3) => Spot | null): Map<string, Spot & { turn: number; dx: number; dy: number }> {
  const out = new Map<string, Spot & { turn: number; dx: number; dy: number }>();
  for (const h of list) {
    const p = put(h.at);
    const step = (k: number): P3 => [h.at[0] + h.way[0] * k, h.at[1] + h.way[1] * k, h.at[2] + h.way[2] * k];
    const [q, r] = [put(step(0.25)), put(step(-0.25))];
    if (!p || !q || !r) continue;
    const [vx, vy] = [q.x - r.x, q.y - r.y];
    const len = Math.hypot(vx, vy);
    // looked at from the end there is no way to pull it
    if (len < 4) continue;
    if (h.span) {
      const [a, b] = h.span.map(put);
      if (a && b && Math.hypot(a.x - b.x, a.y - b.y) < CLEAR * 0.8) continue;
    }
    let [dx, dy] = [0, 0];
    const by = h.beside ? out.get(h.beside) : undefined;
    if (by) {
      const gap = Math.hypot(p.x - by.x, p.y - by.y);
      if (gap < CLEAR) {
        // on its own side of the other one
        const side = (p.x - by.x) * vx + (p.y - by.y) * vy < 0 ? -1 : 1;
        [dx, dy] = [(side * vx * (CLEAR - gap)) / len, (side * vy * (CLEAR - gap)) / len];
      }
    } else if ([...out.values()].some((o) => Math.hypot(o.x - p.x, o.y - p.y) < CLEAR)) continue;
    out.set(h.key, { x: p.x + dx, y: p.y + dy, dx, dy, turn: (Math.atan2(vy, vx) * 180) / Math.PI });
  }
  return out;
}

/**
 * How far along the line from `o` in direction `d` (of length 1) the pointer is: where the line comes nearest to the ray
 * the pointer looks along. Null: it looks along the line itself. Pure.
 */
export function alongLine(ray: { origin: Vec; direction: Vec }, o: P3, d: P3): number | null {
  const { origin: e, direction: r } = ray;
  const w = [o[0] - e.x, o[1] - e.y, o[2] - e.z];
  const b = d[0] * r.x + d[1] * r.y + d[2] * r.z;
  if (1 - b * b < 0.01) return null;
  return (b * (w[0] * r.x + w[1] * r.y + w[2] * r.z) - (w[0] * d[0] + w[1] * d[1] + w[2] * d[2])) / (1 - b * b);
}
type Vec = { x: number; y: number; z: number };

export const HANDLE_CSS = `.fp3d-h3{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;box-sizing:border-box;background:var(--fp3d-chrome-solid);border:2px solid var(--fp3d-accent);color:var(--fp3d-accent);box-shadow:0 2px 10px #0008}
.fp3d-h3 svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.fp3d-h3[data-main],.fp3d-h3[data-hot]{background:var(--fp3d-accent);border-color:#fff;color:#06121f}
.fp3d-h3[data-over]{border-color:#fff}
.fp3d-h3[data-hot]{width:46px;height:46px;margin:-4px}
.fp3d-h3[data-off]{visibility:hidden}
.fp3d-h3[data-fixed]{border-color:var(--fp3d-muted,#8ea1bb);color:var(--fp3d-muted,#8ea1bb);background:var(--fp3d-chrome-solid)}
.fp3d-h3-hint{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);width:max-content;max-width:calc(100% - 24px);box-sizing:border-box;padding:8px 16px;border-radius:999px;background:var(--fp3d-chrome-solid);color:var(--fp3d-text);font-size:14px;font-weight:500;text-align:center;box-shadow:var(--fp3d-shadow)}`;

const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5"/></svg>';

export class Handles {
  private readonly h: House;
  private readonly prefix: string;
  private list: readonly Handle[] = [];
  private spots = new Map<string, Spot & { turn: number }>();
  private hot: string | null = null;
  private over: string | null = null;
  private readonly watch: MutationObserver;
  private hint: HTMLElement | null = null;

  constructor(h: House, prefix: string) {
    this.h = h;
    this.prefix = prefix;
    // the labels are placed after every frame: that is when the arrows turn with the view
    this.watch = new MutationObserver(() => this.turn());
    h.viewer.host.addEventListener("pointermove", (e) => this.hover(e));
  }

  /** Draws these handles (none: takes them away). `fixed`: locked, they only say so. */
  set(list: readonly Handle[], look: { hot?: string | null; main?: string; fixed?: boolean } = {}): void {
    const { labels } = this.h;
    for (const o of this.list) if (!list.some((n) => n.key === o.key)) labels.set(this.prefix + o.key, null);
    this.list = list;
    this.hot = look.hot ?? null;
    if (!list.length) {
      this.spots.clear();
      this.watch.disconnect();
      this.point(null);
    }
    for (const o of list) {
      const el = labels.set(this.prefix + o.key, { at: o.at, side: "on" });
      let dot = el.firstElementChild as HTMLElement | null;
      if (!dot) {
        dot = document.createElement("div");
        dot.className = "fp3d-h3";
        dot.innerHTML = ARROW;
        dot.toggleAttribute("data-off", true);
        el.append(dot);
        this.watch.observe(el, { attributes: true, attributeFilter: ["style"] });
      }
      dot.toggleAttribute("data-hot", o.key === this.hot);
      dot.toggleAttribute("data-main", o.key === look.main);
      dot.toggleAttribute("data-fixed", !!look.fixed);
    }
  }

  /** The handle under a press. */
  at(p: Pick<Point, "x" | "y" | "type">): string | null {
    let best: string | null = null;
    let d = p.type === "mouse" ? HIT.mouse : HIT.touch;
    for (const [key, s] of this.spots) {
      const far = Math.hypot(s.x - p.x, s.y - p.y);
      if (far < d) [best, d] = [key, far];
    }
    return best;
  }

  /** The line of words at the foot of the picture; null takes it away. */
  say(text: string | null): void {
    if (!text) {
      this.hint?.remove();
      this.hint = null;
      return;
    }
    if (!this.hint) {
      this.hint = document.createElement("div");
      this.hint.className = "fp3d-h3-hint";
      this.h.layer.append(this.hint);
    }
    if (this.hint.textContent !== text) this.hint.textContent = text;
  }

  private dot(key: string): HTMLElement | null {
    return this.h.layer.querySelector(`[data-label="${this.prefix}${key}"] > .fp3d-h3`);
  }

  private turn(): void {
    if (!this.list.length) return;
    this.spots = layHandles(this.list, (p) => this.h.screen(p));
    for (const o of this.list) {
      const dot = this.dot(o.key);
      const s = this.spots.get(o.key);
      if (!dot) continue;
      dot.toggleAttribute("data-off", !s);
      if (!s) continue;
      const { dx, dy } = s as Spot & { turn: number; dx: number; dy: number };
      dot.style.translate = `${Math.round(dx)}px ${Math.round(dy)}px`;
      (dot.firstElementChild as SVGElement).style.rotate = `${Math.round(s.turn)}deg`;
    }
  }

  private hover(e: PointerEvent): void {
    if (e.pointerType !== "mouse" || this.h.viewer.editHook !== this.h || (!this.list.length && !this.over)) return;
    const r = this.h.viewer.host.getBoundingClientRect();
    this.point(this.at({ x: e.clientX - r.left, y: e.clientY - r.top, type: "mouse" }));
  }

  private point(key: string | null): void {
    if (key === this.over) return;
    if (this.over) this.dot(this.over)?.toggleAttribute("data-over", false);
    this.over = key;
    if (key) this.dot(key)?.toggleAttribute("data-over", true);
    const canvas = this.h.viewer.host.querySelector("canvas");
    if (canvas) canvas.style.cursor = key ? "pointer" : "";
  }
}
