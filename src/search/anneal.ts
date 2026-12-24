// Simulated annealing, ported from strata-python `search.py`: the walk over any state with an exact score, and the walk
// over a space of combinations whose scores are noisy and cost something to read.
import { below, createRng, pick, shuffled, type Rng } from "./rng";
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

/**
 * The Metropolis rule: always take a move that does not lose, take one that changes the score by a negative `delta` with
 * probability `exp(delta / temperature)`, and never at temperature 0. The generator is drawn from only when the move
 * loses, so a walk replays draw for draw.
 */
export function accept(delta: number, temperature: number, rng: Rng): boolean {
  if (delta >= 0) return true;
  return temperature > 0 && rng() < Math.exp(delta / temperature);
}

/** How {@link annealState} walks. */
export interface AnnealStateOptions {
  /** Proposals to make. */
  iters: number;
  /** Starting temperature, in score units. Default 0.3. */
  t0?: number;
  /** `linear` (default) falls from `t0` to `floor` over `iters`; `geometric` multiplies by `cooling` each step. */
  schedule?: "linear" | "geometric";
  /** The geometric factor. Default 0.85. */
  cooling?: number;
  /** The lowest temperature. Default 0.001. */
  floor?: number;
  /** The random generator ({@link createRng}). */
  rng: Rng;
}

/**
 * Simulated annealing over any state with an exact score to maximise. `neighbour` proposes one move, or `null` for a
 * proposal that is not allowed (it still uses up the step); `score` is read only for a proposal that is allowed. Returns
 * the best state seen and its score.
 */
export function annealState<S>(
  start: S,
  neighbour: (state: S, step: number, temperature: number) => S | null,
  score: (state: S) => number,
  { iters, t0 = 0.3, schedule = "linear", cooling = 0.85, floor = 1e-3, rng }: AnnealStateOptions,
): { state: S; score: number } {
  let current = start;
  let currentScore = score(start);
  let best = current;
  let bestScore = currentScore;
  for (let step = 0; step < iters; step++) {
    const temperature =
      schedule === "linear" ? floor + (t0 - floor) * (1 - step / iters) : Math.max(t0 * cooling ** step, floor);
    const next = neighbour(current, step, temperature);
    if (next === null) continue;
    const nextScore = score(next);
    if (!accept(nextScore - currentScore, temperature, rng)) continue;
    current = next;
    currentScore = nextScore;
    if (currentScore > bestScore) {
      best = current;
      bestScore = currentScore;
    }
  }
  return { state: best, score: bestScore };
}

/** How {@link annealSubset} walks. */
export interface AnnealSubsetOptions {
  /** Proposals to make. */
  iters: number;
  /** Where the walk begins: `k` distinct indexes. Default the first `k`. */
  start?: readonly number[];
  /** Starting temperature, on the scale of the score's differences. Default 0.05, for a score in 0..1. */
  t0?: number;
  /** The random generator ({@link createRng}). */
  rng: Rng;
}

/**
 * The best `k` of `size` things, by {@link annealState} with a swap move. The state is the sorted list of chosen indexes;
 * `score` is exact and maximised.
 */
export function annealSubset(
  size: number,
  k: number,
  score: (chosen: readonly number[]) => number,
  { iters, start, t0 = 0.05, rng }: AnnealSubsetOptions,
): { state: readonly number[]; score: number } {
  if (!(Number.isInteger(size) && Number.isInteger(k) && k >= 0 && k <= size))
    throw new RangeError(`cannot choose ${k} of ${size}`);
  const ascending = (a: number, b: number) => a - b;
  const begin = start ? [...start].sort(ascending) : Array.from({ length: k }, (_, i) => i);
  if (
    begin.length !== k ||
    new Set(begin).size !== k ||
    begin.some((i) => !(Number.isInteger(i) && i >= 0 && i < size))
  ) {
    throw new RangeError("start must be k distinct indexes in range");
  }
  if (k === 0 || k === size) return { state: begin, score: score(begin) };
  const all = Array.from({ length: size }, (_, i) => i);
  const swap = (chosen: readonly number[]) => {
    const has = new Set(chosen);
    const out = pick(
      rng,
      all.filter((i) => !has.has(i)),
    );
    const next = [...chosen];
    next[below(rng, k)] = out;
    return next.sort(ascending);
  };
  return annealState<readonly number[]>(begin, swap, score, { iters, t0, rng });
}

/** The factors of a search and their values; `valid` refuses combinations that make no sense. */
export interface Space {
  /** Factor name → its values. A point has one value per factor, in this order. */
  factors: Readonly<Record<string, Point>>;
  /** Given the point as `{factor: value}`. */
  valid?: (point: Record<string, Point[number]>) => boolean;
}

/** Whether a space allows a point. */
function allowed(space: Space, point: Point): boolean {
  if (!space.valid) return true;
  return space.valid(Object.fromEntries(Object.keys(space.factors).map((name, i) => [name, point[i]!])));
}

/** Every valid combination of a space: the grid a search avoids running. */
export function spacePoints(space: Space): Point[] {
  let grid: Point[] = [[]];
  for (const values of Object.values(space.factors)) grid = grid.flatMap((p) => values.map((v) => [...p, v]));
  return grid.filter((p) => allowed(space, p));
}

/** A valid point with one factor changed; `point` itself when there is nowhere to go. */
export function spaceNeighbour(space: Space, point: Point, rng: Rng): Point {
  const moves = Object.values(space.factors).flatMap((values, i) =>
    values
      .filter((v) => v !== point[i])
      .map((v) => point.with(i, v))
      .filter((q) => allowed(space, q)),
  );
  return moves.length ? pick(rng, moves) : point;
}

/** One step of {@link anneal}. */
export interface AnnealStep {
  index: number;
  point: Point;
  /** The items this combination has scores for, in the walk's order. */
  items: Item[];
  value: number | null;
  accepted: boolean;
  temperature: number;
  /** The best combination so far, after this step. */
  best: Point | null;
}

/** How {@link anneal} walks. */
export interface AnnealOptions {
  /** Default 12. */
  steps?: number;
  /** Items a new combination is first tried on. Default 4. */
  probe?: number;
  /** Items added to a combination that is within `margin` of the best, each visit. Default 8. */
  topUp?: number;
  /** Default 0.1. */
  margin?: number;
  /** How much of one run's cost is taken off the mean score. Default 0 (cost recorded, not weighed). */
  costWeight?: number;
  /** Starting temperature in score units. Default 0.1. */
  t0?: number;
  /** Factor on the temperature each step. Default 0.85. */
  cooling?: number;
  /** Default 0. */
  seed?: number;
  /** Stop once cost plus overhead reaches this. */
  maxCost?: number;
  log?: (message: string) => void;
}

/**
 * Simulated annealing over a space of combinations with noisy scores: each step evaluates one combination on a few items
 * and the next is a neighbour. A new combination gets a small probe and only one near the best is topped up, so a clear
 * loser costs little. Returns every combination tried, keyed by {@link pointKey}, and the steps in order. The same seed
 * gives the same walk when `evaluate` is deterministic.
 */
export async function anneal(
  space: Space,
  items: readonly Item[],
  evaluate: Evaluate,
  options: AnnealOptions = {},
): Promise<{ records: Map<string, SearchRecord>; trail: AnnealStep[] }> {
  const { steps = 12, probe = 4, topUp = 8, margin = 0.1, costWeight = 0 } = options;
  const { t0 = 0.1, cooling = 0.85, seed = 0, maxCost, log = () => {} } = options;
  const points = spacePoints(space);
  if (!points.length) throw new Error("The space has no valid combination.");
  const rng = createRng(seed);
  // Every combination draws from the same shuffled list, so two of them meet on the same early items.
  const order = shuffled(rng, items);
  const records = new Map<string, SearchRecord>();
  const trail: AnnealStep[] = [];
  let current = pick(rng, points);
  let currentValue: number | null = null;
  let spend = 0;

  const ensure = async (record: SearchRecord, want: number) => {
    // An item a combination lost is asked again: it is "seen" only once it has a score.
    const todo = order.filter((i) => !record.values.has(i)).slice(0, Math.max(0, want - record.values.size));
    if (!todo.length || (maxCost !== undefined && spend >= maxCost)) return;
    const result = await evaluate(record.point, todo);
    addResult(record, result);
    spend += (result.cost ?? 0) + (result.overhead ?? 0);
  };
  const leader = () => {
    let best: SearchRecord | null = null;
    for (const r of records.values()) {
      if (recordMean(r) === null) continue;
      if (!best || recordValue(r, costWeight)! > recordValue(best, costWeight)!) best = r;
    }
    return best;
  };

  for (let index = 0; index < steps; index++) {
    if (maxCost !== undefined && spend >= maxCost) {
      log(`stopping: spent ${spend.toFixed(3)} of ${maxCost.toFixed(3)}`);
      break;
    }
    const temperature = t0 * cooling ** index;
    const point = index === 0 ? current : spaceNeighbour(space, current, rng);
    const key = pointKey(point);
    const seen = records.has(key);
    const record = records.get(key) ?? newRecord(point);
    records.set(key, record);
    await ensure(record, probe);
    const lead = leader();
    const probed = recordValue(record, costWeight);
    // A combination clearly behind is dropped after its probe; one still in the running gets more items each visit.
    if (probed !== null && (!lead || probed >= recordValue(lead, costWeight)! - margin)) {
      await ensure(record, seen ? record.values.size + topUp : probe + topUp);
    }
    const value = recordValue(record, costWeight);
    let accepted: boolean;
    if (index === 0) accepted = true;
    else if (value === null) accepted = false;
    else accepted = currentValue === null || accept(value - currentValue, temperature, rng);
    if (accepted) {
      current = point;
      currentValue = value;
    }
    trail.push({
      index,
      point,
      items: order.filter((i) => record.values.has(i)),
      value,
      accepted,
      temperature,
      best: leader()?.point ?? null,
    });
    log(
      `step ${index + 1}/${steps}: ${key} ` +
        (value === null ? "nothing scored" : `value ${value.toFixed(3)} on ${record.values.size}`) +
        `${accepted ? " accepted" : " rejected"} (T ${temperature.toFixed(3)}, spent ${spend.toFixed(3)})`,
    );
  }
  return { records, trail };
}
