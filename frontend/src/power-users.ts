// "What uses power now" (#810): the largest users of the house with their watts, then the rest, so that the list adds up
// to the total. A plug behind a measured circuit is counted once: the circuit shows what is left without it. The car's
// charger, the battery and the sources are not the house's own use and stand apart. Pure code, in watts.

import { circuitName } from "./board-names.ts";
import { dashboardName, type DashboardDevice } from "./energy-names.ts";
import { readPower, type Consumer, type EnergySummary } from "./energy.ts";
import { batteryNow, LEAST_WATTS } from "./fit-power.ts";
import { carSensor, isCar, realUsers } from "./house-use.ts";
import { translate, type I18nKey } from "./i18n.ts";
import type { Building } from "./model.ts";
import { cleanName, planName } from "./names.ts";
import { roomAt } from "./person-dots.ts";
import { powerBalance, type BalanceInput } from "./power-balance.ts";
import { unexplained, type SourceMix } from "./power-tree.ts";
import type { HomeAssistant } from "./types.ts";

export { batteryNow, LEAST_WATTS };

export interface PowerUser {
  /** The device to show; for a circuit its sensor. */
  id: string;
  name: string;
  room: string;
  watts: number;
  /** Where its power comes from. */
  mix: SourceMix;
}

export interface PowerNow {
  /** What the house itself uses, without the car; null: nothing tells it. */
  house: number | null;
  users: PowerUser[];
  /** The known users that the list leaves out, together. */
  others: { n: number; watts: number; mix: SourceMix } | null;
  /** The house's use that nothing measures; null: unknown or nothing. */
  rest: number | null;
  /** The car charger(s), when they work. */
  car: number;
}

/** What else the home tells of its sources (energy.ts, home-power.ts). */
export type PowerKnown = Pick<BalanceInput, "battery" | "fieldPower" | "devicePower">;

export function powerUsers(hass: HomeAssistant, b: Building, all: readonly Consumer[], summary: EnergySummary | null, limit = 5, dashboard: readonly DashboardDevice[] | null = null, more: PowerKnown = {}): PowerNow {
  const consumers = realUsers(hass, b, all);
  const known: EnergySummary = summary ?? { grid: null, solar: null, battery: null, soc: null, tariff: null, consumption: null };
  const plan = powerBalance({ ...more, building: b, consumers, summary: known, read: (id, invert) => readPower(hass.states[id], invert), carSensor: carSensor(hass, b), anywhere: true })!;
  const mixOf = (board: string) => plan.tree.boards.get(board)!.mix;
  const inCar = carSensor(hass, b);
  const users: (PowerUser & { part: boolean })[] = [];
  for (const [i, x] of plan.things.entries()) {
    const c = x.kind === "device" ? consumers[plan.things.slice(0, i).filter((y) => y.kind === "device").length]! : null;
    // (what the way into the battery and out of it takes is no user)
    if (!c && (x.kind !== "rest" || x.source)) continue;
    const sensor = c?.powerEntity ?? x.circuit!.sensor!;
    if (c ? isCar(c) : inCar(sensor)) continue;
    if (x.watts < LEAST_WATTS) continue;
    const floor = c && b.floors.find((f) => f.id === c.floorId);
    // a circuit is measured in the fuse box: that room says nothing
    const room = floor && Number.isFinite(c.x) && !c.id.startsWith("sensor.") ? (roomAt(floor, [c.x, c.z])?.name ?? "") : "";
    // the plan's name, else the one of the Energy dashboard, else the device's own
    const name = c ? cleanName(hass, c.id, { plan: b, room, own: planName(b, c.id) ?? dashboardName(hass, dashboard, c.id, c.powerEntity) }) : circuitName(hass, b, x.circuit!, dashboard);
    // a circuit without what is known on it
    const part = (!!c && c.id === plan.fed) || plan.things.some((y) => y !== x && y.circuit?.sensor === sensor && Math.abs(y.watts) >= LEAST_WATTS);
    users.push({ id: c?.id ?? sensor, name, room: name.toLowerCase().includes(room.toLowerCase()) ? "" : room, watts: x.watts, mix: mixOf(x.board), part });
  }
  users.sort((x, y) => y.watts - x.watts || x.name.localeCompare(y.name));
  // the last one has its own name rather than "one more"
  const top = users.slice(0, users.length === limit + 1 ? limit + 1 : limit);
  const left = users.slice(top.length);
  // the same figures as at the boards (power-balance.ts)
  const { house, car } = plan.use;
  const rest = unexplained(plan.use.rest);
  const watts = left.reduce((n, u) => n + u.watts, 0);
  const blend = (s: keyof SourceMix) => left.reduce((n, u) => n + u.watts * u.mix[s], 0) / watts;
  return {
    house,
    users: top.map(({ part, ...u }) => (part ? { ...u, name: translate(hass, "power_part", { name: u.name }) } : u)),
    others: left.length ? { n: left.length, watts, mix: { solar: blend("solar"), battery: blend("battery"), grid: blend("grid") } } : null,
    rest: rest || null,
    car,
  };
}

const EMPTY = 10;
const FULL = 98;
/** Less than this over the meter is nothing (W). */
const IDLE = 50;

/** The one sentence that says where the power comes from; the numbers stand under it: "All of it comes from the grid, the battery is empty". */
export function powerSentence(hass: HomeAssistant, e: EnergySummary, battery: number | null): string {
  const t = (k: I18nKey) => translate(hass, k);
  const sun = (e.solar ?? 0) > IDLE;
  if (e.grid === null) return sun ? t("power_sun") : "";
  // a source that nobody can read may give a part: nothing is said then
  if (e.unread?.length) return "";
  const gives = battery !== null && battery > IDLE;
  if (e.grid > IDLE) return t(battery !== null && battery < -IDLE ? "power_buys_charge" : gives ? "power_buys_battery" : sun ? "power_buys_part" : e.soc !== null && e.soc <= EMPTY ? "power_buys_empty" : "power_buys");
  if (e.grid < -IDLE) return t(e.soc !== null && e.soc >= FULL ? "power_sells_full" : "power_sells");
  return t(gives ? (sun ? "power_own_both" : "power_own_battery") : sun ? "power_own_sun" : "power_own");
}

/** What the battery does now: "gives 600 W"; "" when it rests. */
export function batteryWord(hass: HomeAssistant, battery: number | null, watts: (w: number) => string): string {
  if (battery === null || Math.abs(battery) <= IDLE) return "";
  return translate(hass, battery > 0 ? "power_gives" : "power_takes", { w: watts(Math.abs(battery)) });
}
