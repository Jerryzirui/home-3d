// Numbers that add up as they are shown (#871). From a kilowatt on a figure has one decimal: 2350 W and 1180 W read
// "2.4 kW" and "1.2 kW", and the 3530 W they make together "3.5 kW". Whoever adds them up finds a fault. So one part is
// rounded the other way, the one that loses least by it, and it keeps that figure wherever it is shown. Pure code.

import type { EnergySummary } from "./energy.ts";

/** Below this a device only waits (W). */
export const LEAST_WATTS = 5;

/** The battery's power (W, + = it gives): its sensor, else what the others leave over when a charge says that there is one. */
export function batteryNow(e: EnergySummary, consumptionKnown: boolean): number | null {
  if (e.battery !== null) return e.battery;
  // without its own reading only a measured use of the house tells what is missing
  if (e.soc === null || !consumptionKnown || e.consumption === null || e.grid === null) return null;
  const left = e.consumption - e.grid - (e.solar ?? 0);
  // three sensors that report at different moments never add up to the watt
  return Math.abs(left) < Math.max(60, e.consumption * 0.08) ? 0 : left;
}

/** One step of a figure as formatPower writes it (W). */
const step = (w: number) => (Math.abs(w) >= 999.5 ? 100 : 1);
const plain = (w: number) => Math.sign(w) * Math.round(Math.abs(w) / step(w)) * step(w);
/** Readings this close are the same power, seen twice (a part of it, and at least so many watts). */
const SAME_PART = 0.004;
const SAME_LEAST = 1;
/** Further apart than this the parts are not what the total is made of: the sensors report at different moments. */
const APART = 60;

export class Sums {
  private readonly said: { w: number; as: number }[] = [];

  /** The watts to show for this reading, sign and all. */
  as(w: number): number {
    const had = this.known(w);
    return had ? had.as * Math.sign(w) : plain(w);
  }

  private known(w: number) {
    const abs = Math.abs(w);
    return this.said.find((s) => Math.abs(s.w - abs) <= Math.max(SAME_LEAST, abs * SAME_PART));
  }

  private keep(w: number, as: number): void {
    if (!this.known(w)) this.said.push({ w: Math.abs(w), as: Math.abs(as) });
  }

  /**
   * Parts (with their signs) that make up a total: from now on they add up to it as shown. A part that is `fixed` (a
   * device's own reading, told at other places too) keeps its figure; a total nobody has seen yet follows its parts.
   */
  fit(total: number, parts: readonly number[], fixed: readonly boolean[] = []): void {
    const list = parts.map((w, i) => ({ w, as: fixed[i] ? plain(w) : this.as(w), free: !fixed[i] && !this.known(w) }));
    const shown = () => list.reduce((n, p) => n + p.as, 0);
    const near = Math.abs(parts.reduce((n, w) => n + w, 0) - total) <= APART;
    if (near && !this.known(total) && !list.some((p) => p.free) && Math.abs(plain(shown()) - total) <= step(total)) this.keep(total, plain(shown()));
    const goal = this.as(total);
    this.keep(total, goal);
    if (near) {
      const unit = step(goal);
      for (let tries = list.length; tries > 0; tries--) {
        const off = goal - shown();
        // small parts are told to the watt: half a step more or less is what the total leaves out itself
        if (Math.abs(off) <= unit / 2) break;
        const up = Math.sign(off);
        // the one that was rounded the furthest away from there
        const best = list.filter((p) => p.free && p.as && step(p.as) === unit).sort((p, q) => up * (q.w - q.as) - up * (p.w - p.as))[0];
        if (!best || Math.abs(best.w - (best.as + up * unit)) > unit) break;
        best.as += up * unit;
        best.free = false;
      }
    }
    for (const [i, p] of list.entries()) if (!fixed[i]) this.keep(p.w, p.as);
  }
}

/** The home's sums: what the sun, the battery and the grid give (or take) adds up to what the house uses. */
export function homeSums(e: Pick<EnergySummary, "consumption" | "solar" | "grid">, battery: number | null): Sums {
  const sums = new Sums();
  if (e.consumption !== null) sums.fit(e.consumption, [e.solar, battery, e.grid].filter((w): w is number => w !== null));
  return sums;
}

/**
 * A board's two lists, from what hangs on it (over 0: it takes) and what comes over its feed: what comes in, what goes
 * out, and the power through it. A part's own reading (`own`) keeps its figure; what nobody measures (`rest`) is what the
 * readings leave open, to the watt.
 */
export function through<T extends { watts: number; own?: boolean; rest?: boolean }>(parts: readonly T[], least: number, sums: Sums): { watts: number; from: T[]; to: T[] } {
  const real = parts.filter((x) => Math.abs(x.watts) >= least);
  const [from, to] = [real.filter((x) => x.watts < 0).map((x) => ({ ...x, watts: -x.watts })), real.filter((x) => x.watts > 0)];
  const total = Math.max(0, ...[from, to].map((l) => l.reduce((n, x) => n + x.watts, 0)));
  const seen = (l: T[]) => l.filter((x) => !x.rest);
  // the list of devices speaks first: their figures are fixed
  for (const l of [from, to].sort((p, q) => Number(q.every((x) => x.own)) - Number(p.every((x) => x.own)))) if (l.length && seen(l).length === l.length) sums.fit(total, l.map((x) => x.watts), l.map((x) => !!x.own));
  const told = (l: T[]) => {
    const as = (x: T) => (x.own ? plain(x.watts) : sums.as(x.watts));
    return l.map((x) => ({ ...x, watts: x.rest ? plain(x.watts) : as(x) }));
  };
  return { watts: sums.as(total), from: told(from), to: told(to) };
}

/** The readings as every tile, sheet and card shows them: only one that has to give way changes. */
export function agreed(e: EnergySummary): EnergySummary {
  const sums = homeSums(e, e.battery);
  const as = (w: number | null) => (w === null || sums.as(w) === plain(w) ? w : sums.as(w));
  return { ...e, solar: as(e.solar), battery: as(e.battery), grid: as(e.grid) };
}
