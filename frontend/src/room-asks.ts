// "Ask before the lights switch" of a room (#901): off unless somebody sets it in the editor. It joins the devices marked
// "ask before switching" (devices.ts confirmEntities): every tap, tile, row and button that asks for those asks for these.
// The direction is read from the lamp: "on" asks for a lamp that is off, as the next press would switch it on. A rule
// (show-rules.ts: times, weekdays, states such as someone's presence) can say when it asks; none: always.

import { confirmEntities } from "./devices.ts";
import { zonesOf, type Building, type LightsAsk } from "./model.ts";
import { roomTiles } from "./room-tiles.ts";
import { ruleShows } from "./show-rules.ts";
import type { HomeAssistant } from "./types.ts";

export const ASK_WHEN = ["on", "off", "both"] as const satisfies readonly LightsAsk["when"][];

/** `base` and the lights that a room's setting asks for at this moment; `base` itself when there are none. */
export function withRoomAsks(base: ReadonlySet<string>, hass: HomeAssistant, b: Building, now = new Date()): ReadonlySet<string> {
  const asking = new Map<string, LightsAsk>();
  for (const f of b.floors)
    for (const r of zonesOf(f)) {
      const a = r.lights_ask;
      if (a && (ASK_WHEN as readonly string[]).includes(a.when) && ruleShows(a.rule, null, hass.states, now)) asking.set(r.id, a);
    }
  if (!asking.size) return base;
  const out = new Set(base);
  for (const room of roomTiles(hass, b, null)) {
    const a = asking.get(room.roomId);
    if (a) for (const id of room.lights) if (a.when === "both" || (hass.states[id]?.state === "on") === (a.when === "off")) out.add(id);
  }
  return out;
}

/** Everything that asks before it switches, at this moment. */
export const asksFirst = (hass: HomeAssistant, b: Building): ReadonlySet<string> => withRoomAsks(confirmEntities(hass, b.floors, b.settings.roof?.windows), hass, b);
