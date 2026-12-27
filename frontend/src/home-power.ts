// What the plan's things tell of the power (#871), as the power balance takes it: every load once with its sensor, the own
// readings of the inverters, batteries and panels, and the sun shared out to the fields. Pure code.

import type { FurnitureLinks } from "./devices.ts";
import { deviceSensors, energySummary, fieldPowers, findConsumers, isLoad, readPower, type Consumer, type DeviceSensors } from "./energy.ts";
import { carSensor, realUsers } from "./house-use.ts";
import { gangsOf, type Building, type Furniture } from "./model.ts";
import { energyRole } from "./packs.ts";
import type { BalanceInput } from "./power-balance.ts";
import type { HomeAssistant } from "./types.ts";

export type PowerLinks = ReadonlyMap<string, Pick<FurnitureLinks, "power">>;
const set = (v: string | null | undefined) => (v && v !== "none" ? v : null);
/** An item's power sensor: its own, else the one found on its device. */
export const powerOf = (f: Furniture, links: PowerLinks): string | null => set(f.power) ?? (f.power === "none" ? null : (links.get(f.id)?.power ?? null));

/** The inverters', batteries' and solar panels' own power (W, a battery positive = it gives) by item id. */
export function devicePowers(hass: HomeAssistant, b: Building, links: PowerLinks): Map<string, number> {
  const out = new Map<string, number>();
  for (const floor of b.floors)
    for (const f of floor.furniture) {
      const role = energyRole(f.type);
      if (role !== "inverter" && role !== "home_battery" && role !== "solar") continue;
      const sensor = powerOf(f, links);
      // a battery with a separate charging sensor: the power sensor is its discharging, the charging is taken off and the
      // signs do not matter; a single signed sensor is inverted on request
      const second = role === "home_battery" ? set(f.charge) : null;
      const charge = second ? readPower(hass.states[second]) : null;
      let p = sensor ? readPower(hass.states[sensor], role === "home_battery" && b.energy.battery_invert && charge === null) : null;
      if (charge !== null) p = Math.max(0, p ?? 0) - Math.max(0, charge);
      if (p !== null) out.set(f.id, p);
    }
  return out;
}

/** Every load of the plan once: the placed devices, then the things with a power sensor and the sockets of a wall plate. */
export function homeConsumers(hass: HomeAssistant, b: Building, links: PowerLinks, devices: DeviceSensors): Consumer[] {
  const out = findConsumers(hass, b, devices);
  const seen = new Set(out.map((c) => c.powerEntity));
  for (const floor of b.floors)
    for (const f of floor.furniture) {
      if (!isLoad(f.type)) continue;
      const sensors = f.type === "wall_socket" ? gangsOf(f).map((g) => [set(g.entity), set(g.power)] as const) : [[f.id, powerOf(f, links)] as const];
      for (const [id, sensor] of sensors) {
        const w = sensor && !seen.has(sensor) ? readPower(hass.states[sensor]) : null;
        if (w === null) continue;
        seen.add(sensor!);
        const circuit = set(f.circuit);
        out.push({ id: id ?? sensor!, powerEntity: sensor!, floorId: floor.id, x: f.x, z: f.z, power: Math.max(0, w), ...(energyRole(f.type) === "wallbox" ? { wallbox: true } : {}), ...(circuit ? { circuit } : {}), ...(f.board ? { board: f.board } : {}) });
      }
    }
  return out;
}

/** The home as it is now, for power-balance.ts. */
export function homeInput(hass: HomeAssistant, b: Building, links: PowerLinks): BalanceInput & { consumers: Consumer[]; fieldPower: Map<string, number>; devicePower: Map<string, number> } {
  const devices = deviceSensors(b, (f) => powerOf(f, links));
  const consumers = realUsers(hass, b, homeConsumers(hass, b, links, devices));
  const summary = energySummary(hass, b, consumers, devices);
  const spot = b.energy.battery ? b.floors.flatMap((f) => f.placements.filter((p) => p.entity_id === b.energy.battery).map((p) => ({ floorId: f.id, x: p.x, z: p.z })))[0] : undefined;
  return { building: b, consumers, summary, battery: spot ?? null, fieldPower: fieldPowers(hass, b, summary.solar), devicePower: devicePowers(hass, b, links), read: (id, invert) => readPower(hass.states[id], invert), carSensor: carSensor(hass, b) };
}
