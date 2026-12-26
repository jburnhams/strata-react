/** Joint classification matching `KHR_physics_rigid_bodies` limits. */
export type KhrJointKind = "slide" | "hinge" | "spin" | "fixed";

/** Minimal `KHR_physics_rigid_bodies` joint limit entry. */
export type KhrJointLimit = {
  readonly linearAxes?: readonly number[];
  readonly angularAxes?: readonly number[];
  readonly min?: number;
  readonly max?: number;
};

/**
 * Classifies a `KHR_physics_rigid_bodies` joint across the given `axes` (default `[0, 1, 2]`).
 *
 * In `KHR_physics_rigid_bodies`, unlisted axes remain unconstrained: a joint is classified as
 * `"fixed"` only when every axis in `axes` has a locked angular limit (`max <= min`), and
 * otherwise reports `"spin"` about the first unlocked axis in `axes` (for example, locking only
 * axis `0` leaves axes `1` and `2` free, returning `{ kind: "spin", axis: 1 }`). Single-axis
 * callers such as `src/interactive/physics.ts` pass `[0]`.
 */
export function classifyKhrJoint(
  limits: readonly KhrJointLimit[],
  axes: readonly (0 | 1 | 2)[] = [0, 1, 2],
): {
  kind: KhrJointKind;
  axis: 0 | 1 | 2;
  min: number;
  max: number;
} {
  const isFree = (l: KhrJointLimit) => l.min === undefined || l.max === undefined || l.max > l.min;
  const firstAxis = (list?: readonly number[]): 0 | 1 | 2 | null => {
    for (const a of axes) {
      if (list?.includes(a)) return a;
    }
    return null;
  };
  for (const l of limits) {
    const axis = firstAxis(l.linearAxes);
    if (axis !== null && isFree(l)) return { kind: "slide", axis, min: l.min ?? -1, max: l.max ?? 1 };
  }
  for (const l of limits) {
    const axis = firstAxis(l.angularAxes);
    if (axis !== null && isFree(l)) return { kind: "hinge", axis, min: l.min ?? -Math.PI, max: l.max ?? Math.PI };
  }
  const lockedAngular = new Set<0 | 1 | 2>();
  for (const l of limits) {
    if (!isFree(l)) {
      for (const a of axes) {
        if (l.angularAxes?.includes(a)) lockedAngular.add(a);
      }
    }
  }
  const unlockedAxis = axes.find((a) => !lockedAngular.has(a));
  if (unlockedAxis !== undefined) {
    return { kind: "spin", axis: unlockedAxis, min: -Infinity, max: Infinity };
  }
  return { kind: "fixed", axis: axes[0] ?? 0, min: 0, max: 0 };
}
