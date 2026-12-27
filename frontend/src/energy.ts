// Energy: power values from Home Assistant, the balance of the house and the users placed in the plan. The cables' ways
// are energy-routes.ts. Pure functions, no three.js.

import { boardsOf, NOT_FED } from "./boards.ts";
import type { Building, EnergySettings, Furniture, SolarField } from "./model.ts";
import { isChargerClamp, powerSensorOf } from "./devices.ts";
import { energyRole } from "./packs.ts";
import type { HassEntity, HomeAssistant } from "./types.ts";
import { priceNow } from "./cheap-rate.ts";

export interface EnergySummary {
  /** Grid power (W): positive = import, negative = export. */
  grid: number | null;
  solar: number | null;
  /** Battery power (W): positive = discharging, negative = charging. */
  battery: number | null;
  soc: number | null;
  tariff: { value: number; unit: string } | null;
  /** House consumption (W) from the balance, or the sum of the consumers. */
  consumption: number | null;
  /** That without the car's charging (house-use.ts), where it is known. */
  house?: number | null;
  /** Each further setup (#285) with its own readings; the numbers above already include them. */
  systems?: SystemSummary[];
  /** The sources that tell nothing now; left out: at most a grid without a sensor (unreadOf). */
  unread?: Unread[];
}

/** A source of the home whose watts nobody knows. `dead`: it has a sensor, and that one gives no reading. `some`: only these of `all` its batteries, inverters or fields tell nothing, the others do. */
export interface Unread {
  source: Source;
  dead: boolean;
  some?: { ids: readonly string[]; all: number };
}

export const unreadOf = (e: EnergySummary): readonly Unread[] => e.unread ?? (e.grid === null ? [{ source: "grid", dead: false }] : []);

/** What one inverter / battery setup reads right now (#285). */
export interface SystemSummary {
  id: string;
  name: string;
  inverter: string | null;
  grid: number | null;
  solar: number | null;
  battery: number | null;
  soc: number | null;
}

/** Adds readings where at least one is known (null: none known). */
function addKnown(a: number | null, b: number | null): number | null {
  return a === null ? b : b === null ? a : a + b;
}

/** The readings of the further setups (#285). */
export function systemSummaries(hass: HomeAssistant, e: EnergySettings): SystemSummary[] {
  return (e.systems ?? []).map((sys) => {
    const soc = sys.battery_soc ? Number(hass.states[sys.battery_soc]?.state) : NaN;
    const solar = sys.solar ? readPower(hass.states[sys.solar]) : null;
    return {
      id: sys.id,
      name: sys.name,
      inverter: sys.inverter ?? null,
      grid: sys.grid ? readPower(hass.states[sys.grid], sys.grid_invert) : null,
      solar: solar === null ? null : Math.max(0, solar),
      battery: sys.battery ? readPower(hass.states[sys.battery], sys.battery_invert) : null,
      soc: Number.isFinite(soc) ? soc : null,
    };
  });
}

/**
 * The charge a battery model shows (#282): its own charge sensor when it has one, else the average of the setup of the
 * inverter it hangs on (the nearest inverter of its floor), else the whole house's average. `own` is false for both
 * fallbacks, so the pin can label the number as a system average.
 */
export function batteryCharge(hass: HomeAssistant, building: Building, floorId: string, bat: Furniture, summary: EnergySummary): { soc: number; own: boolean } | null {
  const ownId = ref(bat.soc);
  const v = ownId ? Number(hass.states[ownId]?.state) : NaN;
  if (Number.isFinite(v)) return { soc: v, own: true };
  const floor = building.floors.find((x) => x.id === floorId);
  let inv: Furniture | null = null;
  for (const m of floor?.furniture ?? []) {
    if (energyRole(m.type) !== "inverter") continue;
    if (!inv || Math.hypot(m.x - bat.x, m.z - bat.z) < Math.hypot(inv.x - bat.x, inv.z - bat.z)) inv = m;
  }
  const sys = inv ? summary.systems?.find((x) => x.inverter === inv!.id) : undefined;
  if (sys && sys.soc !== null) return { soc: sys.soc, own: false };
  // setup 1 (the sensors at the top of the energy settings) has no inverter link: with several setups its own charge
  const first = ref(building.energy.battery_soc);
  const firstV = building.energy.systems?.length && first ? Number(hass.states[first]?.state) : NaN;
  if (Number.isFinite(firstV)) return { soc: firstV, own: false };
  return summary.soc !== null ? { soc: summary.soc, own: false } : null;
}

export interface Consumer {
  /** Placed entity (device) id. */
  id: string;
  powerEntity: string;
  floorId: string;
  x: number;
  z: number;
  power: number;
  /** A wallbox: its cable is drawn in its own colour. */
  wallbox?: boolean;
  /** How high it hangs (m, its lowest point): the cable goes up the wall to it (#885). */
  y?: number;
  /** Another sensor of the car's charging (house-use.ts). */
  car?: boolean;
  /** The power sensor of the circuit it hangs on (a circuit monitor's channel): its watts are inside that circuit's (#43). */
  circuit?: string;
  /** The board it hangs on, where it says so itself (boards.ts). */
  board?: string;
  /** The energy sensor linked on the item for today's kWh at its wire end ("none" = none; left out = found, #29). */
  energy?: string;
}

/**
 * Whether an item's own power sensor is a load on the house cables (#43): a consumer or a wallbox. The meter, the
 * inverters, the solar panels and the batteries have cables of their own; a battery's discharge is a source and its
 * charging runs on the battery cable, so neither is a consumer on top.
 */
export function isLoad(type: string): boolean {
  const role = energyRole(type);
  return role === null || role === "wallbox";
}

/**
 * The watts each consumer adds on its own cable (#43): a circuit's own watts less the consumers inside it (they
 * hang on it with their own branch), so a smart plug in a circuit is not counted again on top of its circuit.
 */
export function ownLoads(consumers: readonly Consumer[]): number[] {
  const inside = new Map<string, number>();
  const circuits = new Set(consumers.map((c) => c.powerEntity));
  for (const c of consumers) if (c.circuit && c.circuit !== c.powerEntity && circuits.has(c.circuit)) inside.set(c.circuit, (inside.get(c.circuit) ?? 0) + c.power);
  return consumers.map((c) => Math.max(0, c.power - (inside.get(c.powerEntity) ?? 0)));
}

/** Power sensors the placed energy devices bring along (meter = grid, inverters and solar panels = solar, battery). */
export interface DeviceSensors {
  grid: string | null;
  /** The meter's separate export sensor (its power sensor then reports import only). */
  gridExport: string | null;
  solar: string[];
  battery: string[];
  /** Separate charging power sensors (batteries whose power sensor only reports discharging). */
  charge: string[];
  /** Every battery with its own sensors: a signed power sensor, or discharging plus a separate charging sensor. */
  batteries: { id: string; power: string | null; charge: string | null }[];
  /** The inverters and panels with a power sensor. */
  suns: { id: string; power: string }[];
  soc: string[];
  /** On the feeds of further boards: they count what runs through, no user (#871). */
  feeds: string[];
}

const ref = (v: string | null | undefined) => (v && v !== "none" ? v : null);

/**
 * The sensors of the energy devices in the plan: `power` tells the power sensor of an item (its own field, or
 * the one found on its device). Several inverters add up.
 */
export function deviceSensors(building: Building, power: (f: Furniture) => string | null = (f) => ref(f.power)): DeviceSensors {
  const out: DeviceSensors = { grid: null, gridExport: null, solar: [], battery: [], charge: [], batteries: [], suns: [], soc: [], feeds: [] };
  // a board fed by another one measures that feed, not the grid; one that is no part of the flow measures nothing here
  const fed = new Set(boardsOf(building).slice(1).map((x) => x.id));
  for (const floor of building.floors) {
    for (const f of floor.furniture) {
      const p = power(f);
      const role = energyRole(f.type);
      if (role === "meter" && (fed.has(f.id) || f.fed_by === NOT_FED)) {
        if (p) out.feeds.push(p);
      } else if (role === "meter") {
        out.grid ??= p;
        out.gridExport ??= ref(f.export);
      }
      else if ((role === "inverter" || role === "solar") && p) {
        if (!out.solar.includes(p)) out.solar.push(p);
        out.suns.push({ id: f.id, power: p });
      }
      else if (role === "home_battery") {
        if (p && !out.battery.includes(p)) out.battery.push(p);
        const charge = ref(f.charge);
        if (charge && !out.charge.includes(charge)) out.charge.push(charge);
        if (p || charge) out.batteries.push({ id: f.id, power: p, charge });
        const soc = ref(f.soc);
        if (soc && !out.soc.includes(soc)) out.soc.push(soc);
      }
    }
  }
  return out;
}

/**
 * The main solar card's own sensor, "this item" in its show rule (#537): the plant's solar sensor, else the first power
 * sensor of an inverter or solar panel item, else the grid meter. The 3D view and the editor both ask here, so the
 * editor's "This item" is the sensor the view judges.
 */
export function mainSolarSensor(building: Building, power: (f: Furniture) => string | null): string | null {
  return ref(building.energy.solar) ?? deviceSensors(building, power).solar[0] ?? ref(building.energy.grid);
}

/** Where the cables meet: the main board in the plan (boards.ts), else the meter spot set in older plans. */
export function meterPosition(building: Building): { floor_id: string; x: number; z: number } | null {
  const main = boardsOf(building)[0];
  return main ? { floor_id: main.floorId, x: main.x, z: main.z } : null;
}

/** Home Assistant's energy dashboard settings (`energy/get_prefs`), as far as the proposals need them. */
export interface EnergyPrefs {
  energy_sources?: {
    type: string;
    stat_energy_from?: string;
    stat_energy_to?: string;
    flow_from?: { stat_energy_from: string }[];
    flow_to?: { stat_energy_to: string }[];
    /** Solar sources: the forecast integrations' config entries (#144). */
    config_entry_solar_forecast?: string[] | null;
  }[];
}

/** The gas and water meters of the energy dashboard (their statistics are the meters' sensors). */
export function proposeMeters(prefs: EnergyPrefs): { gas: string | null; water: string | null } {
  const of = (type: string) => prefs.energy_sources?.find((s) => s.type === type)?.stat_energy_from ?? null;
  // statistics of external sources have a colon instead of a dot: only sensors can be linked
  const sensor = (id: string | null) => (id && id.startsWith("sensor.") ? id : null);
  return { gas: sensor(of("gas")), water: sensor(of("water")) };
}

/** How much counters (gas, water) went up since midnight, from the recorder's hourly statistics (null when it has none). `period` "5minute": the short-term statistics, up to the last five minutes (#323). */
export async function fetchTodayChange(hass: HomeAssistant, ids: string[], period: "hour" | "5minute" = "hour"): Promise<Map<string, number> | null> {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  try {
    const rows = await hass.callWS<Record<string, { change?: number | null }[]>>({
      type: "recorder/statistics_during_period",
      start_time: midnight.toISOString(),
      statistic_ids: ids,
      period,
      types: ["change"],
    });
    const out = new Map<string, number>();
    for (const id of ids) out.set(id, (rows?.[id] ?? []).reduce((s, r) => s + (typeof r.change === "number" ? r.change : 0), 0));
    return out;
  } catch {
    return null;
  }
}

/** The power sensor (W) that belongs to an energy statistic: one of the same device, named like it if there are several. */
export function powerOfDevice(hass: HomeAssistant, statId: string | undefined, deviceClass = "power"): string | null {
  if (!statId) return null;
  const device = hass.entities?.[statId]?.device_id;
  if (!device) return null;
  const candidates = Object.keys(hass.states).filter((id) => id.startsWith("sensor.") && hass.entities?.[id]?.device_id === device && hass.states[id]?.attributes.device_class === deviceClass);
  if (candidates.length <= 1) return candidates[0] ?? null;
  // a total over several phases rather than a single phase or a daily value
  const total = candidates.filter((id) => !/(phase|_l[123]\b|_[abc]$|today|daily)/.test(id));
  const stem = statId.replace(/^sensor\./, "").replace(/_?(energy|energie|total|today|daily|kwh|import|export|consumption|production)/g, "");
  return total.find((id) => stem && id.includes(stem)) ?? total[0] ?? candidates[0];
}

/** Sensors for the energy balance proposed from the energy dashboard: grid, solar, battery and its charge. */
export function proposeEnergySensors(hass: HomeAssistant, prefs: EnergyPrefs): Partial<EnergySettings> {
  const out: Partial<EnergySettings> = {};
  for (const src of prefs.energy_sources ?? []) {
    if (src.type === "grid") {
      const stat = src.flow_from?.[0]?.stat_energy_from ?? src.flow_to?.[0]?.stat_energy_to;
      const p = powerOfDevice(hass, stat);
      if (p && !out.grid) out.grid = p;
    } else if (src.type === "solar") {
      const p = powerOfDevice(hass, src.stat_energy_from);
      if (p && !out.solar) out.solar = p;
    } else if (src.type === "battery") {
      const p = powerOfDevice(hass, src.stat_energy_from ?? src.stat_energy_to);
      if (p && !out.battery) out.battery = p;
      const soc = powerOfDevice(hass, src.stat_energy_from ?? src.stat_energy_to, "battery");
      if (soc && !out.battery_soc) out.battery_soc = soc;
    }
  }
  return out;
}

// ------------------------------------------------------------------ values

/** Power in watts (kW and MW converted); null when unknown. */
export function readPower(st: HassEntity | undefined, invert = false): number | null {
  if (!st) return null;
  const v = Number(st.state);
  if (!Number.isFinite(v)) return null;
  const w = v * wattsPerUnit(st.attributes.unit_of_measurement);
  return invert ? -w : w;
}

/** How many watts one unit of a power sensor is (mW, W, kW, MW, GW, TW); 1 for a missing or unknown unit. */
export function wattsPerUnit(unit: unknown): number {
  switch (typeof unit === "string" ? unit.trim() : "") {
    case "mW": return 0.001;
    case "kW": return 1000;
    case "MW": return 1e6;
    case "GW": return 1e9;
    case "TW": return 1e12;
    default: return 1;
  }
}

/** Power sensor of a placed entity (see `powerSensorOf`). */
export function powerSensorFor(hass: HomeAssistant, entityId: string): string | null {
  return powerSensorOf(hass, entityId);
}

/**
 * Placed entities that report power, with their position and current power. The sources' sensors are none: the
 * balance sensors and those of the placed meter, inverters, solar panels and batteries (a battery's power sensor is
 * often placed on its own as well, but its discharge is no load, #43).
 */
export function findConsumers(hass: HomeAssistant, building: Building, devices: DeviceSensors = deviceSensors(building)): Consumer[] {
  const e = building.energy;
  const sources = new Set([e.grid, e.solar, e.battery, ...(e.systems ?? []).flatMap((x) => [x.grid, x.solar, x.battery]), devices.grid, devices.gridExport, ...devices.solar, ...devices.battery, ...devices.charge, ...devices.feeds].filter(Boolean));
  const out: Consumer[] = [];
  const seen = new Set<string>();
  for (const floor of building.floors) {
    for (const pl of floor.placements) {
      const sensor = powerSensorFor(hass, pl.entity_id);
      if (!sensor || sources.has(sensor) || seen.has(sensor) || isChargerClamp(hass, sensor)) continue;
      seen.add(sensor);
      const circuit = ref(pl.circuit);
      out.push({ id: pl.entity_id, powerEntity: sensor, floorId: floor.id, x: pl.x, z: pl.z, power: Math.max(0, readPower(hass.states[sensor]) ?? 0), ...(circuit ? { circuit } : {}), ...(pl.board ? { board: pl.board } : {}), ...(pl.energy ? { energy: pl.energy } : {}) });
    }
  }
  return out;
}

/**
 * What the PV strings report together (W), for one inverter or (without one) all of them; null when no string has a
 * power sensor that answers.
 */
export function stringsPower(hass: HomeAssistant, building: Building, inverterId?: string, skipInverters?: ReadonlySet<string>): number | null {
  const values = (building.settings.roof.strings ?? [])
    .filter((s) => (inverterId === undefined || s.inverter === inverterId) && !(s.inverter && skipInverters?.has(s.inverter)) && s.entity && s.entity !== "none")
    .map((s) => readPower(hass.states[s.entity!]))
    .filter((v): v is number => v !== null);
  return values.length ? values.reduce((a, b) => a + Math.max(0, b), 0) : null;
}

/** The solar fields that bring a sensor of their own, those of a plant with its own setup aside. */
function ownFields(building: Building, skipInverters: ReadonlySet<string>): (SolarField & { entity: string })[] {
  const strings = building.settings.roof.strings ?? [];
  return (building.settings.roof.solar ?? []).filter((f): f is SolarField & { entity: string } => !!f.entity && f.entity !== "none" && !skipInverters.has(strings.find((s) => s.id === f.string)?.inverter ?? ""));
}

/**
 * The PV power to show: the sensor's value, unless the strings tell more. A plant whose inverter has no power sensor,
 * or one that reads (almost) 0 while its strings make more than 50 W (an inverter's output sensor instead of its PV
 * power, as a Deye through Solarman gives), would show 0 W beside glowing fields. `skipInverters`: plants with a setup
 * of their own (#285), whose sensor is added to the total afterwards.
 */
export function pvWithStrings(sensor: number | null, strings: number | null): number | null {
  if (strings === null) return sensor;
  if (sensor === null || (Math.max(0, sensor) < 5 && strings > 50)) return strings;
  return sensor;
}

export function energySummary(hass: HomeAssistant, building: Building, consumers: Consumer[], devices: DeviceSensors = deviceSensors(building)): EnergySummary {
  const e = building.energy;
  // the balance sensors win; without them the placed devices bring theirs (the meter, the inverters, the battery)
  const gridId = e.grid ?? devices.grid;
  let grid = gridId ? readPower(hass.states[gridId], e.grid_invert) : null;
  // a meter with a separate export sensor: the power sensor is its import, the export is taken off
  if (!e.grid && devices.gridExport) {
    const exp = Math.max(0, readPower(hass.states[devices.gridExport]) ?? 0);
    // an import sensor that tells nothing leaves the grid unknown, unless the house exports
    if (grid !== null || !gridId || exp > 0) grid = Math.max(0, grid ?? 0) - exp;
  }
  let solar: number | null = e.solar ? readPower(hass.states[e.solar]) : null;
  if (!e.solar && devices.solar.length) {
    const values = devices.solar.map((id) => readPower(hass.states[id])).filter((v): v is number => v !== null);
    solar = values.length ? values.reduce((a, b) => a + b, 0) : null;
  }
  // the strings stand in for a plant sensor that tells nothing or reads 0 while they make power
  const ownSetups = new Set((e.systems ?? []).filter((x) => x.solar && x.inverter).map((x) => x.inverter!));
  const strings = stringsPower(hass, building, undefined, ownSetups);
  // so do the fields that are measured themselves (a sensor that two of them share counts once)
  const fields = strings === null ? ownFields(building, ownSetups) : [];
  const roof = [...new Set(fields.map((f) => f.entity))].map((id) => readPower(hass.states[id])).filter((v): v is number => v !== null);
  const parts = strings ?? (roof.length ? roof.reduce((n, w) => n + Math.max(0, w), 0) : null);
  const plant = solar;
  solar = pvWithStrings(solar, parts);
  let battery: number | null = e.battery ? readPower(hass.states[e.battery], e.battery_invert) : null;
  if (!e.battery && devices.batteries.length) {
    // every battery on its own: a signed sensor (+ = discharging, inverted on request), or discharging and a
    // separate charging sensor (then the signs do not matter)
    const values = devices.batteries
      .map((bat) => {
        if (bat.charge) {
          const out = bat.power ? Math.max(0, readPower(hass.states[bat.power]) ?? 0) : 0;
          const inp = Math.max(0, readPower(hass.states[bat.charge]) ?? 0);
          return out - inp;
        }
        return bat.power ? readPower(hass.states[bat.power], e.battery_invert) : null;
      })
      .filter((v): v is number => v !== null);
    battery = values.length ? values.reduce((a, b) => a + b, 0) : null;
  }
  // several batteries: their charge is averaged
  const socIds = e.battery_soc ? [e.battery_soc] : devices.soc;
  const socs = socIds.map((id) => Number(hass.states[id]?.state)).filter((v) => Number.isFinite(v));
  // the further setups (#285) add to the totals; their charge joins the average
  const more = systemSummaries(hass, e);
  // a grid sensor that tells nothing right now (unavailable, or no record in the time travel): what the house uses is
  // unknown then, not the rest of the sum or 0 (#680)
  const gridUnknown = (!!gridId && grid === null) || (e.systems ?? []).some((sys, i) => !!sys.grid && more[i].grid === null);
  for (const m of more) {
    grid = addKnown(grid, m.grid);
    solar = addKnown(solar, m.solar);
    battery = addKnown(battery, m.battery);
    if (m.soc !== null) socs.push(m.soc);
  }
  const socState = socs.length ? socs.reduce((a, b) => a + b, 0) / socs.length : NaN;
  const tariffState = e.tariff ? hass.states[e.tariff] : undefined;
  const tariffValue = Number(tariffState?.state);
  let consumption: number | null = e.consumption ? readPower(hass.states[e.consumption]) : null;
  if (consumption !== null) consumption = Math.max(0, consumption);
  else if (gridUnknown) consumption = null;
  else if (grid !== null || solar !== null || battery !== null) consumption = Math.max(0, (grid ?? 0) + Math.max(0, solar ?? 0) + (battery ?? 0));
  else if (consumers.length) consumption = ownLoads(consumers).reduce((s, w) => s + w, 0);
  // the sources that are there and tell nothing (#871); panels that are silent at night only rest
  const unread: Unread[] = [];
  const day = hass.states["sun.sun"]?.state !== "below_horizon";
  const items = (role: string) => building.floors.some((f) => f.furniture.some((x) => (energyRole(x.type) ?? x.type) === role));
  const tell = (source: Source, of: readonly { id: string; power: string | null }[], known: boolean, there: boolean) => {
    const mute = of.filter((x) => !x.power || readPower(hass.states[x.power]) === null);
    const [ids, dead] = [mute.map((x) => x.id), mute.some((x) => x.power)];
    if (known && ids.length && ids.length < of.length) unread.push({ source, dead, some: { ids, all: of.length } });
    else if (ids.length || (!known && there)) unread.push({ source, dead });
  };
  // (what is not needed may be silent: the inverter where the strings or fields tell, the fields where it does)
  const roofs = fields.map((f) => ({ id: f.id, power: f.entity }));
  const plants = e.solar ? [{ id: e.solar, power: e.solar }] : devices.suns;
  if (day && strings === null) tell("solar", roof.length && solar !== plant ? roofs : plants.length ? plants : roofs, solar !== null, !!building.settings.roof.solar?.length || items("solar"));
  // (a battery without a sensor beside one that has its own is silent too, unless a further setup tells the watts of its batteries)
  const bare = (e.systems ?? []).some((x) => x.battery) ? [] : building.floors.flatMap((f) => f.furniture.filter((x) => energyRole(x.type) === "home_battery" && !devices.batteries.some((y) => y.id === x.id)));
  tell("battery", e.battery ? [{ id: e.battery, power: e.battery }] : [...devices.batteries.map((x) => ({ id: x.id, power: x.power ?? x.charge })), ...bare.map((x) => ({ id: x.id, power: null }))], battery !== null, items("home_battery"));
  if (grid === null || gridUnknown) unread.push({ source: "grid", dead: gridUnknown });
  return {
    grid,
    solar: solar === null ? null : Math.max(0, solar),
    battery,
    soc: Number.isFinite(socState) ? socState : null,
    // existing sensors (#323): one price sensor (or the energy dashboard's fixed price), or a peak and a cheap price
    tariff:
      e.rates_from === "sensors"
        ? priceNow(e, hass.states, hass.config?.currency)
        : tariffState && Number.isFinite(tariffValue)
          ? { value: tariffValue, unit: String(tariffState.attributes.unit_of_measurement ?? "") }
          : null,
    consumption,
    ...(more.length ? { systems: more } : {}),
    ...(unread.some((u) => u.dead || u.source !== "grid") ? { unread } : {}),
  };
}

/** Today's solar production for the hologram: energy so far, the peak and the curve since midnight. */
export interface SolarDay {
  kwh: number;
  peak: number;
  /** Mean power (W) per five minutes since midnight, in order. */
  curve: number[];
}

/** One row of `recorder/statistics_during_period` (start as ISO text in older cores, epoch ms in newer ones). */
export interface StatRow {
  start: string | number;
  mean?: number | null;
}

/** Today's statistics of the solar sensors added up, in watts: five-minute means since midnight (`units`: unit of each sensor id). */
export function solarDayFromStats(rows: Record<string, StatRow[]>, now = new Date(), units: Record<string, string | undefined> = {}): SolarDay {
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const slots = Math.max(1, Math.floor((now.getTime() - midnight.getTime()) / 300000) + 1);
  const curve = new Array<number>(slots).fill(0);
  let last = -1;
  for (const [id, list] of Object.entries(rows)) {
    // the means are in the sensor's own unit: a kW sensor must not be added up as watts (#168)
    const factor = wattsPerUnit(units[id]);
    for (const r of list) {
      const start = typeof r.start === "number" ? r.start : Date.parse(r.start);
      const i = Math.floor((start - midnight.getTime()) / 300000);
      if (i < 0 || i >= slots || typeof r.mean !== "number") continue;
      curve[i] += Math.max(0, r.mean) * factor;
      last = Math.max(last, i);
    }
  }
  // the recorder writes a five-minute mean only after its slot: the last few minutes have none yet, so the curve
  // ends at the newest mean instead of dropping to zero there (#527); a longer gap stays a gap
  curve.length = Math.max(last + 1, slots - 3, 1);
  const kwh = curve.reduce((s, w) => s + (w * 5) / 60 / 1000, 0);
  return { kwh, peak: Math.max(0, ...curve), curve };
}

/** Today's five-minute statistics of the given sensors from the recorder (null when the recorder has none). */
export async function fetchSolarRows(hass: HomeAssistant, ids: string[]): Promise<Record<string, StatRow[]> | null> {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  try {
    const rows = await hass.callWS<Record<string, StatRow[]>>({
      type: "recorder/statistics_during_period",
      start_time: midnight.toISOString(),
      statistic_ids: ids,
      period: "5minute",
      types: ["mean"],
      // in watts, whatever the sensors report in: a plant measured in kW showed "0 kWh today, peak 8 W" (#574)
      units: { power: "W" },
    });
    return rows ?? {};
  } catch {
    return null;
  }
}

/** The day curve as SVG paths (220 × 44 box): the line, the area under it and where it ends. */
export function solarCurvePath(curve: readonly number[], peak: number): { line: string; area: string; endX: number; endY: number } {
  const slots = 288;
  const y = (w: number) => 42 - (peak > 0 ? (w / peak) * 36 : 0);
  const pts = curve.map((w, i) => [(i / slots) * 220, y(w)] as const);
  const line = pts.map(([x, py], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${py.toFixed(1)}`).join(" ");
  const [ex, ey] = pts[pts.length - 1];
  return { line, area: `${line} L${ex.toFixed(1)} 44 L0 44 Z`, endX: ex, endY: ey };
}

/** Modules of a field (the ones left out do not count). */
export function modulesOf(f: Pick<SolarField, "rows" | "cols" | "skip">): number {
  return Math.max(1, f.rows * f.cols - (f.skip?.length ?? 0));
}

/** A common module makes about 400 W at its peak. */
export const MODULE_PEAK_W = 400;

/** Production of every field as a share of its peak (0..1), eased so a weak morning sun shows already. */
export function fieldLevels(building: Building, powers: ReadonlyMap<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  for (const f of building.settings.roof.solar ?? []) {
    const share = Math.min(1, (powers.get(f.id) ?? 0) / (modulesOf(f) * (f.wp ?? MODULE_PEAK_W)));
    out.set(f.id, share > 0.003 ? Math.pow(share, 0.6) : 0);
  }
  return out;
}

/** Power (W) of every solar field: its own sensor, else its string's, each shared by modules among its fields, else the plant's. */
export function fieldPowers(hass: HomeAssistant, building: Building, solar: number | null): Map<string, number> {
  const out = new Map<string, number>();
  const fields = building.settings.roof.solar ?? [];
  const strings = building.settings.roof.strings ?? [];
  const modules = modulesOf;
  const rest: SolarField[] = [];
  let known = 0;
  const bySensor = new Map<string, SolarField[]>();
  for (const f of fields) {
    // its own sensor, else its string's
    const id = [f.entity, f.string ? strings.find((x) => x.id === f.string)?.entity : null].find((x) => x && x !== "none" && readPower(hass.states[x]) !== null);
    if (id) bySensor.set(id, [...(bySensor.get(id) ?? []), f]);
    else rest.push(f);
  }
  for (const [id, group] of bySensor) {
    const p = Math.max(0, readPower(hass.states[id]) ?? 0);
    const total = group.reduce((n, f) => n + modules(f), 0);
    for (const f of group) out.set(f.id, (p * modules(f)) / total);
    known += p;
  }
  // the rest shares what the plant makes beyond the fields already known
  const left = Math.max(0, (solar ?? 0) - known);
  const total = rest.reduce((n, f) => n + modules(f), 0);
  for (const f of rest) out.set(f.id, total ? (left * modules(f)) / total : 0);
  return out;
}

/** The sources of the power (#28): their colours are flow-colors.ts's. */
export type Source = "solar" | "battery" | "grid";
