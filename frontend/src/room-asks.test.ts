// "Ask before the lights switch" of a room (#901): which lights ask at which moment.
import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyBuilding, type LightsAsk } from "./model.ts";
import { withRoomAsks } from "./room-asks.ts";
import type { HomeAssistant } from "./types.ts";

const LIGHTS = ["light.nook_a", "light.nook_b"];
const ids = (ask: LightsAsk | null, on: string[], hour = 23, base = new Set(["lock.door"]), home = "home") => {
  const b = emptyBuilding();
  b.floors = [{ id: "f", name: "F", elevation: 0, height: 2.5, openings: [], placements: [], furniture: [], rooms: [{ id: "r", name: "Nook", points: [[0, 0], [4, 0], [4, 3], [0, 3]], area_id: "nook", lights_ask: ask }] }] as unknown as typeof b.floors;
  const state = (id: string, s: string) => ({ entity_id: id, state: s, attributes: {} });
  const hass = {
    states: Object.fromEntries([...LIGHTS.map((id) => state(id, on.includes(id) ? "on" : "off")), state("person.ada", home)].map((s) => [s.entity_id, s])),
    entities: Object.fromEntries(LIGHTS.map((id) => [id, { entity_id: id, area_id: "nook" }])),
    devices: {}, areas: { nook: { area_id: "nook", name: "Nook" } },
  } as unknown as HomeAssistant;
  const out = withRoomAsks(base, hass, b, new Date(2026, 11, 28, hour));
  return ask ? [...out].sort() : out === base;
};

test("nothing asks until a room says so, and then the set is the same object", () => {
  assert.equal(ids(null, []), true);
});

test("on: the dark lights ask; off: the lit ones; both: all of them; what was marked asks as before", () => {
  assert.deepEqual(ids({ when: "on" }, [LIGHTS[0]!]), ["light.nook_b", "lock.door"]);
  assert.deepEqual(ids({ when: "off" }, [LIGHTS[0]!]), ["light.nook_a", "lock.door"]);
  assert.deepEqual(ids({ when: "both" }, [LIGHTS[0]!]), [...LIGHTS, "lock.door"]);
});

test("a rule limits it: at night, and only while somebody is at home", () => {
  const night: LightsAsk = { when: "both", rule: { match: "all", conditions: [{ type: "time", start: "21:00", end: "08:00" }, { type: "state", entity: "person.ada", when: "state", state: "home" }] } };
  assert.equal((ids(night, []) as string[]).length, 3);
  assert.equal((ids(night, [], 7) as string[]).length, 3);
  assert.deepEqual(ids(night, [], 12), ["lock.door"]);
  assert.deepEqual(ids(night, [], 23, undefined, "away"), ["lock.door"]);
});
