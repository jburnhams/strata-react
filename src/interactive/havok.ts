import type {
  ConstraintAxis,
  HavokPhysicsWithBindings,
  HP_BodyId,
  HP_ConstraintId,
  HP_ShapeId,
} from "@babylonjs/havok";
import type { Quat, Vec } from "./glb";

// Havok's own API, only as far as `ScenePlayer` needs it. Babylon Lite's physics has no constraint motors, and a
// drawer that stays where it is put, a lid that opens and a chain that drives a wheel are all motors or impulses, so
// the world is Havok's and Lite only draws it.

export function havokWorld(hk: HavokPhysicsWithBindings, gravity: Vec = [0, -9.81, 0]) {
  const world = hk.HP_World_Create()[1];
  hk.HP_World_SetGravity(world, gravity);
  const made: { shapes: HP_ShapeId[]; bodies: HP_BodyId[]; joints: HP_ConstraintId[] } = {
    shapes: [],
    bodies: [],
    joints: [],
  };
  const kept = (shape: HP_ShapeId) => {
    made.shapes.push(shape);
    return shape;
  };
  return {
    sphere: (centre: Vec, radius: number) => kept(hk.HP_Shape_CreateSphere(centre, radius)[1]),
    box: (centre: Vec, size: Vec) => kept(hk.HP_Shape_CreateBox(centre, [0, 0, 0, 1], size)[1]),
    /** The smallest solid with no dents that holds every point. */
    hull(points: readonly Vec[]) {
      // Havok reads the points from its own memory.
      const at = hk._malloc(points.length * 12);
      new Float32Array(hk.HEAPU8.buffer, at, points.length * 3).set(points.flat());
      const shape = hk.HP_Shape_CreateConvexHull(at, points.length)[1];
      hk._free(at);
      return kept(shape);
    },
    /** Several shapes as one. */
    together(shapes: readonly HP_ShapeId[]) {
      const whole = kept(hk.HP_Shape_CreateContainer()[1]);
      for (const part of shapes)
        hk.HP_Shape_AddChild(whole, part, [
          [0, 0, 0],
          [0, 0, 0, 1],
          [1, 1, 1],
        ]);
      return whole;
    },
    /** How a shape feels, and what it is (`is`) and touches (`touches`), as bits. */
    surface(shape: HP_ShapeId, friction: number, bounce: number, is: number, touches: number) {
      const combine = hk.MaterialCombine.GEOMETRIC_MEAN;
      hk.HP_Shape_SetMaterial(shape, [friction, friction, bounce, combine, hk.MaterialCombine.MAXIMUM]);
      hk.HP_Shape_SetFilterInfo(shape, [is, touches]);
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
     * Joins two bodies. An axis named in `limits` is held between them (locked where they meet); one not named is
     * free, as `KHR_physics_rigid_bodies` has it. Each axis has a motor held to a speed with no more than a given force.
     */
    joint(
      parent: HP_BodyId,
      child: HP_BodyId,
      a: { pivot: Vec; axis: Vec; perpendicular: Vec },
      b: { pivot: Vec; axis: Vec; perpendicular: Vec },
      limits: readonly { axis: ConstraintAxis; min?: number; max?: number }[],
    ) {
      const joint = hk.HP_Constraint_Create()[1];
      hk.HP_Constraint_SetParentBody(joint, parent);
      hk.HP_Constraint_SetChildBody(joint, child);
      hk.HP_Constraint_SetAnchorInParent(joint, a.pivot, a.axis, a.perpendicular);
      hk.HP_Constraint_SetAnchorInChild(joint, b.pivot, b.axis, b.perpendicular);
      const mode = hk.ConstraintAxisLimitMode;
      for (const { axis, min = -Infinity, max = Infinity } of limits) {
        const free = min === -Infinity && max === Infinity;
        hk.HP_Constraint_SetAxisMode(joint, axis, free ? mode.FREE : max > min ? mode.LIMITED : mode.LOCKED);
        if (min > -Infinity) hk.HP_Constraint_SetAxisMinLimit(joint, axis, min);
        if (max < Infinity) hk.HP_Constraint_SetAxisMaxLimit(joint, axis, max);
      }
      hk.HP_Constraint_SetCollisionsEnabled(joint, 0);
      hk.HP_Constraint_SetEnabled(joint, 1);
      made.joints.push(joint);
      return {
        motor(axis: ConstraintAxis, speed: number, force: number) {
          hk.HP_Constraint_SetAxisMotorType(joint, axis, hk.ConstraintMotorType.VELOCITY);
          hk.HP_Constraint_SetAxisMotorTarget(joint, axis, speed);
          hk.HP_Constraint_SetAxisMotorMaxForce(joint, axis, force);
        },
      };
    },
    step(seconds: number) {
      hk.HP_World_SetIdealStepTime(world, seconds); // or joints are solved as for 60 steps a second, and sag
      hk.HP_World_Step(world, seconds);
    },
    at: (body: HP_BodyId) => hk.HP_Body_GetQTransform(body)[1],
    dispose() {
      for (const joint of made.joints) hk.HP_Constraint_Release(joint);
      for (const body of made.bodies) {
        hk.HP_World_RemoveBody(world, body);
        hk.HP_Body_Release(body);
      }
      for (const shape of made.shapes) hk.HP_Shape_Release(shape);
      hk.HP_World_Release(world);
    },
  };
}
