// What a consumer unit and a circuit are called (#871): in the picture and in the editor.

import { boardItems, isUnit, type CircuitOf } from "./boards.ts";
import { cleanName, planName } from "./names.ts";
import { dashboardName, type DashboardDevice } from "./energy-names.ts";
import { furnitureName } from "./furniture-names.ts";
import { translate } from "./i18n.ts";
import type { Building } from "./model.ts";
import type { BoardPart } from "./power-balance.ts";
import type { Source, Unread } from "./energy.ts";
import type { HomeAssistant } from "./types.ts";

/** A board's name: its own, else what it is: a board, or the kind of thing beside one. */
export const boardName = (hass: HomeAssistant, b: Building, id: string): string => numbered(boardItems(b).map(({ item }) => item), (item) => item.name?.trim() || (isUnit(item) ? translate(hass, "flow_board") : furnitureName(hass, item.type))).get(id) ?? translate(hass, "flow_board");

/** What each thing of a list is called: those with the same name are counted, in the order of the plan. */
export function numbered<T extends { id: string }>(list: readonly T[], name: (x: T) => string): Map<string, string> {
  const by = new Map<string, T[]>();
  for (const x of list) by.set(name(x), [...(by.get(name(x)) ?? []), x]);
  return new Map([...by].flatMap(([n, same]) => same.map((x, i) => [x.id, same.length > 1 ? `${n} ${i + 1}` : n] as const)));
}

/** A circuit's name: its own, else the Energy dashboard's, else its sensor's. */
export function circuitName(hass: HomeAssistant, b: Building, c: { id: string; name: string | null; sensor: string | null }, named: readonly DashboardDevice[] | null = null): string {
  if (c.name) return c.name;
  return c.sensor ? (planName(b, c.sensor) ?? dashboardName(hass, named, c.sensor, c.sensor) ?? cleanName(hass, c.sensor, { plan: b })) : translate(hass, "flow_circuit");
}

const sourceName = (hass: HomeAssistant, s: Source): string => translate(hass, s === "solar" ? "energy_solar" : s === "battery" ? "energy_battery" : "holo_grid");

/** Why nothing is known of a source: it has no sensor, or its sensor tells nothing now, or only some of its parts tell something. */
export const unreadWord = (hass: HomeAssistant, u: Unread): string => (u.some ? translate(hass, "flow_some", { n: u.some.all - u.some.ids.length, all: u.some.all }) : translate(hass, u.dead ? "flow_silent" : "flow_unread"));

/** Sources that tell nothing: "Grid: not measured", "Battery, Grid: no reading", "Battery: 1 of 2 measured". */
export function unreadName(hass: HomeAssistant, of: readonly Unread[]): string {
  const dead = of.some((u) => u.dead && !u.some);
  const by = new Map<string, string[]>();
  for (const u of of) {
    const why = unreadWord(hass, u.some ? u : { ...u, dead });
    by.set(why, [...(by.get(why) ?? []), sourceName(hass, u.source)]);
  }
  return [...by].map(([why, names]) => `${names.join(", ")}: ${why}`).join("; ");
}

/** What one line of a board's list is called: a source, another board, a circuit; what a circuit gives says from what. */
export function partName(hass: HomeAssistant, b: Building, x: BoardPart, circuits: readonly CircuitOf[], named: readonly DashboardDevice[] | null = null): string {
  const source = x.source && sourceName(hass, x.source);
  if (x.kind === "grid") return translate(hass, "holo_grid");
  if (x.kind === "unread") return unreadName(hass, x.of ?? []);
  if (x.kind === "lost") return translate(hass, "flow_lost");
  if (x.kind === "rest") return translate(hass, "flow_unmeasured");
  if (x.kind === "board") return boardName(hass, b, x.id);
  if (x.kind !== "circuit") return source ?? cleanName(hass, x.id, { plan: b });
  const name = circuitName(hass, b, circuits.find((c) => c.id === x.id)!, named);
  return source ? `${source} · ${name}` : name;
}
