import { describe, expect, it } from "vite-plus/test";
import {
  accept,
  anneal,
  annealState,
  annealSubset,
  beamSearch,
  bootstrapInterval,
  clearlyBehind,
  createRng,
  crossEntropy,
  newRecord,
  orderWithPrecedence,
  paretoFront,
  pointKey,
  race,
  raceOrder,
  ranking,
  recordGap,
  rungSizes,
  spaceNeighbour,
  spacePoints,
  wilson,
  type Evaluate,
  type Space,
} from "../../src/search";

const items = Array.from({ length: 50 }, (_, i) => i);

describe("createRng", () => {
  it("replays for a seed and stays in [0, 1)", () => {
    const draw = (seed: number) => Array.from({ length: 100 }, createRng(seed));
    expect(draw(3)).toEqual(draw(3));
    expect(draw(3)).not.toEqual(draw(4));
    expect(draw(3).every((x) => x >= 0 && x < 1)).toBe(true);
  });
});

describe("annealing over a state", () => {
  it("takes what does not lose, and nothing that loses at temperature 0, drawing only when it loses", () => {
    let draws = 0;
    const rng = () => (draws++, 0);
    expect(accept(0, 0, rng)).toBe(true);
    expect(accept(-1, 0, rng)).toBe(false);
    expect(draws).toBe(0);
    expect(accept(-1, 1, rng)).toBe(true);
    expect(draws).toBe(1);
  });

  it("finds a peak and skips refused proposals", () => {
    const rng = createRng(1);
    let scored = 0;
    const found = annealState(
      0,
      (x, step) => (step % 2 ? null : x + (rng() < 0.5 ? -1 : 1)),
      (x) => (scored++, -Math.abs(x - 7)),
      { iters: 2000, rng },
    );
    expect(found.state).toBe(7);
    expect(scored).toBe(1001);
  });

  it("picks the best k of n, and refuses a bad k or start", () => {
    const worth = [1, 9, 2, 8, 3, 7];
    const score = (s: readonly number[]) => s.reduce((t, i) => t + worth[i]!, 0) / 30;
    const found = annealSubset(6, 3, score, { iters: 500, rng: createRng(2) });
    expect(found.state).toEqual([1, 3, 5]);
    expect(annealSubset(2, 2, () => 1, { iters: 5, rng: createRng(0) }).state).toEqual([0, 1]);
    expect(() => annealSubset(2, 3, score, { iters: 1, rng: createRng(0) })).toThrow(RangeError);
    expect(() => annealSubset(4, 2, score, { iters: 1, rng: createRng(0), start: [1, 1] })).toThrow(RangeError);
  });
});

const space: Space = {
  factors: { author: ["a", "b", "c"], judge: ["a", "b", "c"] },
  valid: (p) => p.author !== p.judge,
};
const quality: Record<string, number> = { a: 0.2, b: 0.5, c: 0.9 };
const evaluate: Evaluate = (point, asked) => ({
  values: new Map(asked.map((i) => [i, quality[point[0] as string]!])),
  aux: new Map(asked.map((i) => [i, quality[point[0] as string]! + 0.1])),
  cost: asked.length,
});

describe("a space of combinations", () => {
  it("lists the valid points and moves one factor at a time", () => {
    expect(spacePoints(space)).toHaveLength(6);
    const next = spaceNeighbour(space, ["a", "b"], createRng(0));
    expect(next.filter((v, i) => v !== ["a", "b"][i])).toHaveLength(1);
    expect(next[0]).not.toBe(next[1]);
    expect(spaceNeighbour({ factors: { x: [1] } }, [1], createRng(0))).toEqual([1]);
  });

  it("anneals to the best combination, the same way for the same seed", async () => {
    const run = () => anneal(space, items, evaluate, { steps: 30, seed: 1 });
    const { records, trail } = await run();
    const top = ranking(records)[0]!;
    expect(top.point[0]).toBe("c");
    expect(recordGap(top)).toBeCloseTo(0.1);
    expect(trail).toHaveLength(30);
    expect(trail.at(-1)!.best![0]).toBe("c");
    expect((await run()).trail).toEqual(trail);
  });

  it("stops at the spend limit, asks a lost item again and refuses an empty space", async () => {
    const limited = await anneal(space, items, evaluate, { steps: 30, maxCost: 1 });
    expect(limited.trail).toHaveLength(1);
    const lost = await anneal({ factors: { x: [1] } }, items, (_p, asked) => ({
      values: new Map(asked.map((i) => [i, null])),
    }));
    expect(lost.trail.every((s) => s.value === null && s.best === null)).toBe(true);
    await expect(anneal({ factors: { x: [] } }, items, evaluate)).rejects.toThrow("no valid combination");
  });
});

describe("race", () => {
  it("doubles the rungs", () => {
    expect(rungSizes(50)).toEqual([8, 16, 32, 50]);
    expect(rungSizes(5)).toEqual([5]);
    expect(rungSizes(0)).toEqual([0]);
  });

  it("orders items by the seed alone", () => {
    expect(raceOrder(items, 1)).toEqual(raceOrder([...items].reverse(), 1));
    expect(raceOrder(items, 1)).not.toEqual(raceOrder(items, 2));
  });

  it("drops the clearly worse early, never the kept one, and costs a loser little", async () => {
    const points = [["a"], ["b"], ["c"]];
    const asked: Record<string, number> = { a: 0, b: 0, c: 0 };
    const noisy: Evaluate = (p, todo) => {
      asked[p[0] as string]! += todo.length;
      return { values: new Map(todo.map((i) => [i, quality[p[0] as string]! + ((i as number) % 2) * 0.05])) };
    };
    const { records, dropped } = await race(points, items, noisy, { keep: [["a"]] });
    expect([...dropped]).toEqual([[pointKey(["b"]), 8]]);
    expect(asked).toEqual({ a: 50, b: 8, c: 50 });
    expect(ranking(records)[0]!.point).toEqual(["c"]);
  });

  it("judges nothing on fewer than two scores", () => {
    const one = newRecord([1]);
    one.values.set(0, 1);
    expect(clearlyBehind(new Map([["[1]", one]]))).toEqual([]);
  });
});

describe("beamSearch", () => {
  // Positions on a line: a step of 1 or 2, scored by how far along, with a penalty for the big step.
  interface S {
    at: number;
    pay: number;
  }
  const options = {
    start: [{ at: 0, pay: 0 }],
    expand: (s: S) =>
      s.at >= 4
        ? []
        : [
            { at: s.at + 1, pay: s.pay },
            { at: s.at + 2, pay: s.pay + 0.5 },
          ],
    cell: (s: S) => s.at,
    width: 4,
    maxDepth: 10,
  };
  const score = (s: S) => s.at - s.pay;

  it("returns the best path and why each other option was left", async () => {
    const found = await beamSearch({ ...options, score });
    expect(found.path.map((o) => o.state.at)).toEqual([0, 1, 2, 3, 5]);
    expect(found.best.score).toBe(4.5);
    expect(found.path.at(-1)).toBe(found.best);
    const second = found.trace[2]!.options;
    expect(second.map((o) => o.score)).toEqual([...second.map((o) => o.score)].sort((a, b) => b - a));
    expect(second.some((o) => o.outcome === "cell")).toBe(true);
    for (const o of second) expect(found.trace[1]!.options.some((p) => p.id === o.parent)).toBe(true);
  });

  it("cuts to the width, stops at maxDepth and scores a depth in one batch", async () => {
    const batches: number[] = [];
    const found = await beamSearch({
      ...options,
      width: 1,
      maxDepth: 2,
      evaluate: async (states, depth) => {
        batches.push(depth);
        return states.map(score);
      },
    });
    expect(batches).toEqual([0, 1, 2]);
    expect(found.trace[1]!.options.map((o) => o.outcome)).toEqual(["kept", "width"]);
    expect(found.best.state.at).toBe(4);
  });

  it("keeps one state per cell, and without cells keeps all up to the width", async () => {
    const two = { ...options, score, start: [options.start[0]!, options.start[0]!], maxDepth: 0 };
    expect((await beamSearch(two)).trace[0]!.options.map((o) => o.outcome)).toEqual(["kept", "cell"]);
    const free = await beamSearch({ ...two, cell: undefined });
    expect(free.trace[0]!.options.map((o) => o.outcome)).toEqual(["kept", "kept"]);
  });

  it("refuses no start, a short batch and a NaN", async () => {
    await expect(beamSearch({ ...options, score, start: [] })).rejects.toThrow(RangeError);
    await expect(beamSearch({ ...options, evaluate: () => [] })).rejects.toThrow("0 scores for 1 states");
    await expect(beamSearch({ ...options, score: () => NaN })).rejects.toThrow("NaN");
  });
});

// Every legal order, so the walk's answer can be checked against the true best.
function bruteForce(problem: Parameters<typeof orderWithPrecedence>[0]) {
  const { cost, start, end, before = [], optional = new Map<number, number>() } = problem;
  let best = -Infinity;
  const walk = (order: number[], total: number) => {
    const last = order.at(-1)!;
    const done = (end === undefined || last === end) && cost.every((_, i) => optional.has(i) || order.includes(i));
    if (done) best = Math.max(best, total);
    if (last === end) return;
    cost.forEach((_, i) => {
      if (order.includes(i) || before.some(([a, b]) => b === i && !order.includes(a))) return;
      walk([...order, i], total - cost[last]![i]! + (optional.get(i) ?? 0));
    });
  };
  walk([start], 0);
  return best;
}

describe("orderWithPrecedence", () => {
  const grid = (xs: number[]) => xs.map((a) => xs.map((b) => Math.abs(a - b)));

  it("visits a key before its door and takes only the extras worth their detour", () => {
    const found = orderWithPrecedence({
      cost: grid([0, 10, -2, 3, 40]),
      start: 0,
      end: 1,
      before: [[2, 1]],
      optional: new Map([
        [3, 1],
        [4, 100],
      ]),
    })!;
    expect(found.order[0]).toBe(0);
    expect(found.order.at(-1)).toBe(1);
    expect(found.order.indexOf(2)).toBeGreaterThan(0);
    expect(found.order).toContain(4);
    expect(found.value - found.cost).toBe(101 - found.cost);
  });

  it("brings an optional node in with what it needs", () => {
    const found = orderWithPrecedence({
      cost: grid([0, 5, 10]),
      start: 0,
      before: [[1, 2]],
      optional: new Map([
        [1, 0],
        [2, 50],
      ]),
    })!;
    expect(found).toEqual({ order: [0, 1, 2], cost: 10, value: 50 });
  });

  it("matches brute force on random problems", () => {
    for (let seed = 0; seed < 8; seed++) {
      const rng = createRng(seed);
      const at = Array.from({ length: 8 }, () => [rng() * 100, rng() * 100] as const);
      const problem = {
        cost: at.map(([x, y]) => at.map(([u, v]) => Math.hypot(x - u, y - v))),
        start: 0,
        end: 7,
        before: [
          [1, 2],
          [3, 4],
        ] as const,
        optional: new Map([
          [4, 60],
          [5, 40],
          [6, 20],
        ]),
        seed,
      };
      const found = orderWithPrecedence(problem)!;
      expect(found.value - found.cost).toBeCloseTo(bruteForce(problem), 6);
      expect(orderWithPrecedence(problem)).toEqual(found);
    }
  });

  it("goes round a missing way, or says there is none", () => {
    const x = Infinity;
    const cost = [
      [0, x, 1],
      [1, 0, 1],
      [1, 1, 0],
    ];
    expect(orderWithPrecedence({ cost, start: 0 })!.order).toEqual([0, 2, 1]);
    expect(
      orderWithPrecedence({
        cost: [
          [0, x],
          [x, 0],
        ],
        start: 0,
      }),
    ).toBeNull();
  });

  it("refuses pairs that cannot be met and bad input", () => {
    const cost = grid([0, 1, 2]);
    expect(() =>
      orderWithPrecedence({
        cost,
        start: 0,
        before: [
          [1, 2],
          [2, 1],
        ],
      }),
    ).toThrow("cycle");
    expect(() => orderWithPrecedence({ cost, start: 0, before: [[1, 0]] })).toThrow("cannot be met");
    expect(() => orderWithPrecedence({ cost, start: 0, end: 1, before: [[1, 2]] })).toThrow("cannot be met");
    expect(() => orderWithPrecedence({ cost, start: 3 })).toThrow(RangeError);
    expect(() => orderWithPrecedence({ cost: [[-1]], start: 0 })).toThrow(RangeError);
  });
});

describe("crossEntropy", () => {
  const score = ([a, b]: number[]) => -((a! - 3) ** 2) - (b! + 2) ** 2;

  it("closes in on a peak, the same way for the same seed and however it is scored", async () => {
    const start = { mean: [0, 0], std: [5, 5], seed: 4 };
    const one = await crossEntropy({ ...start, score });
    expect(one.best[0]).toBeCloseTo(3, 2);
    expect(one.best[1]).toBeCloseTo(-2, 2);
    expect(one.std[0]).toBeLessThan(0.1);
    expect(await crossEntropy({ ...start, evaluate: (xs) => xs.map(score) })).toEqual(one);
  });

  it("refuses mismatched sizes", async () => {
    await expect(crossEntropy({ mean: [0], std: [], score })).rejects.toThrow(RangeError);
    await expect(crossEntropy({ mean: [0], std: [1], elite: 9, population: 4, score })).rejects.toThrow(RangeError);
  });
});

describe("paretoFront", () => {
  it("keeps what nothing beats, equals included, in order", () => {
    const runs = [
      [1, 5],
      [3, 3],
      [2, 2],
      [3, 3],
      [5, 1],
    ];
    expect(paretoFront(runs, (r) => r)).toEqual([runs[0], runs[1], runs[3], runs[4]]);
  });
});

describe("stats", () => {
  it("gives strata-python's Wilson interval", () => {
    const { share, low, high } = wilson(8, 10);
    expect(share).toBe(0.8);
    expect(low).toBeCloseTo(0.4901625, 6);
    expect(high).toBeCloseTo(0.9433178, 6);
    expect(wilson(0, 0).share).toBeNaN();
  });

  it("bootstraps a repeatable interval around the statistic", () => {
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    const interval = bootstrapInterval(items, mean)!;
    expect(interval.low).toBeLessThan(24.5);
    expect(interval.high).toBeGreaterThan(24.5);
    expect(bootstrapInterval(items, mean)).toEqual(interval);
    expect(bootstrapInterval([], mean)).toBeNull();
  });
});

describe("edge cases", () => {
  it("stops evaluating once the budget is spent", async () => {
    let asked = 0;
    await anneal(
      { factors: { a: [1, 2] } },
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      (_, items) => {
        asked += items.length;
        return { values: new Map(items.map((i) => [i, 1])), cost: items.length };
      },
      { probe: 4, maxCost: 4 },
    );
    expect(asked).toBe(4);
  });

  it("gives a scorer only the state", async () => {
    const result = await beamSearch<string>({
      start: ["10", "20"],
      expand: () => [],
      score: parseInt,
      width: 2,
      maxDepth: 1,
    });
    expect(result.best.state).toBe("20");
  });

  it("keeps lookalike points and items apart", () => {
    expect(pointKey([Infinity])).not.toBe(pointKey([null as never]));
    expect(raceOrder([1, "1"])).toEqual(raceOrder(["1", 1]));
  });
});
