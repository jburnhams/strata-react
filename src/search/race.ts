// The race over a plain list of candidates, ported from strata-python `search.py`.
import {
  addResult,
  newRecord,
  pointKey,
  recordMean,
  recordValue,
  type Evaluate,
  type Item,
  type Point,
  type SearchRecord,
} from "./record";

/** Items per rung, doubling from `first` up to all `n`: [8, 16, 32, 50] for 50 items. */
export function rungSizes(n: number, first = 8): number[] {
  const sizes: number[] = [];
  for (let k = Math.min(first, n); k < n && k > 0; k *= 2) sizes.push(k);
  return [...sizes, n];
}

// A 53-bit string hash (cyrb53): spreads the items evenly without a platform's crypto.
function hash(text: string): number {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

/**
 * The items in a fixed pseudo-random order (by a hash of the seed and the item), whatever order they are given in: every
 * rung is a random sample, a rerun asks for the same items, and a longer run only adds items. The order is not the one
 * strata-python's `race_order` gives.
 */
export function raceOrder(items: readonly Item[], seed = 0): Item[] {
  // The type is part of the identity: 1 and "1" are different items.
  const key = new Map(items.map((i) => [i, hash(`${seed}:${typeof i}:${i}`)]));
  return [...items].sort(
    (a, b) => key.get(a)! - key.get(b)! || (typeof a < typeof b ? -1 : typeof a > typeof b ? 1 : 0),
  );
}

/**
 * The combinations whose interval on the value lies wholly behind the leader's (value plus `z` standard errors, against
 * the leader's less `z`); never one in `keep`, and never one with fewer than two scores.
 */
export function clearlyBehind(
  records: ReadonlyMap<string, SearchRecord>,
  { keep = [], costWeight = 0, z = 1.96 }: { keep?: readonly Point[]; costWeight?: number; z?: number } = {},
): Point[] {
  const kept = new Set(keep.map(pointKey));
  const stats: { key: string; point: Point; value: number; width: number }[] = [];
  for (const [key, r] of records) {
    const n = r.values.size;
    if (n < 2) continue;
    const mean = recordMean(r)!;
    let squares = 0;
    for (const x of r.values.values()) squares += (x - mean) ** 2;
    stats.push({
      key,
      point: r.point,
      value: recordValue(r, costWeight)!,
      width: z * Math.sqrt(squares / (n - 1) / n),
    });
  }
  if (!stats.length) return [];
  const lead = stats.reduce((best, s) => (s.value > best.value ? s : best));
  const edge = lead.value - lead.width;
  return stats.filter((s) => s !== lead && !kept.has(s.key) && s.value + s.width < edge).map((s) => s.point);
}

/** How {@link race} runs. */
export interface RaceOptions {
  /** Items in the first rung. Default 8. */
  first?: number;
  /** Points never dropped (the baseline). */
  keep?: readonly Point[];
  /** Names the points that are out, given the records of those still in. Default {@link clearlyBehind}. */
  behind?: (records: ReadonlyMap<string, SearchRecord>) => readonly Point[];
  /** How much of one run's cost is taken off the mean score. Default 0. */
  costWeight?: number;
  /** Default 0. */
  seed?: number;
  log?: (message: string) => void;
}

/**
 * Races `points` over `items` in rungs that double, each evaluating only the points still in on the items they have no
 * score for; after each rung the clearly worse are dropped. Returns every record and the dropped points with the number
 * of scores each had, both keyed by {@link pointKey}.
 */
export async function race(
  points: readonly Point[],
  items: readonly Item[],
  evaluate: Evaluate,
  { first = 8, keep = [], behind, costWeight = 0, seed = 0, log = () => {} }: RaceOptions = {},
): Promise<{ records: Map<string, SearchRecord>; dropped: Map<string, number> }> {
  const order = raceOrder(items, seed);
  const records = new Map(points.map((p) => [pointKey(p), newRecord(p)]));
  const kept = new Set(keep.map(pointKey));
  const alive = new Set(records.keys());
  const dropped = new Map<string, number>();
  const sizes = rungSizes(order.length, first);
  for (const [rung, size] of sizes.entries()) {
    log(`rung ${rung + 1} of ${sizes.length}: ${size} items, ${alive.size} candidates`);
    for (const key of alive) {
      const record = records.get(key)!;
      const todo = order.slice(0, size).filter((i) => !record.values.has(i));
      if (todo.length) addResult(record, await evaluate(record.point, todo));
    }
    if (rung + 1 === sizes.length) break;
    const still = new Map([...alive].map((key) => [key, records.get(key)!]));
    for (const point of behind ? behind(still) : clearlyBehind(still, { keep, costWeight })) {
      const key = pointKey(point);
      if (kept.has(key) || !alive.delete(key)) continue;
      const had = records.get(key)!.values.size;
      dropped.set(key, had);
      log(`  ${key} is clearly behind: dropped after ${had} items`);
    }
  }
  return { records, dropped };
}
