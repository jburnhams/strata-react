/** A seeded random generator: each call gives the next number in [0, 1). */
export type Rng = () => number;

/**
 * A small deterministic generator (mulberry32): the same seed gives the same numbers in every browser, worker and Node,
 * so a search can be replayed. Not for security.
 */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number in [0, n). */
export const below = (rng: Rng, n: number): number => Math.floor(rng() * n);

/** One of a non-empty list. */
export const pick = <T>(rng: Rng, list: readonly T[]): T => list[below(rng, list.length)]!;

/** A shuffled copy. */
export function shuffled<T>(rng: Rng, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = below(rng, i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
