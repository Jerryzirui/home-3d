import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMO_POWER, demoSolar, demoStates, withDemo } from "./demo.ts";
import { deviceSensors, energySummary, fieldLevels, fieldPowers } from "./energy.ts";
import { demoHome } from "./demo-home.fixture.ts";
import type { HassEntity, HomeAssistant } from "./types.ts";
import { emptyBuilding, newFloor, normalizeBuilding, type Building } from "./model.ts";
import { setPacks, type PackItem } from "./packs.ts";
import { sunPosition } from "./sun-path.ts";

function hassWith(states: HassEntity[] = []): HomeAssistant {
  return {
    language: "en",
    connection: {} as HomeAssistant["connection"],
    callWS: async () => undefined as never,
    callService: async () => "live",
    entities: {},
    states: Object.fromEntries(states.map((s) => [s.entity_id, s])),
  };
}

test("a demo home gives its missing lights fixed states, some of them on (#100)", () => {
  const hass = withDemo(hassWith(), demoHome());
  const lights = ["light.sample_lounge", "light.sample_kitchen", "light.sample_hall", "light.sample_lounge_floor"].map((id) => hass.states[id]);
  assert.ok(lights.every((s) => s && (s.state === "on" || s.state === "off")));
  assert.ok(lights.some((s) => s.state === "on"));
  assert.ok(lights.some((s) => s.state === "off"));
  const on = lights.find((s) => s.state === "on")!;
  assert.ok(Number(on.attributes.brightness) > 0);
});

test("an ordinary home gets no demo states: the very same hass comes back (#100)", () => {
  const live = hassWith();
  assert.equal(withDemo(live, demoHome(false)), live);
  assert.equal(withDemo(live, null), live);
});

test("a real entity always wins; only a missing or unavailable one gets the demo state (#100)", () => {
  const real = { entity_id: "light.sample_lounge", state: "off", attributes: {} };
  const gone = { entity_id: "light.sample_kitchen", state: "unavailable", attributes: {} };
  const hass = withDemo(hassWith([real, gone]), demoHome());
  assert.equal(hass.states["light.sample_lounge"], real);
  assert.equal(hass.states["light.sample_kitchen"].state, "on");
});

test("the demo hass is made once per update: the same live hass gives the same object and the same states (#100)", () => {
  const b = demoHome();
  const live = hassWith();
  const one = withDemo(live, b);
  assert.equal(withDemo(live, b), one);
  // a new live update keeps the demo state objects, so the 3D view sees no change in them
  const next = withDemo({ ...live, states: { ...live.states } }, b);
  assert.notEqual(next, one);
  assert.equal(next.states["light.sample_lounge"], one.states["light.sample_lounge"]);
});

test("the demo home's energy flows: solar producing, the battery charging, the house using power, some exported (#100)", () => {
  const b = demoHome();
  const hass = withDemo(hassWith(), b);
  const devices = deviceSensors(b);
  const sum = energySummary(hass, b, [], devices);
  assert.ok(sum.solar! >= 2000, `solar ${sum.solar}`);
  assert.ok(sum.battery! < 0, `battery ${sum.battery} (negative = charging)`);
  assert.ok(sum.grid! < 0, `grid ${sum.grid} (negative = export)`);
  assert.ok(sum.consumption! > 500, `consumption ${sum.consumption}`);
  assert.ok(sum.soc! > 20 && sum.soc! < 100, `soc ${sum.soc}`);
  // the roof field's own sensor carries the panels' power
  assert.ok(fieldPowers(hass, b, sum.solar).get("pv1")! > 0);
});

test("inverted grid and battery sensors get the sign the plan asks for (#100)", () => {
  const b = demoHome();
  b.energy = { ...b.energy, grid_invert: true, battery_invert: true };
  const sum = energySummary(withDemo(hassWith(), b), b, [], deviceSensors(b));
  assert.ok(sum.grid! < 0 && sum.battery! < 0);
});

test("the demo home's heating is on, the TV plays, the car charges and the room shows a temperature (#100)", () => {
  const hass = withDemo(hassWith(), demoHome());
  const trv = hass.states["climate.sample_lounge_trv"];
  assert.equal(trv.state, "heat");
  assert.equal(trv.attributes.hvac_action, "heating");
  assert.ok(Number(trv.attributes.temperature) > Number(trv.attributes.current_temperature));
  assert.equal(hass.states["media_player.sample_tv"].state, "playing");
  assert.equal(hass.states["input_boolean.sample_car_charging"].state, "on");
  assert.equal(hass.states["sensor.sample_lounge_temperature"].attributes.device_class, "temperature");
  assert.ok(Number(hass.states["sensor.sample_fridge_power"].state) > 0);
});

test("switching a demo device does nothing; a call for a real entity still reaches Home Assistant (#100)", async () => {
  const calls: string[] = [];
  const live = hassWith([{ entity_id: "light.real", state: "off", attributes: {} }]);
  live.callService = async (_d, _s, data) => calls.push(String(data?.entity_id));
  const hass = withDemo(live, demoHome());
  await hass.callService("light", "toggle", { entity_id: "light.sample_lounge" });
  await hass.callService("light", "toggle", { entity_id: ["light.sample_lounge", "light.real"] });
  assert.deepEqual(calls, ["light.sample_lounge,light.real"]);
  assert.equal(hass.states["light.sample_lounge"].state, "on");
});

test("once every device is real the demo adds nothing: the live hass comes back (#100)", () => {
  const b = demoHome();
  const everything = [...demoStates(b).keys()].map((id) => ({ entity_id: id, state: "5", attributes: {} }));
  const live = hassWith(everything);
  assert.equal(withDemo(live, b), live);
});

test("pack energy devices and a pack radiator with a TRV get their demo roles too (#100)", () => {
  const pi = (id: string, family: string): PackItem => ({ id, name: { en: id }, size: [0.5, 0.2, 0.6], group: "energy", family, electric: true, parts: [{ shape: "box", x: 0, z: 0, w: 1, d: 1, y: 0, h: 1, color: "white" }] });
  setPacks([{ id: "test.demo", name: "Demo", publisher: "test", items: [pi("hybrid", "inverter"), pi("battery", "home_battery"), pi("cu", "consumer_unit"), pi("trv", "radiator_trv")] }] as never);
  try {
    const b = demoHome();
    const f = b.floors[0];
    f.furniture = [
      { ...f.furniture[0], id: "inv", type: "pack:test.demo:hybrid", entity: null, power: "sensor.sample_inverter_power" },
      { ...f.furniture[0], id: "bat", type: "pack:test.demo:battery", entity: null, power: "sensor.sample_battery_power", soc: "sensor.sample_battery_soc" },
      { ...f.furniture[0], id: "cu", type: "pack:test.demo:cu", entity: null, power: "sensor.sample_house_power" },
      { ...f.furniture[0], id: "trv", type: "pack:test.demo:trv", entity: "climate.sample_bedroom_trv", state_entity: "sensor.sample_bedroom_trv_reading" },
    ];
    b.settings.roof = { ...b.settings.roof, solar: [] } as never;
    const hass = withDemo(hassWith(), b);
    const sum = energySummary(hass, b, [], deviceSensors(b));
    assert.ok(sum.solar! > 0 && sum.battery! < 0 && sum.grid! < 0, JSON.stringify(sum));
    assert.equal(hass.states["climate.sample_bedroom_trv"].attributes.hvac_action, "heating");
    // the TRV's own reading is a temperature, though its id does not say so
    assert.equal(hass.states["sensor.sample_bedroom_trv_reading"].attributes.device_class, "temperature");
  } finally {
    setPacks([]);
  }
});

test("a demo home's doors, blinds and room sensors have a calm state too: the garage and the front door shut, the blind up (#869)", () => {
  const b = demoHome();
  const floor = b.floors[0]!;
  const wall = { room_id: floor.rooms[0]!.id, edge: 0, offset: 0, width: 1, sill: 0, height: 2 };
  floor.openings = [
    { ...wall, id: "o1", type: "garage", cover: "cover.sample_garage" },
    { ...wall, id: "o2", type: "window", cover: "cover.sample_blind", contact: "binary_sensor.sample_window" },
    { ...wall, id: "o3", type: "door", contact: "binary_sensor.sample_door", lock: "lock.sample_door" },
  ] as unknown as typeof floor.openings;
  floor.rooms[0]!.live = { leak: "binary_sensor.sample_leak", motion: "binary_sensor.sample_motion" };
  b.energy.cheap_rate = "binary_sensor.sample_cheap";
  b.settings.director = { doorbell_entity: "binary_sensor.sample_bell" } as typeof b.settings.director;
  const states = demoStates(b);
  const says = (id: string) => [states.get(id)?.state, states.get(id)?.attributes.device_class];
  assert.equal(says("cover.sample_garage")[0], "closed");
  assert.equal(says("cover.sample_blind")[0], "open");
  assert.deepEqual(says("binary_sensor.sample_window"), ["off", "window"]);
  assert.deepEqual(says("binary_sensor.sample_door"), ["off", "door"]);
  assert.equal(says("lock.sample_door")[0], "locked");
  assert.deepEqual(says("binary_sensor.sample_leak"), ["off", "moisture"]);
  assert.deepEqual(says("binary_sensor.sample_motion"), ["off", "motion"]);
  assert.equal(says("binary_sensor.sample_cheap")[0], "off");
  assert.equal(says("binary_sensor.sample_bell")[0], "off");
  // a placed camera has a drawn picture, so its page is not empty
  assert.match(String(demoStates({ ...b, floors: [{ ...floor, placements: [{ entity_id: "camera.sample_door", x: 0, z: 0 }] as never }] }).get("camera.sample_door")?.attributes.entity_picture), /^data:image\/svg/);
});

// ------------------------------------------------------------------------- the energy follows the time of day (#869)

const LONDON = { latitude: 51.5, longitude: -0.1 };
/** Home Assistant at a moment (UTC): its sun stands where it does then, in London. */
function hassAt(iso: string, place = LONDON): HomeAssistant {
  const { elevation, azimuth } = sunPosition(Date.parse(iso), place.latitude, place.longitude);
  const sun = { entity_id: "sun.sun", state: elevation > -0.833 ? "above_horizon" : "below_horizon", attributes: { elevation, azimuth } };
  return { ...hassWith([sun]), config: place };
}
/** What the page shows at a moment; whatever the time, it must add up. */
function shownAt(iso: string, b = demoHome()) {
  const hass = withDemo(hassAt(iso), b);
  const e = energySummary(hass, b, [], deviceSensors(b));
  const [grid, solar, battery, consumption] = [e.grid!, e.solar!, e.battery!, e.consumption!];
  assert.equal(grid + solar + battery, DEMO_POWER.house, `${iso}: ${JSON.stringify(e)}`);
  assert.equal(consumption, DEMO_POWER.house, iso);
  // never charging from the grid, never giving away what the house needs
  assert.ok(!(battery < 0 && grid > 0) && !(battery > 0 && grid < 0), `${iso}: ${JSON.stringify(e)}`);
  const field = fieldPowers(hass, b, solar);
  assert.equal(field.get("pv1"), solar, iso);
  return { grid, solar, battery, glow: fieldLevels(b, field).get("pv1")! };
}

test("at night the demo's panels rest and do not glow; the battery and the grid carry the house (#869)", () => {
  for (const at of ["2026-12-27T03:45:00Z", "2026-12-27T00:00:00Z", "2026-06-21T01:00:00Z"]) assert.deepEqual(shownAt(at), { grid: 500, solar: 0, battery: 1500, glow: 0 });
});

test("in the morning the demo's sun helps, and the battery gives the rest (#869)", () => {
  const { solar, battery, grid, glow } = shownAt("2026-12-27T09:00:00Z");
  assert.ok(solar > 500 && solar < 2000, `solar ${solar}`);
  assert.ok(battery > 0 && glow > 0);
  assert.equal(grid, 0);
});

test("at noon the demo's panels make the most: the house runs on them, the battery charges and the rest goes out, in winter and summer (#869)", () => {
  assert.deepEqual({ ...shownAt("2026-12-27T12:01:00Z"), glow: 1 }, { grid: -400, solar: 3600, battery: -1200, glow: 1 });
  assert.deepEqual({ ...shownAt("2026-06-21T12:02:00Z"), glow: 1 }, { grid: -400, solar: 3600, battery: -1200, glow: 1 });
  assert.ok(shownAt("2026-12-27T12:01:00Z").glow > shownAt("2026-12-27T09:00:00Z").glow);
});

test("in the evening the demo's sun is gone again, and the day is one curve up and down (#869)", () => {
  assert.deepEqual(shownAt("2026-12-27T19:00:00Z"), { grid: 500, solar: 0, battery: 1500, glow: 0 });
  assert.ok(shownAt("2026-06-21T19:00:00Z").battery > 0, "a low sun in summer: the battery helps");
  for (const day of ["2026-12-27", "2026-06-21"]) {
    const curve = Array.from({ length: 96 }, (_, i) => shownAt(new Date(Date.parse(`${day}T00:00:00Z`) + i * 900_000).toISOString()).solar);
    const top = curve.indexOf(Math.max(...curve));
    assert.ok(curve.every((w, i) => i === 0 || (i <= top ? w >= curve[i - 1]! : w <= curve[i - 1]!)), `${day}: ${curve.join(" ")}`);
    assert.deepEqual([curve[0], curve[top], curve[95]], [0, DEMO_POWER.solar, 0]);
  }
});

test("a demo home without a battery takes from the grid at night and gives to it at noon (#869)", () => {
  const b = demoHome();
  b.floors[0].furniture = b.floors[0].furniture.filter((f) => f.type !== "home_battery");
  const at = (iso: string) => energySummary(withDemo(hassAt(iso), b), b, [], deviceSensors(b));
  assert.deepEqual([at("2026-12-27T03:45:00Z").grid, at("2026-12-27T12:01:00Z").grid], [2000, -1600]);
});

test("the demo's sun: south of the equator too; without a sun, or without where it stands, the panels make the most (#869)", () => {
  const sydney = { latitude: -33.9, longitude: 151.2 };
  const sun = (iso: string) => hassAt(iso, sydney).states["sun.sun"];
  assert.equal(demoSolar(sun("2026-12-27T01:57:00Z"), sydney.latitude), DEMO_POWER.solar);
  assert.equal(demoSolar(sun("2026-12-27T13:00:00Z"), sydney.latitude), 0);
  assert.equal(demoSolar(undefined), DEMO_POWER.solar);
  assert.equal(demoSolar({ entity_id: "sun.sun", state: "above_horizon", attributes: {} }), DEMO_POWER.solar);
  assert.equal(demoSolar({ entity_id: "sun.sun", state: "below_horizon", attributes: {} }), 0);
});

test("when the demo's sun moves, only the energy states are new; an ordinary home and a real sensor stay as they are (#869)", () => {
  const b = demoHome();
  const [night, noon] = ["2026-12-27T03:45:00Z", "2026-12-27T12:01:00Z"].map((t) => hassAt(t));
  const [a, z] = [withDemo(night, b), withDemo(noon, b)];
  const changed = Object.keys(z.states).filter((id) => id !== "sun.sun" && a.states[id] !== z.states[id]);
  assert.deepEqual(changed.sort(), ["sensor.sample_battery_power", "sensor.sample_grid_power", "sensor.sample_pv_power", "sensor.sample_roof_south_power"]);
  assert.equal(withDemo(noon, demoHome(false)), noon);
  const real = { entity_id: "sensor.sample_pv_power", state: "1234", attributes: { unit_of_measurement: "W" } };
  assert.equal(withDemo({ ...night, states: { ...night.states, [real.entity_id]: real } }, b).states[real.entity_id], real);
});

test("the demo's robot vacuum does what it is told: it starts, pauses and drives home to its dock", async () => {
  const b = normalizeBuilding({ ...emptyBuilding(), settings: { ...emptyBuilding().settings, demo: true } } as Building);
  b.floors = [{ ...newFloor("f", "Ground", 0), furniture: [{ id: "r", type: "robot_vacuum", x: 1, z: 1, rotation: 0, w: 0.36, d: 0.5, h: 0.1, entity: "vacuum.sample_robot_vacuum" }] } as never];
  const live = { language: "en", states: {}, callService: async () => assert.fail("nothing reaches Home Assistant") } as unknown as HomeAssistant;
  const now = () => withDemo(live, b).states["vacuum.sample_robot_vacuum"]!;
  assert.equal(now().state, "docked");
  assert.equal(now().attributes.battery_level, 100);
  for (const [service, state] of [["start", "cleaning"], ["pause", "paused"], ["locate", "paused"], ["start", "cleaning"], ["return_to_base", "returning"]] as const) {
    await withDemo(live, b).callService("vacuum", service, { entity_id: "vacuum.sample_robot_vacuum" });
    assert.equal(now().state, state, service);
    assert.equal(now().attributes.friendly_name, "Robot vacuum");
  }
});
