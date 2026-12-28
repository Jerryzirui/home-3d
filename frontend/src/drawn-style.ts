// The style whose colours a form shows at a part nobody gave a colour (#923): the one this device shows the house in.
// Once a home has wall colours the editor's picture beside the form shows Cozy (pane3d.ts); a style that shows no
// such colours gives way to it here too, so the field and the picture say the same.

import { shownStyle } from "./ha-theme.ts";
import { styleById, type StyleDef, type StylePlan } from "./looks.ts";
import type { Building } from "./model.ts";
import { lookOf } from "./themes.ts";
import type { HomeAssistant } from "./types.ts";
import { hasWallColours } from "./viewer/palette.ts";

export function drawnStyle(hass: HomeAssistant | null | undefined, plan: Building | null | undefined): StyleDef {
  let look: string | null = null;
  try {
    look = localStorage.getItem("home3d.theme");
  } catch {
    // no storage (a private window): the look follows Home Assistant's theme
  }
  const style = styleById(shownStyle(lookOf(look), hass, plan?.settings as StylePlan | undefined)) ?? styleById("neon")!;
  return !style.natural && style.base !== "realistic" && hasWallColours(plan) ? styleById("cozy")! : style;
}
