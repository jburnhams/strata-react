// The cross-entropy method: draw vectors from a normal distribution per parameter, keep the best few, refit, repeat.
// For continuous parameters with no gradient (a jump's timing and turn rate), and a whole generation scores at once.
import { createRng } from "./rng";

/** How {@link crossEntropy} scores: one vector at a time, or a whole generation at once. */
export type CrossEntropyScoring =
  | {
      /** Higher is better. */
      score: (x: number[]) => number | Promise<number>;
      evaluate?: never;
    }
  | {
      /** Scores a generation in one call, in order, so the caller can share it between workers. Higher is better. */
      evaluate: (xs: number[][], iteration: number) => readonly number[] | Promise<readonly number[]>;
      score?: never;
    };

/** What {@link crossEntropy} searches. */
export type CrossEntropyOptions = CrossEntropyScoring & {
  /** Where the search starts. */
  mean: readonly number[];
  /** The starting spread of each parameter. */
  std: readonly number[];
  /** Vectors drawn each generation. Default 50. */
  population?: number;
  /** The best this many refit the distribution. Default a tenth of the population, at least 2. */
  elite?: number;
  /** Generations. Default 20. */
  iterations?: number;
  /** Default 0. */
  seed?: number;
};

/** What {@link crossEntropy} found. */
export interface CrossEntropyResult {
  /** The best vector drawn. */
  best: number[];
  score: number;
  /** The final distribution. */
  mean: number[];
  std: number[];
}

/** Maximises a score over a vector of continuous parameters. Deterministic for a seed and a deterministic score. */
export async function crossEntropy(options: CrossEntropyOptions): Promise<CrossEntropyResult> {
  const { population = 50, iterations = 20, seed = 0 } = options;
  const elite = options.elite ?? Math.min(population, Math.max(2, Math.round(population / 10)));
  if (options.mean.length !== options.std.length) throw new RangeError("mean and std must be the same length");
  if (
    ![iterations, population, elite].every(Number.isInteger) ||
    !(iterations >= 1 && elite >= 1 && elite <= population)
  ) {
    throw new RangeError("need at least one iteration and 1 <= elite <= population");
  }
  const rng = createRng(seed);
  // Box-Muller; `1 - rng()` is never 0.
  const normal = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  let mean = [...options.mean];
  let std = [...options.std];
  let best: number[] | undefined;
  let bestScore = -Infinity;
  for (let iteration = 0; iteration < iterations; iteration++) {
    const xs = Array.from({ length: population }, () => mean.map((m, i) => m + std[i]! * normal()));
    const scores = options.evaluate
      ? await options.evaluate(
          xs.map((x) => [...x]),
          iteration,
        )
      : await Promise.all(xs.map(async (x) => options.score([...x])));
    if (scores.length !== xs.length) throw new Error(`${scores.length} scores for ${xs.length} vectors`);
    if (scores.some(Number.isNaN)) throw new Error("a score is NaN");
    const ranked = xs
      .map((x, i) => ({ x, score: scores[i]! }))
      .sort((a, b) => (a.score === b.score ? 0 : b.score > a.score ? 1 : -1));
    const top = ranked.slice(0, elite);
    if (!best || top[0]!.score > bestScore) {
      best = top[0]!.x;
      bestScore = top[0]!.score;
    }
    mean = mean.map((_, i) => top.reduce((s, t) => s + t.x[i]!, 0) / elite);
    std = mean.map((m, i) => Math.sqrt(top.reduce((s, t) => s + (t.x[i]! - m) ** 2, 0) / elite));
  }
  return { best: best!, score: bestScore, mean, std };
}
