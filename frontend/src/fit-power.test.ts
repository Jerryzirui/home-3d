import { test } from "node:test";
import assert from "node:assert/strict";
import { agreed, homeSums, Sums, through } from "./fit-power.ts";

const home = (solar: number | null, battery: number | null, grid: number | null, consumption: number | null) => ({ solar, battery, grid, consumption, soc: null, tariff: null });

test("parts that would not add up as shown: the one that loses least is rounded the other way", () => {
  const e = agreed(home(0, 2350, 1180, 3530));
  assert.deepEqual([e.battery, e.grid], [2300, 1180]);
});

test("what adds up stays as it is, also with something that goes out", () => {
  const e = agreed(home(5210, -1840, -1950, 1420));
  assert.deepEqual([e.solar, e.battery, e.grid], [5210, -1840, -1950]);
});

test("parts under a kilowatt are told to the watt and stay", () => {
  const e = agreed(home(null, 950, 262, 1212));
  assert.deepEqual([e.battery, e.grid], [950, 262]);
});

test("readings that make no sum are left alone", () => {
  const e = agreed(home(0, 2350, 1180, 2900));
  assert.deepEqual([e.battery, e.grid], [2350, 1180]);
  assert.equal(agreed(home(null, null, 1180, null)).grid, 1180);
});

test("the same power has the same figure at every place", () => {
  const sums = homeSums(home(0, 2350, 1180, 3530), 2350);
  // the feed from the garage carries what the battery gives, a watt more or less
  assert.equal(sums.as(2349), 2300);
  assert.equal(sums.as(-2350), -2300);
  sums.fit(3530, [2480, 237, 813]);
  assert.equal(sums.as(2480), 2500);
  assert.equal(sums.as(3530), 3500);
});

test("two batteries add up to the one figure of both", () => {
  const sums = new Sums();
  sums.fit(3040, [1581, 1459]);
  assert.equal(sums.as(1581) + sums.as(1459), 3000);
});

test("a board: both lists add up to what runs through it, and what nobody measures has its own figure to the watt", () => {
  const sums = homeSums(home(0, 2350, 1180, 3530), 2350);
  const b = through([{ watts: -1180 }, { watts: -2350 }, { watts: 2480, own: true }, { watts: 237, own: true }, { watts: 419, own: true }, { watts: 394, rest: true }, { watts: 2 }], 5, sums);
  assert.equal(b.watts, 3500);
  assert.deepEqual(b.from.map((x) => x.watts), [1200, 2300]);
  assert.deepEqual(b.to.map((x) => x.watts), [2500, 237, 419, 394]);
  // a feed nobody has told yet follows the readings of what hangs on it
  const garage = through([{ watts: -10570 }, { watts: 6420, own: true }, { watts: 3510, own: true }, { watts: 640, own: true }], 5, new Sums());
  assert.deepEqual([garage.watts, garage.from[0]!.watts], [10500, 10500]);
});
