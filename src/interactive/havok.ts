import type { ConstraintAxis, HavokPhysicsWithBindings, HP_BodyId, HP_ShapeId } from "@babylonjs/havok";

// Havok's own API, only as far as `ScenePlayer` needs it. Babylon Lite's physics has no constraint motors, and a
// drawer that stays where it is put, a lid that opens and a chain that drives a wheel are all motors or impulses, so
// the world is Havok's and Lite only draws it.

export type Vec = [number, number, number];
export type Quat = [number, number, number, number];

export function havokWorld(hk: HavokPhysicsWithBindings, gravity: Vec = [0, -9.81, 0]) {
  const world = hk.HP_World_Create()[1];
  hk.HP_World_SetGravity(world, gravity);
  const made: { shapes: HP_ShapeId[]; bodies: HP_BodyId[] } = { shapes: [], bodies: [] };
  return {
    sphere(centre: Vec, radius: number) {
      const shape = hk.HP_Shape_CreateSphere(centre, radius)[1];
      made.shapes.push(shape);
      return shape;
    },
    box(centre: Vec, size: Vec) {
      const shape = hk.HP_Shape_CreateBox(centre, [0, 0, 0, 1], size)[1];
      made.shapes.push(shape);
      return shape;
    },
    /** A body of `shape` at a place; `mass` 0 is fixed to the world. */
    body(shape: HP_ShapeId, mass: number, at: Vec, turn: Quat = [0, 0, 0, 1]) {
      const body = hk.HP_Body_Create()[1];
      hk.HP_Body_SetShape(body, shape);
      hk.HP_Body_SetMotionType(body, mass ? hk.MotionType.DYNAMIC : hk.MotionType.STATIC);
      if (mass) {
        const [centre, , inertia, orientation] = hk.HP_Shape_BuildMassProperties(shape)[1];
        hk.HP_Body_SetMassProperties(body, [centre, mass, inertia.map((v) => v * mass) as Vec, orientation]);
      }
      hk.HP_Body_SetQTransform(body, [at, turn]);
      hk.HP_World_AddBody(world, body, false);
      made.bodies.push(body);
      return body;
    },
    /**
     * Joins two bodies with every axis locked but `free`, which turns (or slides) between `min` and `max` about the
     * anchors' first axis, and has a motor held to a speed with no more than a given force.
     */
    joint(
      parent: HP_BodyId,
      child: HP_BodyId,
      anchors: { parent: Vec; child: Vec; axis: Vec; perpendicular: Vec },
      free: ConstraintAxis,
      limits: { min?: number; max?: number } = {},
    ) {
      const joint = hk.HP_Constraint_Create()[1];
      hk.HP_Constraint_SetParentBody(joint, parent);
      hk.HP_Constraint_SetChildBody(joint, child);
      hk.HP_Constraint_SetAnchorInParent(joint, anchors.parent, anchors.axis, anchors.perpendicular);
      hk.HP_Constraint_SetAnchorInChild(joint, anchors.child, anchors.axis, anchors.perpendicular);
      const axes = hk.ConstraintAxis;
      for (const axis of [
        axes.LINEAR_X,
        axes.LINEAR_Y,
        axes.LINEAR_Z,
        axes.ANGULAR_X,
        axes.ANGULAR_Y,
        axes.ANGULAR_Z,
      ]) {
        const mode = hk.ConstraintAxisLimitMode;
        const limited = limits.min !== undefined && limits.max !== undefined;
        hk.HP_Constraint_SetAxisMode(joint, axis, axis !== free ? mode.LOCKED : limited ? mode.LIMITED : mode.FREE);
      }
      if (limits.min !== undefined) hk.HP_Constraint_SetAxisMinLimit(joint, free, limits.min);
      if (limits.max !== undefined) hk.HP_Constraint_SetAxisMaxLimit(joint, free, limits.max);
      hk.HP_Constraint_SetEnabled(joint, 1);
      return {
        motor(speed: number, force: number) {
          hk.HP_Constraint_SetAxisMotorType(joint, free, hk.ConstraintMotorType.VELOCITY);
          hk.HP_Constraint_SetAxisMotorTarget(joint, free, speed);
          hk.HP_Constraint_SetAxisMotorMaxForce(joint, free, force);
        },
      };
    },
    step: (seconds: number) => void hk.HP_World_Step(world, seconds),
    at: (body: HP_BodyId) => hk.HP_Body_GetQTransform(body)[1],
    dispose() {
      for (const body of made.bodies) {
        hk.HP_World_RemoveBody(world, body);
        hk.HP_Body_Release(body);
      }
      for (const shape of made.shapes) hk.HP_Shape_Release(shape);
      hk.HP_World_Release(world);
    },
  };
}
