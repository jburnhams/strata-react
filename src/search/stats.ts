// How far to trust a number, ported from strata-python `stats.py`: the Wilson interval and the seeded bootstrap.
import { below, createRng } from "./rng";

/** A share with its interval. */
export interface Interval {
  low: number;
  high: number;
}

/**
 * The Wilson score interval for `k` successes in `n` trials (95 % by default), right near 0 and 1 where the normal
 * approximation is not. NaNs for `n` = 0.
 */
export function wilson(k: number, n: number, z = 1.959963984540054): Interval & { share: number } {
  if (n === 0) return { share: NaN, low: NaN, high: NaN };
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { share: p, low: Math.max(0, c - h), high: Math.min(1, c + h) };
}

// Linear interpolation between order statistics (numpy's default).
function quantile(sorted: readonly number[], q: number): number {
  const at = q * (sorted.length - 1);
  const i = Math.floor(at);
  const j = Math.min(i + 1, sorted.length - 1);
  return sorted[i]! + (sorted[j]! - sorted[i]!) * (at - i);
}

/**
 * The interval of `statistic` over `n` resamples (with replacement) of the samples: by default 200 and the middle 90 %,
 * as strata-python's `intervals`. Seeded, so a report repeats. A resample whose statistic is NaN is left out. `null` for
 * no samples.
 */
export function bootstrapInterval<T>(
  samples: readonly T[],
  statistic: (resample: T[]) => number,
  { n = 200, level = 0.9, seed = 20261123 }: { n?: number; level?: number; seed?: number } = {},
): Interval | null {
  if (!samples.length) return null;
  const rng = createRng(seed);
  const values: number[] = [];
  for (let run = 0; run < n; run++) {
    const value = statistic(samples.map(() => samples[below(rng, samples.length)]!));
    if (!Number.isNaN(value)) values.push(value);
  }
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const tail = (1 - level) / 2;
  return { low: quantile(values, tail), high: quantile(values, 1 - tail) };
}
