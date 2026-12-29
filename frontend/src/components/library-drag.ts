// A card pulled out of the furniture library (#912): with a mouse at once, with a finger across the way the list
// scrolls (out of a column sideways, out of a phone's row upwards), so the list keeps its scrolling. A finger that rests on a card takes it any way. The library shows
// the picture at the pointer and says where it is; who has the place (the plan: editor/furniture.ts, the 3D house:
// editor3d/library.ts) takes it with preventDefault() and shows the thing itself, then the picture steps aside.

export interface CardMove {
  type: string;
  mirror: boolean;
  step: "start" | "move" | "drop" | "cancel";
  /** Client px. */
  x: number;
  y: number;
  touch: boolean;
  /** Set by the one that takes it: so far over the finger it goes there (px), if not FINGER_PX. */
  lift?: number;
  /** Shift or Alt is held: no snapping. */
  free: boolean;
}

/** A finger covers what is under it: the thing goes this far above it (px). */
export const FINGER_PX = 56;
/** In the 3D house less: the thing is seen from the side, and high over the finger it looked like a thing in the air (#917). */
export const HOUSE_FINGER_PX = 20;

const MOUSE_PX = 6;
const TOUCH_PX = 10;
/** A finger that rests on a card this long (ms) has it in hand. */
const HOLD_MS = 350;

/** Is this move a pull out of the list, a scroll of it, or neither yet? `row`: the cards lie side by side. */
export function pullOf(dx: number, dy: number, touch: boolean, row: boolean): "pull" | "scroll" | null {
  if (Math.hypot(dx, dy) < (touch ? TOUCH_PX : MOUSE_PX)) return null;
  if (!touch) return "pull";
  return (row ? -dy > Math.abs(dx) : Math.abs(dx) > Math.abs(dy)) ? "pull" : "scroll";
}

export class CardDrag {
  private readonly host: HTMLElement;
  private held: { id: number; x: number; y: number; type: string; mirror: boolean; touch: boolean; pic: string | undefined; ghost: HTMLElement | null; done: () => void; last: CardMove | null; hold?: ReturnType<typeof setTimeout>; moved?: boolean } | null = null;

  constructor(host: HTMLElement) {
    this.host = host;
    // a card in hand: the browser neither scrolls the list with it nor opens its own menu
    host.addEventListener("touchmove", (e) => this.held?.last && e.cancelable && e.preventDefault(), { passive: false });
    host.addEventListener("contextmenu", (e) => this.held?.touch && e.preventDefault());
  }

  /** A press on a card. `done`: it was dropped where it could be placed. */
  down(e: PointerEvent, card: { type: string; mirror?: boolean; pic?: string; row: boolean }, done: () => void): void {
    if (e.button !== 0 || this.held) return;
    this.held = { id: e.pointerId, x: e.clientX, y: e.clientY, type: card.type, mirror: !!card.mirror, touch: e.pointerType === "touch", pic: card.pic, ghost: null, done, last: null };
    this.row = card.row;
    const h = this.held;
    if (h.touch)
      h.hold = setTimeout(() => {
        if (h.last) return;
        this.send("start", e);
        this.show(e, false);
      }, HOLD_MS);
    this.listen("addEventListener");
  }
  private row = false;

  /** The library goes away. */
  stop(): void {
    this.end("cancel");
  }

  private listen(how: "addEventListener" | "removeEventListener"): void {
    window[how]("pointermove", this.move as EventListener, true);
    window[how]("pointerup", this.up as EventListener, true);
    window[how]("pointercancel", this.lost as EventListener, true);
    window[how]("pointerdown", this.second as EventListener, true);
    window[how]("keydown", this.key as EventListener, true);
  }

  private readonly move = (e: PointerEvent) => {
    const h = this.held;
    if (!h || e.pointerId !== h.id) return;
    if (!h.last) {
      const what = pullOf(e.clientX - h.x, e.clientY - h.y, h.touch, this.row);
      if (what === "scroll") return this.end("cancel");
      if (!what) return;
      this.send("start", e);
    }
    if (!h.moved && Math.hypot(e.clientX - h.x, e.clientY - h.y) < MOUSE_PX) return;
    h.moved = true;
    e.preventDefault();
    const taken = this.send("move", e);
    this.show(e, taken);
  };

  private readonly up = (e: PointerEvent) => {
    const h = this.held;
    if (!h || e.pointerId !== h.id) return;
    // (held and let go where it was: a tap)
    if (!h.moved) return this.end("cancel");
    // the click that follows a drag back onto the card is none
    const none = (c: Event) => (c.stopPropagation(), c.preventDefault());
    window.addEventListener("click", none, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", none, true));
    if (this.send("drop", e)) h.done();
    this.end(null);
  };

  private readonly lost = (e: PointerEvent) => {
    if (e.pointerId === this.held?.id) this.end("cancel");
  };

  /** A second finger: the drag goes back, as in the house. */
  private readonly second = (e: PointerEvent) => {
    if (e.pointerId === this.held?.id) return;
    // it only takes the card back: lifted again at once it is no tap on what lies there
    if (this.held?.last) e.stopPropagation();
    this.end("cancel");
  };

  private readonly key = (e: KeyboardEvent) => {
    if (!this.held?.last || e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    this.end("cancel");
  };

  /** True: the plan or the house took it. */
  private send(step: CardMove["step"], e: { clientX: number; clientY: number; shiftKey?: boolean; altKey?: boolean }): boolean {
    const h = this.held!;
    const detail: CardMove = { type: h.type, mirror: h.mirror, step, x: e.clientX, y: e.clientY, touch: h.touch, free: !!(e.shiftKey || e.altKey) };
    const lift = h.last?.lift ?? FINGER_PX;
    h.last = detail;
    // over the library itself, which may lie on the plan, there is no place for it
    const r = this.host.getBoundingClientRect?.();
    const y = e.clientY - (h.touch ? lift : 0);
    if (r && e.clientX >= r.left && e.clientX <= r.right && y >= r.top && y <= r.bottom) detail.x = detail.y = -1e4;
    return !this.host.dispatchEvent(new CustomEvent("library-drag", { detail, bubbles: true, composed: true, cancelable: true }));
  }

  private show(e: PointerEvent, taken: boolean): void {
    const h = this.held;
    if (!h) return;
    if (!h.ghost) {
      const g = (h.ghost = document.createElement("div"));
      g.style.cssText = "position:fixed;left:0;top:0;z-index:2147483000;width:96px;height:96px;pointer-events:none;background:center/contain no-repeat;filter:drop-shadow(0 8px 10px rgba(0,0,0,.4))";
      if (h.pic) g.style.backgroundImage = `url("${h.pic}")`;
      else g.style.cssText += ";border:2px dashed #37e0ff;border-radius:10px";
      document.body.append(g);
    }
    h.ghost.style.transform = `translate(${e.clientX - 48}px, ${e.clientY - (h.touch ? 104 : 48)}px)`;
    h.ghost.style.visibility = taken ? "hidden" : "visible";
  }

  private end(step: "cancel" | null): void {
    const h = this.held;
    if (!h) return;
    if (step && h.last) this.send(step, { clientX: h.last.x, clientY: h.last.y });
    clearTimeout(h.hold);
    h.ghost?.remove();
    this.held = null;
    this.listen("removeEventListener");
  }
}
