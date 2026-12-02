import * as React from "react";

export type AxisDirection = "higher" | "lower";

export type NiceScale = {
  min: number;
  max: number;
  ticks: number[];
  step: number;
};

/**
 * Compute clean 1-2-5 axis bounds and tick positions covering `[rawMin, rawMax]`.
 * Never crops a value: the returned `[min, max]` always contains `[rawMin, rawMax]`.
 */
export function niceScale(rawMin: number, rawMax: number, targetTicks = 5): NiceScale {
  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
    return { min: 0, max: 1, ticks: [0, 0.5, 1], step: 0.5 };
  }
  let lo = Math.min(rawMin, rawMax);
  let hi = Math.max(rawMin, rawMax);
  if (lo === hi) {
    const pad = lo === 0 ? 1 : Math.abs(lo) * 0.2;
    lo -= pad;
    hi += pad;
  }
  const span = hi - lo;
  const roughStep = span / Math.max(2, targetTicks - 1);
  const mag = 10 ** Math.floor(Math.log10(roughStep));
  const norm = roughStep / mag;
  const step = (norm <= 1.5 ? 1 : norm <= 3 ? 2 : norm <= 7 ? 5 : 10) * mag;

  const min = Math.floor(lo / step) * step;
  const max = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  const count = Math.round((max - min) / step);
  for (let i = 0; i <= count; i++) {
    // Round to eliminate IEEE-754 trailing decimals like 0.30000000000000004.
    const val = Number((min + i * step).toPrecision(12));
    ticks.push(Object.is(val, -0) ? 0 : val);
  }
  return { min: ticks[0] ?? min, max: ticks[ticks.length - 1] ?? max, ticks, step };
}

export type FrontierPoint = {
  id: string;
  x: number;
  y: number;
};

/**
 * Return the non-dominated (Pareto optimal) point IDs and the frontier points ordered along `x`.
 * A point A dominates B when A is at least as good on both axes and strictly better on at least one.
 */
export function paretoFrontier<T extends FrontierPoint>(
  points: readonly T[],
  xDirection: AxisDirection,
  yDirection: AxisDirection,
): { ids: Set<string>; ordered: T[] } {
  const valid = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  const betterOrEqualX = (a: number, b: number) => (xDirection === "higher" ? a >= b : a <= b);
  const strictlyBetterX = (a: number, b: number) => (xDirection === "higher" ? a > b : a < b);
  const betterOrEqualY = (a: number, b: number) => (yDirection === "higher" ? a >= b : a <= b);
  const strictlyBetterY = (a: number, b: number) => (yDirection === "higher" ? a > b : a < b);

  const nonDominated = valid.filter((candidate) => {
    return !valid.some(
      (other) =>
        other !== candidate &&
        betterOrEqualX(other.x, candidate.x) &&
        betterOrEqualY(other.y, candidate.y) &&
        (strictlyBetterX(other.x, candidate.x) || strictlyBetterY(other.y, candidate.y)),
    );
  });

  const ordered = [...nonDominated].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  return { ids: new Set(ordered.map((p) => p.id)), ordered };
}

export type DistributionSummary = {
  n: number;
  min: number;
  p25: number;
  median: number;
  p75: number;
  max: number;
  mean: number;
};

function linearQuantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return Number.NaN;
  if (sorted.length === 1) return sorted[0]!;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const frac = pos - lo;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * frac;
}

/** Compute five-number summary + mean for finite numeric observations. */
export function summarizeDistribution(values: readonly number[]): DistributionSummary | null {
  const finite = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (finite.length === 0) return null;
  let sum = 0;
  for (const v of finite) sum += v;
  return {
    n: finite.length,
    min: finite[0]!,
    p25: linearQuantile(finite, 0.25),
    median: linearQuantile(finite, 0.5),
    p75: linearQuantile(finite, 0.75),
    max: finite[finite.length - 1]!,
    mean: sum / finite.length,
  };
}

/** Empirical cumulative distribution function points `(x, proportion in [0, 1])`. */
export function ecdfPoints(values: readonly number[]): Array<{ x: number; y: number }> {
  const finite = values.filter(Number.isFinite).sort((a, b) => a - b);
  const n = finite.length;
  if (n === 0) return [];
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i++) {
    const x = finite[i]!;
    // Collapse ties to their highest cumulative proportion.
    if (i < n - 1 && finite[i + 1] === x) continue;
    out.push({ x, y: (i + 1) / n });
  }
  return out;
}

/** Deterministic jitter in `[-1, 1]` from a string/number key so visual snapshots never drift. */
export function deterministicJitter(key: string | number): number {
  const s = String(key);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Map unsigned 32-bit int to [-1, 1]
  return ((h >>> 0) / 0xffffffff) * 2 - 1;
}

/** Categorical chart colours from the Strata token contract (`--chart-1`…`--chart-5`). */
export const CHART_COLOURS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

export function chartColour(index: number): string {
  return CHART_COLOURS[((index % CHART_COLOURS.length) + CHART_COLOURS.length) % CHART_COLOURS.length]!;
}

/**
 * Measure a container's pixel width with ResizeObserver, falling back cleanly in jsdom/SSR.
 * Returns a callback ref so conditionally mounted containers (e.g. tab/mode switches) always
 * reattach observation when mounted and disconnect when unmounted.
 */
export function useContainerWidth(fallback = 560): readonly [(node: HTMLElement | null) => void, number] {
  const [node, setNode] = React.useState<HTMLElement | null>(null);
  const [width, setWidth] = React.useState(fallback);

  React.useLayoutEffect(() => {
    if (!node) return;
    const measure = () => {
      const w = node.getBoundingClientRect().width;
      if (w > 0) setWidth(Math.round(w));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [node]);

  return [setNode, width] as const;
}
