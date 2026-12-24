// What `anneal` and `race` share: what an evaluation gives, what is known of a combination, and the ranking.

/** One value per factor. */
export type Point = readonly (string | number | boolean | null)[];

/** One thing a combination is evaluated on. */
export type Item = string | number;

/** What evaluating a combination on some items gave. */
export interface EvalResult {
  /** Per item: the score, or `null` when the run was lost for a reason that is not the combination's (asked again). */
  values: ReadonlyMap<Item, number | null>;
  /** A second reading of the same items. */
  aux?: ReadonlyMap<Item, number | null>;
  /** What the combination's own runs cost. */
  cost?: number;
  /** The price of measuring, not of the combination. */
  overhead?: number;
}

/** The app's evaluation: run a combination on those items. */
export type Evaluate = (point: Point, items: Item[]) => EvalResult | Promise<EvalResult>;

/** Everything known about one combination. */
export interface SearchRecord {
  point: Point;
  values: Map<Item, number>;
  aux: Map<Item, number>;
  cost: number;
  overhead: number;
  /** Runs the cost covers: a lost run counts here but not in `values`. */
  runs: number;
}

/** The key a point is held under in the records. */
export const pointKey = (point: Point): string =>
  // JSON writes NaN and the infinities as null, which is also a factor value.
  JSON.stringify(point, (_, v: unknown) => (typeof v === "number" && !Number.isFinite(v) ? { number: String(v) } : v));

/** An empty record for a point. */
export const newRecord = (point: Point): SearchRecord => ({
  point,
  values: new Map(),
  aux: new Map(),
  cost: 0,
  overhead: 0,
  runs: 0,
});

/** Folds an evaluation into a record. */
export function addResult(record: SearchRecord, result: EvalResult): void {
  for (const [item, v] of result.values) if (v !== null) record.values.set(item, v);
  for (const [item, v] of result.aux ?? []) if (v !== null) record.aux.set(item, v);
  record.cost += result.cost ?? 0;
  record.overhead += result.overhead ?? 0;
  record.runs += result.values.size;
}

/** The mean score, or `null` when nothing is scored. */
export function recordMean(record: SearchRecord): number | null {
  if (!record.values.size) return null;
  let sum = 0;
  for (const v of record.values.values()) sum += v;
  return sum / record.values.size;
}

/** What the searches maximise: the mean score less `costWeight` times the cost of one run. */
export function recordValue(record: SearchRecord, costWeight = 0): number | null {
  const mean = recordMean(record);
  return mean === null ? null : mean - costWeight * (record.runs ? record.cost / record.runs : 0);
}

/** Mean absolute difference between `aux` and the score on the items that have both (lower is closer). */
export function recordGap(record: SearchRecord): number | null {
  let sum = 0;
  let n = 0;
  for (const [item, v] of record.values) {
    const other = record.aux.get(item);
    if (other === undefined) continue;
    sum += Math.abs(other - v);
    n++;
  }
  return n ? sum / n : null;
}

/** The combinations with at least `minN` scored items, best value first (more items first on a tie). */
export function ranking(
  records: ReadonlyMap<string, SearchRecord>,
  { minN = 1, costWeight = 0 }: { minN?: number; costWeight?: number } = {},
): SearchRecord[] {
  return [...records.values()]
    .filter((r) => r.values.size >= minN && r.values.size > 0)
    .sort((a, b) => recordValue(b, costWeight)! - recordValue(a, costWeight)! || b.values.size - a.values.size);
}
