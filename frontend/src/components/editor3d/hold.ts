// A finger that swipes over a handle means the house, not the handle (#908): a wall is taken by a short hold or a clear
// pull only. A mouse takes it at once.

import type { Drag, HouseTool, Point } from "./types.ts";

/** So long (ms) a finger rests, or so far (px) it pulls, slower than a flick (px in a ms). */
const HOLD_MS = 300;
const PULL_PX = 12;
const FLICK = 0.5;

/** What a finger does that has gone `px` in `ms`: null while that is open. Pure. */
export function grip(px: number, ms: number): "hold" | "flick" | null {
  if (px >= PULL_PX) return ms < HOLD_MS && px / Math.max(1, ms) >= FLICK ? "flick" : "hold";
  return ms >= HOLD_MS ? "hold" : null;
}

export function held(tool: HouseTool, now: () => number = () => performance.now()): HouseTool {
  return {
    ...tool,
    press(h, p) {
      const drag = tool.press?.(h, p) ?? null;
      if (!drag || drag === "view" || p.type !== "touch") return drag;
      const from = now();
      let how: ReturnType<typeof grip> = null;
      return {
        move(q: Point) {
          how ??= grip(Math.hypot(q.x - p.x, q.y - p.y), now() - from);
          if (how === "hold") drag.move(q);
        },
        drop: (moved) => (moved && how !== "hold" ? drag.cancel() : drag.drop(moved)),
        cancel: () => drag.cancel(),
      } satisfies Drag;
    },
  };
}
