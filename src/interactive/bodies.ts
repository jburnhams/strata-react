import type { ConstraintAxis, HavokPhysicsWithBindings, HP_BodyId, HP_ShapeId } from "@babylonjs/havok";
import { cross, inverse, readGlb, scale, sub, turned, type Place, type Quat, type Vec } from "./glb";
import { havokWorld } from "./havok";
import type { GltfJson } from "./physics";

// `physics.ts`'s `buildWorld` on Havok's own API, from the file and not from a loaded scene: the bodies and joints a
// glTF file declares (KHR_physics_rigid_bodies). Bodies touch the ground and not each other: a jointed machine's parts
// overlap by design. Whoever draws the file moves its nodes to where the bodies are.

const DT = 1 / 600; // a thin wheel on a plane needs small steps
const PART = 1;
const GROUND = 2;

export function buildBodies(bytes: Uint8Array, json: GltfJson, hk: HavokPhysicsWithBindings) {
  const nodes = json.nodes ?? [];
  const { places, corners } = readGlb(bytes);
  const physics = (i: number) => nodes[i]?.extensions?.KHR_physics_rigid_bodies;
  const shared = json.extensions?.KHR_physics_rigid_bodies;
  const world = havokWorld(hk);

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
    } else {
      let points: Vec[] = [];
      if (implicit?.box) {
        const [w, h, d] = implicit.box.size ?? [1, 1, 1];
        points = Array.from({ length: 8 }, (_, k): Vec => {
          const corner: Vec = [
            ((k & 1 ? w : -w) / 2) * place.scale[0],
            ((k & 2 ? h : -h) / 2) * place.scale[1],
            ((k & 4 ? d : -d) / 2) * place.scale[2],
          ];
          const spun = turned(corner, place.turn);
          return [place.at[0] + spun[0], place.at[1] + spun[1], place.at[2] + spun[2]];
        });
      } else if (collider.geometry?.node !== undefined) points = below(collider.geometry.node).flatMap(corners);
      for (const p of points) floor = Math.min(floor, p[1]);
      if (points.length) shape = world.hull(points.map((p) => local(body, p)));
    }
    if (shape === undefined) return;
    const material = shared?.physicsMaterials?.[collider.physicsMaterial ?? -1];
    world.surface(shape, material?.dynamicFriction ?? 0.5, material?.restitution ?? 0, PART, GROUND);
    solids.set(body, [...(solids.get(body) ?? []), shape]);
  });

  const bodies = new Map<string, { node: number; id: HP_BodyId; mass: number; centre: Vec }>();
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
      // Without its own inertia a body takes the shape's, scaled to the mass the file gives it.
      const inertia = motion.inertiaDiagonal ?? scale(computedInertia as Vec, computedMass ? mass / computedMass : 1);
      hk.HP_Body_SetMassProperties(id, [centre, mass, inertia as Vec, orientation]);
      hk.HP_Body_SetLinearDamping(id, 0);
      hk.HP_Body_SetAngularDamping(id, 0);
    }
    bodies.set(name, { node: index, id, mass, centre });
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
