// The made-up homes and readings of the power flow's pictures (render-flow.mjs) and of the test that measures its cables
// (src/flow-homes.test.ts). Every name and number here is invented.
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Watts: sun, battery (+ gives), grid (+ buys), the battery's charge, the car, then the house's things. */
const W = (sun, battery, grid, soc, car, things) => ({ sun, battery, grid, soc, car, things });
export const CASES = {
  noon: W(5210, -1840, -1950, 81, 0, { washing_machine: 610, fridge: 95, office_pc: 265, boiler: 38, lounge_tv: 0, oven: 0, hob: 0, tumble_dryer: 0, router: 14, ensuite_towel_rail: 0, coffee_machine: 210 }),
  evening: W(0, 2350, 1180, 46, 0, { oven: 1720, hob: 640, lounge_tv: 165, office_pc: 240, fridge: 110, boiler: 92, router: 14, tumble_dryer: 0, washing_machine: 0, ensuite_towel_rail: 145, coffee_machine: 0 }),
  night: W(0, 0, 312, 9, 0, { fridge: 96, boiler: 41, router: 14, office_pc: 58, lounge_tv: 7, oven: 0, hob: 0, tumble_dryer: 0, washing_machine: 0, ensuite_towel_rail: 0, coffee_machine: 0 }),
  car: W(820, 1450, 6120, 63, 7180, { oven: 0, hob: 0, lounge_tv: 150, office_pc: 215, fridge: 104, boiler: 60, router: 14, tumble_dryer: 0, washing_machine: 390, ensuite_towel_rail: 0, coffee_machine: 0 }),
};
/** A second consumer unit in the garage: the inverter, the battery, the car and the garage's own things hang there. */
CASES.boardsnoon = CASES.noon;
CASES.boardsevening = CASES.evening;
CASES.boardsnight = W(0, -2900, 10480, 38, 7180, { ...CASES.night.things, tumble_dryer: 0 });
/** A made-up home: heat pump and car charger outside, the sun and two batteries on the garage's unit. */
const ATTIC = { oven: 0, hob: 0, lounge_tv: 0, office_pc: 0, fridge: 95, boiler: 0, router: 14, tumble_dryer: 0, washing_machine: 0, ensuite_towel_rail: 0, coffee_machine: 0, heat_pump: 0, porch_lights: 0 };
CASES.atticnoon = W(2310, -880, -20, 58, 0, { ...ATTIC, washing_machine: 480, office_pc: 260, heat_pump: 420, coffee_machine: 0 });
CASES.atticevening = W(0, 3040, 0, 47, 0, { ...ATTIC, oven: 1620, hob: 0, heat_pump: 640, lounge_tv: 180, office_pc: 0, porch_lights: 26 });
CASES.atticnight = W(0, -3520, 10980, 41, 6410, { ...ATTIC, tumble_dryer: 640, porch_lights: 26, office_pc: 58 });
/** The inverter, the battery and the car on one circuit of the garage's board: by the circuit's room, or each by name. */
Object.assign(CASES, { roomcirc: CASES.evening, roomcircnoon: CASES.noon, roomcircnight: CASES.boardsnight, expcirc: CASES.evening, expcircnight: CASES.boardsnight });
/** A third board behind the garage's, one on the floor above, a sensor on the feed that counts the other way, one circuit for the whole house. */
Object.assign(CASES, { three: CASES.evening, threenight: CASES.boardsnight, upboard: CASES.evening, feedsensor: CASES.boardsnight, allhouse: CASES.evening });
CASES.unset = CASES.evening;
CASES.nometer = CASES.evening;
CASES.nosensor = CASES.evening;
/** The Sample Home as it comes, with the demo's own energy (src/demo.ts) while the sun stands there: height and direction in degrees. */
export const SUN = { samplenoon: [15, 180], sampleevening: [-12, 262], samplemorning: [7, 138] };

/** Which item of the scene each thing is (the end of its type). */
const ITEM = { washing_machine: ":washing_machine", fridge: ":american_fridge_freezer", office_pc: ":pc_tower", lounge_tv: "tv_wall", tumble_dryer: "dryer", router: ":router", ensuite_towel_rail: "towel_rail_500_1200_anthracite", coffee_machine: ":espresso_machine" };

/** The plan of a case with its readings. `plan`: the live demo's scene (tools/demo-scene.mjs), changed on the spot. */
export function flowCase(name, plan, root) {
  if (SUN[name]) {
    const [elevation, azimuth] = SUN[name];
    const watts = plan.floors.flatMap((f) => f.furniture).map((i) => i.power).concat(plan.settings.roof.solar.map((s) => s.entity)).filter(Boolean);
    return { plan, states: { ...Object.fromEntries(watts.map((id) => [id, "unavailable"])), "sun.sun": { state: elevation > 0 ? "above_horizon" : "below_horizon", attributes: { elevation, azimuth } } } };
  }
  const c = CASES[name];
  bare(plan);
  const items = plan.floors.flatMap((f) => f.furniture);
  const states = {};
  const watts = (id, w) => (states[`sensor.sample_${id}_power`] = w);
  for (const [thing, w] of Object.entries(c.things)) {
    if (ITEM[thing]) items.find((i) => i.type.endsWith(ITEM[thing])).power = `sensor.sample_${thing}_power`;
    watts(thing, w);
  }
  items.find((i) => i.type.endsWith(":zappi_charger_tethered")).power = "sensor.sample_car_charger_power";
  watts("car_charger", c.car);
  watts("solar", c.sun), watts("battery", c.battery), watts("grid", c.grid), watts("house", c.sun + c.battery + c.grid);
  const battery = items.find((i) => i.type.endsWith(":givenergy_battery_9"));
  battery.soc = "sensor.sample_battery_soc";
  states["sensor.sample_battery_soc"] = c.soc;
  plan.opening_links_saved = true;
  items.find((i) => i.type.endsWith(ITEM.router)).name = "Router";
  if (/^boards/.test(name)) {
    const main = items.find((i) => i.type.endsWith(":consumer_unit_10"));
    const garage = plan.floors[0];
    garage.furniture.push({ ...main, id: "sample_garage_board", name: "Garage board", x: 2.93, z: 4.4, rotation: (main.rotation + 180) % 360, power: null, fed_by: main.id });
    main.name = "Main board";
    for (const i of items) if (/:(givenergy_inverter_ac|zappi_charger_tethered)$/.test(i.type)) i.board = "sample_garage_board";
    plan.energy.circuits = [{ id: "c-kitchen", name: "Kitchen", rooms: [garage.rooms.find((r) => /kitchen/i.test(r.name)).id] }, { id: "c-up", name: "Upstairs", rooms: plan.floors[1].rooms.map((r) => r.id) }, { id: "c-garage", name: "Garage sockets", board: "sample_garage_board", rooms: [garage.rooms.find((r) => /garage/i.test(r.name)).id] }];
  }
  if (/^attic/.test(name)) attic(plan, items, states, c, root);
  if (/^(roomcirc|expcirc|three|upboard|feedsensor|allhouse)/.test(name)) trees(name, plan, items, states);
  if (name === "unset") {
    const main = items.find((i) => i.type.endsWith(":consumer_unit_10"));
    plan.floors[0].furniture.push({ ...main, id: "sample_garage_board", name: "Garage board", x: 2.93, z: 4.4, rotation: 90, power: null });
  }
  if (name === "nometer") {
    for (const f of plan.floors) f.furniture = f.furniture.filter((i) => !/:(consumer_unit_10|ct_clamp_box)$/.test(i.type));
    plan.energy.grid = "sensor.sample_grid_power";
  }
  if (name === "nosensor") {
    for (const i of items) for (const k of ["power", "soc", "charge", "export"]) delete i[k];
    for (const f of plan.settings.roof.solar ?? []) delete f.entity;
    for (const id of Object.keys(states)) delete states[id];
  }
  return { plan, states };
}

/** The scene without its boards and circuits: each case says itself what hangs where. */
function bare(plan) {
  // their inverter and battery hang on the garage's outer wall
  for (const f of plan.floors) for (const i of f.furniture) {
    if (i.type.endsWith(":givenergy_inverter_ac")) Object.assign(i, { x: 0.085, z: 6.45, rotation: 270 });
    if (i.type.endsWith(":givenergy_battery_9")) Object.assign(i, { x: 0.11, z: 7.25, rotation: 270 });
    if (i.type.endsWith(":bike_wall_rack_horizontal")) Object.assign(i, { x: 2.635, z: 5.2, rotation: 90 });
  }
  for (const f of plan.floors) {
    f.furniture = f.furniture.filter((i) => !i.fed_by);
    for (const i of f.furniture) delete i.board, delete i.circuit;
  }
  plan.energy.circuits = [];
  const main = plan.floors[0].furniture.find((i) => i.type.endsWith(":consumer_unit_10"));
  delete main.name;
  Object.assign(main, { x: 0.055, z: 1.5, rotation: 270 });
}

function trees(name, plan, items, states) {
  const main = items.find((i) => i.type.endsWith(":consumer_unit_10"));
  main.name = "Main board";
  const [ground, first] = plan.floors;
  const room = (re) => ground.rooms.find((r) => re.test(r.name)).id;
  const sub = { ...main, id: "sample_garage_board", name: "Garage board", x: 2.93, z: 4.4, rotation: (main.rotation + 180) % 360, power: null, fed_by: main.id };
  ground.furniture.push(sub);
  const garage = { id: "c-garage", name: "Garage circuit", board: sub.id };
  const circuits = [garage];
  if (/^roomcirc/.test(name)) garage.rooms = [room(/garage/i)];
  else for (const i of items) if (/:(givenergy_inverter_ac|zappi_charger_tethered)$/.test(i.type)) Object.assign(i, /^expcirc/.test(name) ? { circuit: garage.id } : { board: sub.id });
  if (/^three/.test(name)) {
    ground.furniture.push({ ...sub, id: "sample_office_board", name: "Garden office board", x: 12.2, z: 6.4, fed_by: sub.id });
    circuits.push({ id: "c-office", name: "Office", board: "sample_office_board", rooms: [room(/office/i)] }, { id: "c-kitchen", name: "Kitchen", rooms: [room(/kitchen/i)] });
  }
  if (name === "upboard") {
    first.furniture.push({ ...sub, id: "sample_up_board", name: "Upstairs board", x: 5, z: 5, fed_by: main.id });
    circuits.push({ id: "c-up", name: "Upstairs", board: "sample_up_board", rooms: first.rooms.map((r) => r.id) });
  }
  if (name === "feedsensor") Object.assign(sub, { power: "sensor.sample_feed_power", feed_invert: true }), (states["sensor.sample_feed_power"] = -10200);
  if (name === "allhouse") circuits.push({ id: "c-all", name: "House", rooms: plan.floors.flatMap((f) => f.rooms.filter((r) => !/garage/i.test(r.name)).map((r) => r.id)) });
  plan.energy.circuits = circuits;
}

function attic(plan, items, states, c, root) {
  const [ground, first] = plan.floors;
  const room = (f, name) => f.rooms.find((r) => r.name === name).id;
  const by = (end) => items.find((i) => i.type.endsWith(end));
  const add = (like, more) => (ground.furniture.push({ ...like, ...more }), ground.furniture.at(-1));
  const main = Object.assign(by(":consumer_unit_10"), { name: "Main board", x: 7.93, z: 6, rotation: 90 });
  add(main, { id: "sample_garage_board", name: "Garage board", x: 2.93, z: 7.5, rotation: 90, power: null, fed_by: main.id });
  const own = { board: "sample_garage_board" };
  ground.furniture = ground.furniture.filter((i) => !i.type.endsWith(":ct_clamp_box"));
  // up under the garage's roof
  Object.assign(by(":givenergy_inverter_ac"), { x: 1.5, z: 5.2, rotation: 0, mount_y: 2.62, ...own });
  const one = Object.assign(by(":givenergy_battery_9"), { x: 1.1, z: 6.3, rotation: 0, mount_y: 2.62, power: "sensor.sample_battery_1_power" });
  add(one, { id: "sample_battery_2", x: 1.9, z: 6.3, power: "sensor.sample_battery_2_power" });
  states["sensor.sample_battery_1_power"] = Math.round(c.battery * 0.52);
  states["sensor.sample_battery_2_power"] = c.battery - Math.round(c.battery * 0.52);
  Object.assign(by(":zappi_charger_tethered"), { x: 0.05, z: 8.19, rotation: 0, circuit: "c-car" });
  Object.assign(by(":nissan_leaf"), { x: 1.5, z: 10.7, ...own });
  const recipe = JSON.parse(readFileSync(join(root, "custom_components/home_3d/bundled_packs/amluto.devices.json"), "utf8")).items.find((i) => i.id === "heat_pump_outdoor_8kw");
  const type = "pack:amluto.devices:heat_pump_outdoor_8kw";
  plan.recipes[type] = { ...plan.recipes[main.type], item: recipe.id, recipe };
  ground.furniture.push({ id: "sample_heat_pump", type, name: "Heat pump", x: 12.75, z: 6.6, rotation: 90, w: recipe.size[0], d: recipe.size[1], h: recipe.size[2], power: "sensor.sample_heat_pump_power", circuit: "c-heat" });
  // the lamps at the front door hang on the circuit of the floor above
  Object.assign(ground.furniture.find((i) => i.type.endsWith(":outdoor_wall_light_lantern") && i.z > 8), { name: "Porch lights", power: "sensor.sample_porch_lights_power", circuit: "c-up" });
  plan.energy.circuits = [
    { id: "c-sockets", name: "Sockets", rooms: ["Lounge", "Hallway", "Home office", "Utility room"].map((n) => room(ground, n)) },
    { id: "c-kitchen", name: "Kitchen", rooms: [room(ground, "Kitchen-diner")] },
    { id: "c-up", name: "Upstairs", rooms: first.rooms.map((r) => r.id) },
    { id: "c-heat", name: "Heating" },
    { id: "c-garage", name: "Garage sockets", board: "sample_garage_board", rooms: [room(ground, "Garage")] },
    { id: "c-car", name: "Car charger", board: "sample_garage_board" },
    { id: "c-garden", name: "Garden", board: "sample_garage_board" },
  ];
  // the dryer stands in the garage here
  Object.assign(by("dryer"), { x: 2.6, z: 3, rotation: 90 });
  // from the roof down the outside of the house, round the corner over the garage's gate and in under its roof to the inverter
  const f = plan.settings.roof.solar[0];
  plan.settings.roof.cables = [{ id: `solar:${f.id}`, floor_id: ground.id, height: 2.6, points: [[3.35, 8.45], [3.1, 8.45], [2.3, 8.45], [2.3, 5.2]], heights: [5.1, 2.7, 2.7, 2.75] }];
}
