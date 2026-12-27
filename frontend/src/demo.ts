// Demo mode (#100): a sample or demo home (`settings.demo`) looks alive on a Home Assistant that lacks its devices.
// Every entity the plan links that this Home Assistant does not have (or reports unavailable) gets a FIXED state
// chosen by what the item is and which link it is (a light, a thermostat, the inverter's power, the battery's
// charge ...): some lights on, heating on, power flowing. Only the energy follows the time of day (#869): the panels
// make what this Home Assistant's own sun allows, and the battery and the grid make up the balance. A real entity
// always wins, so linking real devices replaces the demo one by one. The entity ids themselves do not matter (the shipped sample uses generic placeholders).

import { modulesOf } from "./energy.ts";
import type { Building, Furniture } from "./model.ts";
import { energyRole, isThermostatItem } from "./packs.ts";
import type { HassEntity, HomeAssistant } from "./types.ts";

/** The demo's power (W): what the panels make when the sun is highest, what the battery takes and gives at most, what the house uses, the car apart, and what the car takes (its roof makes that much more). */
export const DEMO_POWER = { solar: 3600, batteryCharge: 1200, batteryGive: 1500, house: 2000, car: 1400 } as const;
/** Other fixed demo values: battery charge (%), room and target temperature (°C), tariff (per kWh), car battery (%). */
export const DEMO_VALUES = { soc: 72, room: 20.5, target: 21, tariff: 0.245, car: 78 } as const;
/** How much cooler than the first room the thermostats of the next ones say it is (°C). */
const DEMO_COOLER = [0, 2.5, 0.5, 1.5, 3, 1];

const linked = (v: string | null | undefined): v is string => !!v && v !== "none" && v.includes(".");
const domainOf = (id: string) => id.slice(0, id.indexOf("."));

/** Watts a powered item draws in the demo, by what its type id names (built-in and pack ids alike). In the Sample Home they are less than the house uses. */
const LOADS: [RegExp, number][] = [
  [/hob|oven|cooker|kettle/, 900],
  [/wallbox|charger|zappi/, DEMO_POWER.car],
  [/washing|washer|dishwasher/, 450],
  [/fridge|freezer|kitchen_tall/, 110],
  [/tv|monitor|screen/, 95],
  [/pc|computer|desk/, 120],
  [/boiler|heat_pump/, 90],
  [/router|network/, 15],
];
const loadOf = (type: string) => LOADS.find(([re]) => re.test(type))?.[1] ?? 60;

const POWER = { device_class: "power", unit_of_measurement: "W", state_class: "measurement" };
const PERCENT_BATTERY = { device_class: "battery", unit_of_measurement: "%" };
const TEMPERATURE = { device_class: "temperature", unit_of_measurement: "°C" };

/** What a demo camera sees: a drawn garden path in the evening, never a picture of a real place. */
const DEMO_VIEW = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 36"><path fill="#33476b" d="M0 0h64v36H0z"/><circle cx="50" cy="8" r="3" fill="#f4e3b0"/><path fill="#1d3a2a" d="M0 21q32-9 64 0v15H0z"/><path fill="#8b8f98" d="M29 17h6l11 19H18z"/></svg>')}`;

/** How the sample home's ids read as names of devices (the id's own word: the name's). */
const WORDS: Record<string, string> = { "main bedroom": "bedroom", trv: "radiator", bollard: "path light", ceiling: "ceiling light", worktop: "worktop light", ensuite: "en-suite", soc: "charge", tv: "TV", wc: "WC", pc: "PC", "router state": "router" };

/** A placeholder's name: its id as words, without the "sample" in front. */
function friendly(id: string): string {
  const name = id
    .slice(id.indexOf(".") + 1)
    .replace(/^sample_/, "")
    .replace(/_/g, " ")
    .replace(/\b(main bedroom|router state|trv|bollard|ceiling|worktop|ensuite|soc|tv|wc|pc)\b/g, (w) => WORDS[w]!);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Collects the demo states of one plan; the first role an entity gets wins. */
class DemoStates {
  readonly out = new Map<string, HassEntity>();
  private lights = 0;
  private media = 0;
  private climates = 0;

  put(id: string, state: string | number, attributes: Record<string, unknown> = {}): void {
    if (this.out.has(id)) return;
    this.out.set(id, { entity_id: id, state: String(state), attributes: { friendly_name: friendly(id), ...attributes } });
  }

  watts(id: string, w: number): void {
    this.put(id, Math.round(w), POWER);
  }

  /** A main link (`entity`, a state link, a placed device) by its domain, the item telling what kind of thing it is. */
  main(id: string, type: string | null): void {
    const kind = type ?? "";
    switch (domainOf(id)) {
      case "light": {
        // every third light rests: some lights on, not all
        const on = this.lights++ % 3 !== 2;
        this.put(id, on ? "on" : "off", { supported_color_modes: ["color_temp"], ...(on ? { brightness: 200, color_mode: "color_temp", color_temp_kelvin: 2700 } : {}) });
        return;
      }
      case "climate":
      case "water_heater":
        // not every room is as warm as the next: the floor colours have something to show (#839)
        this.put(id, "heat", { hvac_modes: ["off", "heat"], hvac_action: "heating", current_temperature: DEMO_VALUES.room - DEMO_COOLER[this.climates++ % DEMO_COOLER.length], temperature: DEMO_VALUES.target, min_temp: 5, max_temp: 30 });
        return;
      case "media_player": {
        // a TV shows something, the first other player plays, the rest wait
        const tv = /tv/.test(kind);
        const playing = tv || this.media++ === 0;
        this.put(id, playing ? "playing" : "idle", { device_class: tv ? "tv" : "speaker", ...(playing ? { media_title: tv ? "Evening film" : "Evening mix", volume_level: 0.3 } : {}) });
        return;
      }
      case "switch":
      case "input_boolean":
      case "fan":
        this.put(id, "on");
        return;
      case "binary_sensor":
        // alarms and leak sensors stay calm
        this.put(id, "off", /smoke/.test(kind) ? { device_class: "smoke" } : /water|leak/.test(kind) ? { device_class: "moisture" } : {});
        return;
      case "cover":
        this.put(id, "open", { current_position: 100 });
        return;
      case "lock":
        this.put(id, "locked");
        return;
      case "camera":
        this.put(id, "idle", { entity_picture: DEMO_VIEW });
        return;
      case "vacuum":
        this.put(id, "docked", { battery_level: 100 });
        return;
      case "sensor":
        this.sensor(id, kind);
        return;
      // people, trackers and the rest: no made-up state
    }
  }

  /** A sensor whose role the link does not tell: by what the item is or what its id says. */
  private sensor(id: string, type: string): void {
    if (/power|_w$/.test(id)) this.watts(id, loadOf(type || id));
    else if (/temp/.test(id) || (type && isThermostatItem(type))) this.put(id, DEMO_VALUES.room, TEMPERATURE);
    else if (/humid/.test(id)) this.put(id, 50, { device_class: "humidity", unit_of_measurement: "%" });
    else if (/battery|soc|level/.test(id) || /car|leaf|vehicle/.test(type)) this.put(id, DEMO_VALUES.car, PERCENT_BATTERY);
    else this.put(id, "ok");
  }

  /** The power sensors of a meter, an inverter or a battery (signs as the plan reads them). */
  energy(f: Furniture, w: { grid: number; battery: number; solar: number }, b: Building): void {
    const role = energyRole(f.type);
    if (role === "meter") {
      // a meter with its own export sensor: the power sensor is the import only
      if (linked(f.export)) {
        this.watts(f.export, Math.max(0, -w.grid));
        if (linked(f.power)) this.watts(f.power, Math.max(0, w.grid));
      } else if (linked(f.power)) this.watts(f.power, b.energy.grid_invert ? -w.grid : w.grid);
    } else if (role === "inverter" || role === "solar") {
      if (linked(f.power)) this.watts(f.power, w.solar);
    } else if (role === "home_battery") {
      // a battery with a separate charging sensor: nothing out, the charge in
      if (linked(f.charge)) {
        this.watts(f.charge, -w.battery);
        if (linked(f.power)) this.watts(f.power, 0);
      } else if (linked(f.power)) this.watts(f.power, b.energy.battery_invert ? -w.battery : w.battery);
    }
  }
}

const RAD = Math.PI / 180;

/**
 * What the demo's panels make now (W, in steps of 100, so that the rounded values on the page add up too), from Home
 * Assistant's own sun (`sun.sun`, also a replayed one): nothing while it is below the horizon, the most when it stands as
 * high as it gets that day. How high that is follows from where it stands now and the home's latitude, so noon is the peak
 * in winter too. A Home Assistant without a sun shows the peak.
 */
export function demoSolar(sun: HassEntity | undefined, latitude = 50, most: number = DEMO_POWER.solar): number {
  if (!sun || sun.state === "unavailable" || sun.state === "unknown") return most;
  if (sun.state === "below_horizon") return 0;
  const { elevation, azimuth } = sun.attributes;
  if (typeof elevation !== "number" || typeof azimuth !== "number") return most;
  if (elevation <= 0) return 0;
  const lat = latitude * RAD;
  const el = elevation * RAD;
  const declination = Math.asin(Math.min(1, Math.max(-1, Math.sin(lat) * Math.sin(el) + Math.cos(lat) * Math.cos(el) * Math.cos(azimuth * RAD))));
  const share = Math.min(1, Math.sin(el) / Math.max(Math.sin(el), Math.cos(lat - declination)));
  return Math.round((most * share) / 100) * 100;
}

/**
 * Where the house's power comes from at that solar power (W, grid + solar + battery = house; + is import and
 * discharging): what is left over charges the battery and then goes out to the grid; what is missing comes from the
 * battery and then from the grid. A car charges only on what the panels make more than the house needs.
 */
export function demoBalance(solar: number, hasBattery: boolean, hasCar = false): { grid: number; battery: number; solar: number; car: number } {
  const car = hasCar && solar >= DEMO_POWER.house + DEMO_POWER.car ? DEMO_POWER.car : 0;
  const need = DEMO_POWER.house + car - solar;
  const battery = hasBattery ? Math.min(DEMO_POWER.batteryGive, Math.max(-DEMO_POWER.batteryCharge, need)) : 0;
  return { solar, battery, grid: need - battery, car };
}

/** The demo's car is measured: its charger has a power sensor. */
const cars = (b: Building): Furniture[] => b.floors.flatMap((f) => f.furniture).filter((f) => energyRole(f.type) === "wallbox" && linked(f.power));
const most = (b: Building): number => DEMO_POWER.solar + (cars(b).length ? DEMO_POWER.car : 0);

const cache = new WeakMap<Building, { solar: number; out: Map<string, HassEntity> }>();

/**
 * The demo states of a plan's linked entities by entity id, whether Home Assistant has them or not, while the panels
 * make `solar` watts. Memoised per plan; a state that is the same at another solar power stays the same object.
 */
export function demoStates(b: Building, solar: number = most(b)): Map<string, HassEntity> {
  const hit = cache.get(b);
  if (hit?.solar === solar) return hit.out;
  const d = new DemoStates();
  const e = b.energy;
  const furniture = b.floors.flatMap((f) => f.furniture);
  const hasBattery = linked(e.battery) || furniture.some((f) => energyRole(f.type) === "home_battery" && (linked(f.power) || linked(f.charge)));
  const { grid, battery, car } = demoBalance(solar, hasBattery, cars(b).length > 0);

  // the balance sensors of the plan's energy settings first
  if (linked(e.grid)) d.watts(e.grid, e.grid_invert ? -grid : grid);
  if (linked(e.solar)) d.watts(e.solar, solar);
  if (linked(e.battery)) d.watts(e.battery, e.battery_invert ? -battery : battery);
  if (linked(e.battery_soc)) d.put(e.battery_soc, DEMO_VALUES.soc, PERCENT_BATTERY);
  if (linked(e.consumption)) d.watts(e.consumption, DEMO_POWER.house + car);
  if (linked(e.tariff)) d.put(e.tariff, DEMO_VALUES.tariff, { unit_of_measurement: "GBP/kWh" });

  // the energy devices: several inverters share the solar power
  const inverters = furniture.filter((f) => (energyRole(f.type) === "inverter" || energyRole(f.type) === "solar") && linked(f.power)).length;
  for (const f of furniture) d.energy(f, { grid, battery, solar: solar / Math.max(1, inverters) }, b);

  // the roof's solar fields: the panels' power by their number of modules
  const fields = (b.settings.roof?.solar ?? []).filter((s) => linked(s.entity));
  const modules = fields.reduce((n, s) => n + modulesOf(s), 0) || 1;
  for (const s of fields) d.watts(s.entity!, (solar * modulesOf(s)) / modules);

  for (const [i, f] of cars(b).entries()) {
    d.watts(f.power!, i ? 0 : car);
    if (linked(f.entity)) d.put(f.entity, car && !i ? "on" : "off");
  }

  // a room has one temperature: the sensor beside a radiator valve tells what the valve does
  for (const f of furniture) {
    if (!linked(f.entity) || domainOf(f.entity) !== "climate") continue;
    d.main(f.entity, f.type);
    const now = d.out.get(f.entity)?.attributes.current_temperature;
    for (const id of [f.state_entity, f.state_entity2, f.extra, f.room_sensor]) if (typeof now === "number" && linked(id) && domainOf(id) === "sensor" && /temp/.test(id)) d.put(id, now, TEMPERATURE);
  }
  // everything else the items link
  for (const f of furniture) {
    if (linked(f.entity)) d.main(f.entity, f.type);
    if (linked(f.power)) d.watts(f.power, loadOf(f.type));
    for (const id of [f.state_entity, f.state_entity2, f.extra]) if (linked(id)) d.main(id, f.type);
    if (linked(f.heat_sensor)) d.put(f.heat_sensor, "on", { device_class: "heat" });
    if (linked(f.soc)) d.put(f.soc, DEMO_VALUES.soc, PERCENT_BATTERY);
    if (linked(f.car?.soc)) d.put(f.car.soc, DEMO_VALUES.car, PERCENT_BATTERY);
    for (const id of [f.car?.charging, f.car?.plugged, f.car?.lock, f.car?.climate]) if (linked(id)) d.main(id, f.type);
    if (linked(f.room_sensor)) d.put(f.room_sensor, DEMO_VALUES.room, TEMPERATURE);
  }
  // what doors, rooms and the settings listen to rests: the garage and every door shut, all dry and still, blinds up
  const rests = (kind: string | undefined, ...ids: (string | null | undefined)[]) => {
    for (const id of ids) if (linked(id)) d.put(id, "off", { device_class: kind });
  };
  for (const f of b.floors) {
    for (const o of f.openings) {
      if (o.type === "garage" && linked(o.cover)) d.put(o.cover, "closed", { current_position: 0 });
      for (const id of [o.cover, o.lock]) if (linked(id)) d.main(id, null);
      rests(o.type === "window" ? "window" : "door", o.contact, o.contact2);
    }
    for (const { live } of f.rooms) {
      rests("moisture", live?.leak);
      rests("motion", live?.motion);
    }
  }
  rests(undefined, e.cheap_rate, b.settings.director?.doorbell_entity);
  // devices placed straight from Home Assistant
  for (const floor of b.floors) for (const p of floor.placements) if (linked(p.entity_id)) d.main(p.entity_id, null);
  for (const [id, was] of hit?.out ?? []) if (d.out.get(id)?.state === was.state) d.out.set(id, was);
  cache.set(b, { solar, out: d.out });
  return d.out;
}

/** Sent on the window when a demo device has done what it was told: whoever shows it asks for the states again. */
export const DEMO_EVENT = "fp3d-demo";
/** A robot vacuum's services, and the state each leads to. */
const ROBOT: Record<string, string> = { start: "cleaning", pause: "paused", stop: "idle", return_to_base: "returning" };
/** How long its way back to the dock takes (ms). */
const ROBOT_HOME = 15_000;
/** The demo devices that were told to do something, for as long as the page is open: nothing of it is saved. */
const told = new Map<string, { state: string; last_changed: string }>();

function tell(id: string, state: string): void {
  const now = { state, last_changed: new Date().toISOString() };
  told.set(id, now);
  made = new WeakMap();
  globalThis.window?.dispatchEvent(new Event(DEMO_EVENT));
  if (state === "returning") {
    const timer = setTimeout(() => told.get(id) === now && tell(id, "docked"), ROBOT_HOME);
    (timer as { unref?: () => void }).unref?.();
  }
}

/** The demo states with what the devices were told since. */
function nowStates(demo: Map<string, HassEntity>): Map<string, HassEntity> {
  if (![...told.keys()].some((id) => demo.has(id))) return demo;
  const out = new Map(demo);
  for (const [id, now] of told) {
    const st = out.get(id);
    if (st) out.set(id, { ...st, ...now });
  }
  return out;
}

let made = new WeakMap<HomeAssistant, { building: Building; out: HomeAssistant }>();
const shown = new WeakMap<HomeAssistant, Map<string, HassEntity>>();

/** Whether the viewer shows the demo's own state for an entity (not a real one). */
export function isDemoState(hass: HomeAssistant, id: string): boolean {
  const demo = shown.get(hass);
  return !!demo && hass.states[id] === demo.get(id);
}

/** Whether a hass shows any demo state (the viewer can say so). */
export function showsDemo(hass: HomeAssistant | null | undefined): boolean {
  return !!hass && shown.has(hass);
}

/**
 * Home Assistant as the viewer of `building` should see it: the live object for an ordinary home; for a demo home
 * the live states plus a demo state for every linked entity that is missing or unavailable. Service calls
 * that only aim at demo entities do nothing (there is nothing to switch), but a robot vacuum starts, pauses and drives
 * home; the rest reach Home Assistant.
 */
export function withDemo(hass: HomeAssistant, building: Building | null | undefined): HomeAssistant {
  if (!building?.settings?.demo) return hass;
  // read on every call: the page notes what it reads, and renders again when the sun has moved (hass-watch.ts)
  const sun = hass.states["sun.sun"];
  // one demo hass per live update and plan: the panel asks on every render, the viewer compares the object
  const last = made.get(hass);
  if (last?.building === building) return last.out;
  const demo = nowStates(demoStates(building, demoSolar(sun, hass.config?.latitude, most(building))));
  let states = hass.states;
  for (const [id, st] of demo) {
    const live = hass.states[id];
    if (live && live.state !== "unavailable" && live.state !== "unknown") continue;
    if (states === hass.states) states = { ...hass.states };
    states[id] = st;
  }
  let out = hass;
  if (states !== hass.states) {
    out = { ...hass, states };
    out.callService = async (domain, service, data) => {
      if (!onlyDemo(out, data)) return hass.callService(domain, service, data);
      if (domain === "vacuum" && ROBOT[service]) for (const id of [data!.entity_id as string | string[]].flat()) tell(id, ROBOT[service]!);
      return undefined;
    };
    shown.set(out, demo);
  }
  made.set(hass, { building, out });
  return out;
}

function onlyDemo(hass: HomeAssistant, data: Record<string, unknown> | undefined): boolean {
  const target = data?.entity_id;
  const ids = typeof target === "string" ? [target] : Array.isArray(target) ? target.filter((v): v is string => typeof v === "string") : [];
  return ids.length > 0 && ids.every((id) => isDemoState(hass, id));
}
