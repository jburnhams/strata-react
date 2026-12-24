// Ordering with precedence ("orienteering-lite"): which optional stops are worth it, and in what order to make them.
// Value and cost share one unit, so no separate budget is needed: a stop is taken when it is worth its detour.
import { annealState } from "./anneal";
import { below, createRng, pick } from "./rng";

/** The ordering problem. Nodes are the indexes of `cost`. */
export interface OrderProblem {
  /** `cost[a][b]`: the cost of going from `a` to `b` (not negative; `Infinity` when there is no way). */
  cost: readonly (readonly number[])[];
  /** The node every order begins at. */
  start: number;
  /** The node every order finishes at, if any. */
  end?: number;
  /** `[a, b]`: `b` may only be visited after `a`, so visiting `b` means visiting `a`. */
  before?: readonly (readonly [number, number])[];
  /**
   * The optional nodes, each with what visiting it is worth in the unit of `cost`. Every other node must be visited.
   */
  optional?: ReadonlyMap<number, number>;
  /** Proposals to make. Default 20000. */
  iters?: number;
  /** Default 0. */
  seed?: number;
}

/** An order found. */
export interface OrderResult {
  /** The nodes visited, from `start`. */
  order: number[];
  /** The total cost of the legs. */
  cost: number;
  /** The total worth of the optional nodes visited. */
  value: number;
}

/**
 * The order that maximises the value of the optional nodes visited less the cost of the legs, by simulated annealing: a
 * good order, not a proven best one. Returns `null` when no order without an impassable leg was found, and throws when
 * the precedence pairs cannot be met.
 */
export function orderWithPrecedence(problem: OrderProblem): OrderResult | null {
  const { cost, start, end, before = [], optional = new Map<number, number>(), iters = 20000, seed = 0 } = problem;
  const n = cost.length;
  const nodes = Array.from({ length: n }, (_, i) => i);
  const node = (i: number) => Number.isInteger(i) && i >= 0 && i < n;
  if (cost.some((row) => row.length !== n || row.some((c) => !(c >= 0)))) {
    throw new RangeError("cost must be a square matrix of numbers that are not negative");
  }
  if (![start, ...(end === undefined ? [] : [end]), ...before.flat(), ...optional.keys()].every(node)) {
    throw new RangeError("a node is outside the cost matrix");
  }
  if (start === end) throw new RangeError("start and end must differ");
  const needs = nodes.map((i) => before.filter(([, b]) => b === i).map(([a]) => a));
  const unlocks = nodes.map((i) => before.filter(([a]) => a === i).map(([, b]) => b));

  // `from` and everything it leads to through `links`.
  const closure = (from: readonly number[], links: number[][]) => {
    const seen = new Set(from);
    for (const i of seen) for (const j of links[i]!) seen.add(j);
    return seen;
  };
  const ends = end === undefined ? [start] : [start, end];
  const required = closure([...ends, ...nodes.filter((i) => !optional.has(i))], needs);
  if (needs[start]!.length || (end !== undefined && unlocks[end]!.some((b) => required.has(b)))) {
    throw new Error("the precedence pairs cannot be met with these start and end nodes");
  }

  // `set` in an order that meets the pairs, taking the cheapest next node that is free.
  const sorted = (set: ReadonlySet<number>, done: readonly number[]) => {
    const out = [...done];
    const placed = new Set(out);
    const left = new Set([...set].filter((i) => !placed.has(i)));
    while (left.size) {
      const last = out.at(-1)!;
      let next: number | undefined;
      for (const i of left) {
        if (needs[i]!.some((a) => !placed.has(a))) continue;
        if (next === undefined || cost[last]![i]! < cost[last]![next]!) next = i;
      }
      if (next === undefined) throw new Error("the precedence pairs make a cycle");
      out.push(next);
      placed.add(next);
      left.delete(next);
    }
    return out;
  };
  const begin = sorted(new Set([...required].filter((i) => i !== end)), [start]);
  if (end !== undefined) begin.push(end);

  const legal = (order: readonly number[]) => {
    const at = new Map(order.map((v, i) => [v, i]));
    return before.every(([a, b]) => !at.has(b) || (at.has(a) && at.get(a)! < at.get(b)!));
  };

  const finite = cost.flat().filter(Number.isFinite);
  const scale = finite.reduce((s, c) => s + c, 0) / (finite.length || 1) || 1;
  // An impassable leg costs more than any passable order, so the walk can cross one on its way to a better region.
  const wall = finite.reduce((s, c) => s + c, 1) + [...optional.values()].reduce((s, v) => s + Math.abs(v), 0);
  const worth = (order: readonly number[]) => order.reduce((s, i) => s + (optional.get(i) ?? 0), 0);
  const score = (order: readonly number[]) => {
    let legs = 0;
    for (let i = 1; i < order.length; i++) {
      const c = cost[order[i - 1]!]![order[i]!]!;
      legs += c === Infinity ? wall : c;
    }
    return worth(order) - legs;
  };

  const rng = createRng(seed);
  const choices = nodes.filter((i) => optional.has(i) && !required.has(i));
  const neighbour = (order: readonly number[]) => {
    const next = [...order];
    // Positions that may move: all but the start and a fixed end.
    const movable = order.length - (end === undefined ? 1 : 2);
    const position = () => 1 + below(rng, movable);
    const gap = () => 1 + below(rng, movable + 1);
    if (choices.length && (movable < 2 || rng() < 0.25)) {
      const x = pick(rng, choices);
      if (next.includes(x)) {
        const gone = closure([x], unlocks);
        if ([...gone].some((i) => required.has(i))) return null;
        return next.filter((i) => !gone.has(i));
      }
      // Bring the node in together with whatever it needs that is not there yet (a key with its door).
      const missing = new Set([...closure([x], needs)].filter((i) => !next.includes(i)));
      const at = gap();
      // What it needs and is already there must come before the place chosen.
      const early = new Set(next.slice(0, at));
      if ([...missing].some((i) => needs[i]!.some((a) => !missing.has(a) && !early.has(a)))) return null;
      next.splice(at, 0, ...sorted(missing, next.slice(0, at)).slice(at));
    } else {
      if (movable < 2) return null;
      const i = position();
      const j = position();
      const kind = below(rng, 3);
      if (kind === 0) next.splice(j, 0, ...next.splice(i, 1));
      else if (kind === 1) [next[i], next[j]] = [next[j]!, next[i]!];
      else {
        const lo = Math.min(i, j);
        const hi = Math.max(i, j) + 1;
        next.splice(lo, hi - lo, ...next.slice(lo, hi).reverse());
      }
    }
    return legal(next) ? next : null;
  };

  const { state: order } = annealState<readonly number[]>(begin, neighbour, score, {
    iters,
    t0: scale,
    floor: scale * 1e-3,
    rng,
  });
  let total = 0;
  for (let i = 1; i < order.length; i++) total += cost[order[i - 1]!]![order[i]!]!;
  return total === Infinity ? null : { order: [...order], cost: total, value: worth(order) };
}
