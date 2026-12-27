import { formatNumber } from "./i18n.ts";
import type { HomeAssistant } from "./types.ts";

export function formatPower(hass: HomeAssistant | undefined, w: number): string {
  return Math.abs(w) >= 1000 ? `${formatNumber(hass, w / 1000, 1, 1)} kW` : `${Math.round(w)} W`;
}

/** Whether a device's own words say these watts already ("450 W", "1/2 · 450 W"): then no badge repeats them. */
export const saysPower = (hass: HomeAssistant | undefined, text: string, w: number | null): boolean => w !== null && text.split(" · ").includes(formatPower(hass, w));
