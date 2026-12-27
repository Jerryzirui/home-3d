// The colours of the power's sources (#28, #871), as a screen shows them: the sun yellow, the battery green, the grid blue.
// The cables, the key and the plan take them from here, so that one colour means one source in every style.

import type { Source } from "./energy.ts";

export const FLOW_COLORS = {
  solar: [1, 0.76, 0.1] as [number, number, number],
  battery: [0.16, 0.84, 0.42] as [number, number, number],
  grid: [0.3, 0.56, 1] as [number, number, number],
};

/** One of them for CSS. */
export const tone = (s: Source) => `rgb(${FLOW_COLORS[s].map((v) => Math.round(v * 255)).join(" ")})`;
