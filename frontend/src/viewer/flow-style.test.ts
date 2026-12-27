import assert from "node:assert/strict";
import { test } from "node:test";
import { cableHalf, cableLevel, cableSize, flowSpeed, laneHalf, mixDrops } from "./flow-style.ts";

test("a cable carrying nothing stands still and stays thin", () => {
  assert.equal(flowSpeed(0), 0);
  assert.equal(cableLevel(0), 0);
});

test("thickness and speed grow with the watts, up to a limit", () => {
  const watts = [50, 300, 1000, 3000, 7000];
  for (let i = 1; i < watts.length; i++) {
    assert.ok(cableLevel(watts[i]) > cableLevel(watts[i - 1]), `wider at ${watts[i]} W`);
    assert.ok(flowSpeed(watts[i]) > flowSpeed(watts[i - 1]), `faster at ${watts[i]} W`);
  }
  // a car charging at 11 kW is no wider than one at 22 kW: the cable keeps within the floor
  assert.equal(cableLevel(11000), 1);
  assert.equal(cableLevel(22000), 1);
  assert.equal(flowSpeed(22000), 2.4);
});

test("the light of two sources comes by turns, as one striped cable", () => {
  assert.deepEqual(mixDrops({ solar: 0, battery: 0.5, grid: 0.5 }), ["grid", "battery", "grid", "battery"]);
  assert.equal(mixDrops({ solar: 0.5, battery: 0.25, grid: 0.25 }).filter((s) => s === "solar").length, 2);
  assert.notEqual(mixDrops({ solar: 0.5, battery: 0.25, grid: 0.25 })[0], mixDrops({ solar: 0.5, battery: 0.25, grid: 0.25 })[1]);
  assert.deepEqual(mixDrops({ solar: 1, battery: 0, grid: 0 }), ["solar", "solar", "solar", "solar"]);
});

test("a lane has room for the cable's widest place and a gap one can see, at the smallest size too", () => {
  for (const w of [20, 300, 2400, 7200, 11000]) for (const feed of [false, true]) assert.ok(2 * (laneHalf(w, feed) - cableHalf(w, feed)) * cableSize(12) >= 4, `${w} W`);
  // a small change of the power never moves a lane
  assert.equal(laneHalf(2300), laneHalf(2400));
});
