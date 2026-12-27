// What the house itself uses (#810, #871): the loads that are real ones, which of them are the car, and the figure without
// the car's charging (the battery's never is in it). The bar, the sheets and the cables count with these. Pure code.

import { isCharger, isChargerClamp } from "./devices.ts";
import { circuitsOf } from "./boards.ts";
import type { Consumer, EnergySummary } from "./energy.ts";
import type { Building } from "./model.ts";
import { cleanName } from "./names.ts";
import type { HomeAssistant } from "./types.ts";

const SOURCE = /\b(battery|batteries|power ?wall|inverter|solar|pv|grid|mains|meter|whole house|house (load|power|consumption)|total)\b/i;
/** What a machine tells of one of its parts: the plug that feeds the machine counts it already. */
const PART = /\b(cpu|gpu|processor|package|dram|psu)( package| socket| \d+)* (power|watts?|wattage)\b/i;

/** The consumers without what is none: a machine's own parts, the house's meter, a source's clamp. The car's say so. */
export function realUsers(hass: HomeAssistant, b: Building, all: readonly Consumer[]): Consumer[] {
  const spoken = (id: string) => `${hass.states[id]?.attributes.friendly_name ?? ""} ${id.replace(/[._]/g, " ")}`;
  // a charger in the plan knows the car: what else its integration measures is no second car
  const platform = (id: string) => hass.entities?.[id]?.platform ?? "";
  const boxes = new Set(all.filter((c) => c.wallbox).flatMap((c) => [platform(c.id), platform(c.powerEntity)]).filter(Boolean));
  // the sensor of a circuit is one whatever its name says
  const named = new Set([...all.flatMap((c) => c.circuit ?? []), ...circuitsOf(b).flatMap((c) => c.sensor ?? []), ...b.floors.flatMap((f) => (f.furniture ?? []).flatMap((i) => i.circuit ?? []))]);
  const total = b.energy.consumption;
  return all.flatMap((c) => {
    if (c.wallbox) return [c];
    // (a plug that is called after what hangs on it stays)
    if (!c.id.startsWith("switch.") && PART.test(spoken(c.powerEntity))) return [];
    const charger = isCharger(hass, c.id) || isCharger(hass, c.powerEntity);
    if (c.powerEntity === total || c.id === total || isChargerClamp(hass, c.powerEntity) || (charger && boxes.has(platform(c.powerEntity)))) return [];
    if (!charger && !named.has(c.powerEntity) && (SOURCE.test(spoken(c.powerEntity)) || SOURCE.test(cleanName(hass, c.id)))) return [];
    return charger ? [{ ...c, car: true }] : [c];
  });
}

/** Whether a circuit's sensor counts the car's charging. */
export const carSensor = (hass: HomeAssistant, b: Building) => (sensor: string): boolean => realUsers(hass, b, [{ id: sensor, powerEntity: sensor, floorId: "", x: 0, z: 0, power: 0 }]).some(isCar);

export const isCar = (c: Consumer): boolean => !!(c.wallbox || c.car);

/** What the house uses without the car, in a home that measures its house itself: what that sensor says. */
export function houseUse(b: Building, e: Pick<EnergySummary, "consumption">, users: readonly Consumer[]): number | null {
  if (e.consumption === null || b.energy.consumption) return e.consumption;
  const seen = new Set<string>();
  // a charger and the sensor of its circuit are one car
  const car = users.reduce((n, c) => (isCar(c) && !seen.has(c.powerEntity) && !(c.circuit && users.some((x) => isCar(x) && x !== c && x.powerEntity === c.circuit)) ? (seen.add(c.powerEntity), n + c.power) : n), 0);
  return Math.max(0, e.consumption - car);
}
