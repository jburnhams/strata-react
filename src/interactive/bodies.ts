import type { ConstraintAxis, HavokPhysicsWithBindings, HP_BodyId, HP_ShapeId } from "@babylonjs/havok";
import { add, cross, inverse, readGlb, sub, turned, type Place, type Quat, type Vec } from "./glb";
import { havokWorld } from "./havok";
import type { KhrJointLimit } from "./khr-physics";

// The rigid bodies and joints a glTF file declares (the KHR_physics_rigid_bodies draft, glTF PR 2424), built with
// Havok's own API from the file alone. No renderer reads it for us, and Babylon Lite's physics has no constraint motors.
// What is read: `motion` (mass, centre of mass, inertia), `collider` (the convex hull of a node's mesh, or a
// `KHR_implicit_shapes` box or sphere), physics materials, and joints between two bodies; a jointed part with no
// `motion` is fixed to the world. Bodies touch the ground and not each other: a jointed machine's parts overlap by
// design. Whoever draws the file moves its nodes to where the bodies are.

type Collider = { geometry?: { node?: number; mesh?: number; shape?: number }; physicsMaterial?: number };
type Shape = { box?: { size?: [number, number, number] }; sphere?: { radius?: number } };
type Physics = {
  motion?: { mass?: number; centerOfMass?: [number, number, number]; inertiaDiagonal?: [number, number, number] };
  collider?: Collider;
  joint?: { connectedNode: number; joint: number };
};
type Limit = KhrJointLimit;
export type GltfJson = {
  nodes?: { name?: string; children?: number[]; extensions?: { KHR_physics_rigid_bodies?: Physics } }[];
  scenes?: { extras?: { strata?: { vehicle?: unknown } } }[];
  extensions?: {
    KHR_implicit_shapes?: { shapes?: Shape[] };
    KHR_physics_rigid_bodies?: {
      physicsMaterials?: { dynamicFriction?: number; restitution?: number }[];
      physicsJoints?: { limits?: Limit[] }[];
    };
  };
};

export function hasBodies(json: GltfJson): boolean {
  return !!json.nodes?.some((n) => n.extensions?.KHR_physics_rigid_bodies?.motion);
}

export type Body = ReturnType<typeof handle>;
export type Bodies = ReturnType<typeof buildBodies>;

/** One body, to read and push. Directions and points are in the world unless said to be the body's own. */
function handle(
  hk: HavokPhysicsWithBindings,
  id: HP_BodyId,
  node: number,
  mass: number,
  centre: Vec,
  corners: readonly Vec[],
  balls: readonly { centre: Vec; radius: number }[],
) {
  const at = () => hk.HP_Body_GetQTransform(id)[1][0] as Vec;
  const turn = () => hk.HP_Body_GetQTransform(id)[1][1] as Quat;
  const out = (p: Vec) => add(at(), turned(p, turn()));
  return {
    id,
    node,
    mass,
    centre,
    at,
    turn,
    /** A point of the body's own, in the world. */
    out,
    /** A point of the world, in the body's own. */
    into: (p: Vec) => turned(sub(p, at()), inverse(turn())),
    velocity: () => hk.HP_Body_GetLinearVelocity(id)[1] as Vec,
    spin: () => hk.HP_Body_GetAngularVelocity(id)[1] as Vec,
    setVelocity: (v: Vec) => void hk.HP_Body_SetLinearVelocity(id, v),
    setSpin: (v: Vec) => void hk.HP_Body_SetAngularVelocity(id, v),
    impulse: (impulse: Vec, where: Vec) => void hk.HP_Body_ApplyImpulse(id, where, impulse),
    twist: (impulse: Vec) => void hk.HP_Body_ApplyAngularImpulse(id, impulse),
    damping(linear: number, angular: number) {
      hk.HP_Body_SetLinearDamping(id, linear);
      hk.HP_Body_SetAngularDamping(id, angular);
    },
    /** The box round its collider, in the world. */
    bounds() {
      const min: Vec = [Infinity, Infinity, Infinity];
      const max: Vec = [-Infinity, -Infinity, -Infinity];
      // A loop, not a spread: a fine mesh has more corners than a call takes arguments.
      const take = (p: Vec, reach: number) => {
        for (let i = 0; i < 3; i++) {
          min[i] = Math.min(min[i]!, p[i]! - reach);
          max[i] = Math.max(max[i]!, p[i]! + reach);
        }
      };
      for (const c of corners) take(out(c), 0);
      // A ball reaches as far along every axis however the body is turned.
      for (const b of balls) take(out(b.centre), b.radius);
      return { min, max };
    },
  };
}

const DT = 1 / 600; // a thin wheel on a plane needs small steps
const PART = 1;
const GROUND = 2;

export function buildBodies(bytes: Uint8Array, json: GltfJson, hk: HavokPhysicsWithBindings) {
  const world = havokWorld(hk);
  try {
    return fill(world, bytes, json, hk);
  } catch (failed) {
    world.dispose();
    throw failed;
  }
}

function fill(world: ReturnType<typeof havokWorld>, bytes: Uint8Array, json: GltfJson, hk: HavokPhysicsWithBindings) {
  const nodes = json.nodes ?? [];
  const { places, corners, point } = readGlb(bytes);
  const physics = (i: number) => nodes[i]?.extensions?.KHR_physics_rigid_bodies;
  const shared = json.extensions?.KHR_physics_rigid_bodies;

  // Which body each node belongs to: the nearest node with `motion` at or above it.
  const owner = new Map<number, number>();
  const children = new Set(nodes.flatMap((n) => n.children ?? []));
  const walk = (i: number, body: number | undefined) => {
    const mine = physics(i)?.motion ? i : body;
    if (mine !== undefined) owner.set(i, mine);
    for (const c of nodes[i]?.children ?? []) walk(c, mine);
  };
  nodes.forEach((_, i) => {
    if (!children.has(i)) walk(i, undefined);
  });
  // A jointed part with no `motion` is fixed to the world.
  const parents = new Map(nodes.flatMap((n, i) => (n.children ?? []).map((c) => [c, i] as const)));
  nodes.forEach((_, i) => {
    const joint = physics(i)?.joint;
    for (const end of joint ? [i, joint.connectedNode] : []) {
      const part = parents.get(end);
      if (!owner.has(end) && part !== undefined) walk(part, part);
    }
  });
  const below = (i: number): number[] => [i, ...(nodes[i]?.children ?? []).flatMap(below)];

  const poses = new Map([...new Set(owner.values())].map((i) => [i, places[i]!]));
  const local = (body: number, p: Vec): Vec => turned(sub(p, poses.get(body)!.at), inverse(poses.get(body)!.turn));
  let floor = Infinity;
  const solids = new Map<number, HP_ShapeId[]>();
  const extents = new Map<number, Vec[]>();
  const covers = (body: number, points: readonly Vec[]) => extents.set(body, [...(extents.get(body) ?? []), ...points]);
  const balls = new Map<number, { centre: Vec; radius: number }[]>();
  nodes.forEach((_, i) => {
    const collider = physics(i)?.collider;
    const body = owner.get(i);
    if (body === undefined || !collider) return;
    const implicit = json.extensions?.KHR_implicit_shapes?.shapes?.[collider.geometry?.shape ?? -1];
    const place = places[i]!;
    let shape: HP_ShapeId | undefined;
    if (implicit?.sphere) {
      const radius = (implicit.sphere.radius ?? 0.5) * Math.abs(place.scale[0]);
      shape = world.sphere(local(body, place.at), radius);
      floor = Math.min(floor, place.at[1] - radius);
      balls.set(body, [...(balls.get(body) ?? []), { centre: local(body, place.at), radius }]);
    } else {
      let points: Vec[] = [];
      if (implicit?.box) {
        const [w, h, d] = implicit.box.size ?? [1, 1, 1];
        points = Array.from({ length: 8 }, (_, k) =>
          point(i, [(k & 1 ? w : -w) / 2, (k & 2 ? h : -h) / 2, (k & 4 ? d : -d) / 2]),
        );
      } else if (collider.geometry?.node !== undefined) points = below(collider.geometry.node).flatMap(corners);
      for (const p of points) floor = Math.min(floor, p[1]);
      if (points.length) {
        const own = points.map((p) => local(body, p));
        shape = world.hull(own);
        covers(body, own);
      }
    }
    if (shape === undefined) return;
    const material = shared?.physicsMaterials?.[collider.physicsMaterial ?? -1];
    world.surface(shape, material?.dynamicFriction ?? 0.5, material?.restitution ?? 0, PART, GROUND);
    solids.set(body, [...(solids.get(body) ?? []), shape]);
  });

  const bodies = new Map<string, Body>();
  const ids = new Map<number, { name: string; id: HP_BodyId }>();
  for (const [index, pose] of poses) {
    const name = nodes[index]?.name ?? String(index);
    const motion = physics(index)?.motion;
    const shape = world.together(solids.get(index) ?? []);
    hk.HP_Shape_SetFilterInfo(shape, [PART, GROUND]);
    const [computedCentre, computedMass, computedInertia, orientation] = hk.HP_Shape_BuildMassProperties(shape)[1];
    const mass = motion ? (motion.mass ?? computedMass) : 0;
    const id = world.body(shape, mass, pose.at, pose.turn);
    const centre = (motion?.centerOfMass ?? computedCentre) as Vec;
    if (motion) {
      // Without its own inertia a body keeps the shape's, at the shape's own density and not scaled to the file's mass:
      // the rider's gains were found riding it that way, and scaled the bicycle's light wheels tip it over.
      const inertia = motion.inertiaDiagonal ?? computedInertia;
      hk.HP_Body_SetMassProperties(id, [centre, mass, inertia as Vec, orientation]);
      hk.HP_Body_SetLinearDamping(id, 0);
      hk.HP_Body_SetAngularDamping(id, 0);
    }
    bodies.set(name, handle(hk, id, index, mass, centre, extents.get(index) ?? [], balls.get(index) ?? []));
    ids.set(index, { name, id });
  }

  const axes = hk.ConstraintAxis;
  const linear: ConstraintAxis[] = [axes.LINEAR_X, axes.LINEAR_Y, axes.LINEAR_Z];
  const angular: ConstraintAxis[] = [axes.ANGULAR_X, axes.ANGULAR_Y, axes.ANGULAR_Z];
  const joints = nodes.flatMap((_, i) => {
    const joint = physics(i)?.joint;
    const a = joint && owner.get(i);
    const b = joint && owner.get(joint.connectedNode);
    if (!joint || a === undefined || b === undefined) return [];
    const side = (node: number, body: number) => {
      const place: Place = places[node]!;
      const back: Quat = inverse(poses.get(body)!.turn);
      const axis = turned([1, 0, 0], place.turn);
      return {
        pivot: local(body, place.at),
        axis: turned(axis, back),
        perpendicular: turned(turned([0, 1, 0], place.turn), back),
        world: axis,
      };
    };
    const limits = shared?.physicsJoints?.[joint.joint]?.limits ?? [];
    const A = side(i, a);
    const B = side(joint.connectedNode, b);
    const held = world.joint(
      ids.get(a)!.id,
      ids.get(b)!.id,
      A,
      B,
      limits.flatMap((l) =>
        [...(l.linearAxes ?? []).map((n) => linear[n]!), ...(l.angularAxes ?? []).map((n) => angular[n]!)].map(
          (axis) => ({ axis, min: l.min, max: l.max }),
        ),
      ),
    );
    const child = bodies.get(ids.get(b)!.name)!;
    // How far the child's middle is from the joint's axis: what gravity pulls with.
    const arm = Math.hypot(...cross(sub(child.centre, B.pivot), B.axis));
    return [{ parent: ids.get(a)!.name, child: ids.get(b)!.name, axis: A.world, limits, arm, motor: held.motor }];
  });

  const ground = world.box([0, 0, 0], [2000, 1, 2000]);
  world.surface(ground, 0.9, 0, GROUND, PART);
  world.body(ground, 0, [0, floor - 0.5, 0]);

  return { dt: DT, step: () => world.step(DT), at: world.at, dispose: world.dispose, bodies, joints, floor };
}
