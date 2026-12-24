/**
 * The items no other item beats: one dominates another when it is at least as high on every objective and higher on one
 * (negate an objective that should be low). Input order is kept, and so are equals.
 */
export function paretoFront<T>(items: readonly T[], objectives: (item: T) => readonly number[]): T[] {
  const scored = items.map((item) => ({ item, at: objectives(item) }));
  const dominates = (a: readonly number[], b: readonly number[]) =>
    a.every((v, i) => v >= b[i]!) && a.some((v, i) => v > b[i]!);
  return scored.filter((s) => !scored.some((o) => dominates(o.at, s.at))).map((s) => s.item);
}
