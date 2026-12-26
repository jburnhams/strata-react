/** Joint classification matching `KHR_physics_rigid_bodies` limits. */
export type KhrJointKind = "slide" | "hinge" | "spin" | "fixed";

/** Minimal `KHR_physics_rigid_bodies` joint limit entry. */
export type KhrJointLimit = {
  readonly linearAxes?: readonly number[];
  readonly angularAxes?: readonly number[];
  readonly min?: number;
  readonly max?: number;
};

/** Classifies a `KHR_physics_rigid_bodies` joint across axes 0 (X), 1 (Y), and 2 (Z). */
export function classifyKhrJoint(limits: readonly KhrJointLimit[]): {
  kind: KhrJointKind;
  axis: 0 | 1 | 2;
  min: number;
  max: number;
} {
  const isFree = (l: KhrJointLimit) => l.min === undefined || l.max === undefined || l.max > l.min;
  const firstAxis = (axes?: readonly number[]): 0 | 1 | 2 | null => {
    for (const a of [0, 1, 2] as const) {
      if (axes?.includes(a)) return a;
    }
    return null;
  };
  for (const l of limits) {
    const axis = firstAxis(l.linearAxes);
    if (axis !== null && isFree(l)) return { kind: "slide", axis, min: l.min ?? -1, max: l.max ?? 1 };
  }
  const turn = limits.find((l) => firstAxis(l.angularAxes) !== null);
  if (!turn) return { kind: "spin", axis: 0, min: -Infinity, max: Infinity };
  const axis = firstAxis(turn.angularAxes) ?? 0;
  if (isFree(turn)) return { kind: "hinge", axis, min: turn.min ?? -Math.PI, max: turn.max ?? Math.PI };
  return { kind: "fixed", axis, min: 0, max: 0 };
}
