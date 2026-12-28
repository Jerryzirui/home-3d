// The numbers of the Warnings list in the 3D house (#914): amber, at the thing a line is about, while the list is open.
// The list itself is editor/warnings-list.ts.

import { drawNumbers } from "../editor/warnings-list.ts";
import type { HouseTool } from "./types.ts";

export const warnings: HouseTool = {
  id: "warnings",
  css: `.fp3d-warn-open .fp3d-fit-bad{visibility:hidden}.fp3d-warn-dot{width:28px!important;height:28px;border-radius:50%;display:grid;place-items:center;background:var(--fp3d-warm);color:#1c1303;border:2px solid #fff;box-sizing:border-box;font-weight:700;font-size:14px;box-shadow:var(--fp3d-shadow)}`,
  sync: (h) => drawNumbers(h.ed),
  live: (h, step) => void (step || drawNumbers(h.ed)),
};
