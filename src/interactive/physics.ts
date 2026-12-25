import type { Scene } from "@babylonjs/core/scene.js";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin.js";
import { PhysicsMotionType, PhysicsConstraintAxis } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody.js";
import {
  PhysicsShapeBox,
  PhysicsShapeContainer,
  PhysicsShapeConvexHull,
  PhysicsShapeSphere,
} from "@babylonjs/core/Physics/v2/physicsShape.js";
import { Physics6DoFConstraint } from "@babylonjs/core/Physics/v2/physicsConstraint.js";
import "@babylonjs/core/Physics/joinedPhysicsEngineComponent.js";

// The rigid bodies and joints a glTF file declares (the KHR_physics_rigid_bodies draft, glTF PR 2424), built in Havok
// over the nodes Babylon loaded. Babylon reads none of it itself. What is read: `motion` (mass, centre of mass, inertia),
// `collider` (the convex hull of a node's mesh, or a `KHR_implicit_shapes` box or sphere), physics materials, and
// joints between two bodies; a jointed part with no `motion` is fixed to the world. Nodes are matched by name. Bodies
// touch the ground and not each other: a jointed machine's parts overlap by design.

type Collider = { geometry?: { node?: number; mesh?: number; shape?: number }; physicsMaterial?: number };
type Shape = { box?: { size?: [number, number, number] }; sphere?: { radius?: number } };
type Physics = {
  motion?: { mass?: number; centerOfMass?: [number, number, number]; inertiaDiagonal?: [number, number, number] };
  collider?: Collider;
  joint?: { connectedNode: number; joint: number };
};
type Limit = { linearAxes?: number[]; angularAxes?: number[]; min?: number; max?: number };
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

/** Havok's compiled module, as `@babylonjs/havok` hands it out. */
export type Havok = unknown;

export type JointKind = "slide" | "hinge" | "spin" | "fixed";

export type Joint = {
  parent: string;
  child: string;
  axis: Vector3;
  kind: JointKind;
  /** How far it goes from rest (0): metres or radians. */
  min: number;
  max: number;
  /** How far the child's middle is from the joint's axis, in metres: what gravity pulls with. */
  arm: number;
  constraint: Physics6DoFConstraint;
};

export type World = {
  /** Seconds one step advances. */
  dt: number;
  step: () => void;
  /** `mass` is 0 for a part fixed to the world. */
  bodies: Map<string, { node: TransformNode; body: PhysicsBody; mass: number }>;
  /** Each joint's two bodies and its axis in the world as the file stands. */
  joints: Joint[];
  /** The height the lowest collider rests on. */
  floor: number;
};

const DT = 1 / 600; // a thin wheel on a plane needs small steps
const AXES = [
  [PhysicsConstraintAxis.LINEAR_X, PhysicsConstraintAxis.LINEAR_Y, PhysicsConstraintAxis.LINEAR_Z],
  [PhysicsConstraintAxis.ANGULAR_X, PhysicsConstraintAxis.ANGULAR_Y, PhysicsConstraintAxis.ANGULAR_Z],
];
const GROUND = 2;
const PART = 1;

/** What a joint lets move, read from its limits: about or along its own first axis. */
function kindOf(limits: Limit[]): { kind: JointKind; min: number; max: number } {
  const slide = limits.find((l) => l.linearAxes?.includes(0));
  const turn = limits.find((l) => l.angularAxes?.includes(0));
  const free = (l: Limit) => l.min === undefined || l.max === undefined || l.max > l.min;
  if (slide && free(slide)) return { kind: "slide", min: slide.min ?? -1, max: slide.max ?? 1 };
  if (!turn) return { kind: "spin", min: -Infinity, max: Infinity };
  if (free(turn)) return { kind: "hinge", min: turn.min ?? -Math.PI, max: turn.max ?? Math.PI };
  return { kind: "fixed", min: 0, max: 0 };
}

export function hasBodies(json: GltfJson): boolean {
  return !!json.nodes?.some((n) => n.extensions?.KHR_physics_rigid_bodies?.motion);
}

/** Builds the file's bodies. The scene must hold the loaded file, untouched. */
export function buildWorld(scene: Scene, json: GltfJson, havok: Havok): World {
  const nodes = json.nodes ?? [];
  const physics = (i: number) => nodes[i]?.extensions?.KHR_physics_rigid_bodies;
  const shared = json.extensions?.KHR_physics_rigid_bodies;
  const plugin = new HavokPlugin(false, havok);
  scene.enablePhysics(new Vector3(0, -9.81, 0), plugin);
  scene.physicsEnabled = false; // stepped here, by the clock, never once per drawn frame
  plugin.setTimeStep(DT);
  const engine = scene.getPhysicsEngine() as unknown as { _step: (dt: number) => void };

  const loaded = (i: number): TransformNode => {
    const name = nodes[i]?.name;
    const found = scene.transformNodes.find((n) => n.name === name) ?? scene.meshes.find((m) => m.name === name);
    if (!found) throw new Error(`The scene's physics names a node it does not hold (${name ?? i}).`);
    return found;
  };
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
  // A jointed part with no `motion` is fixed to the world. It is named by the node its joint hangs on: the part itself,
  // one below the joint node or the node joined to.
  const parents = new Map(nodes.flatMap((n, i) => (n.children ?? []).map((c) => [c, i] as const)));
  nodes.forEach((_, i) => {
    const joint = physics(i)?.joint;
    for (const end of joint ? [i, joint.connectedNode] : []) {
      const part = parents.get(end);
      if (!owner.has(end) && part !== undefined) walk(part, part);
    }
  });

  // Everything is measured before anything moves: a body's pose, its hulls' points and each joint's frames.
  const poses = new Map<number, { node: TransformNode; inverse: Matrix }>();
  for (const body of new Set(owner.values())) {
    const node = loaded(body);
    const world = node.computeWorldMatrix(true);
    const at = new Vector3();
    const turn = new Quaternion();
    world.decompose(undefined, turn, at);
    poses.set(body, { node, inverse: Matrix.Compose(Vector3.One(), turn, at).invert() });
  }
  let floor = Infinity;
  type Solid = { points?: number[]; ball?: { at: Vector3; radius: number }; material: number | undefined };
  const hulls = new Map<number, Solid[]>();
  const add = (body: number, solid: Solid) => hulls.set(body, [...(hulls.get(body) ?? []), solid]);
  nodes.forEach((_, i) => {
    const collider = physics(i)?.collider;
    const body = owner.get(i);
    const source = collider?.geometry?.node;
    const material = collider?.physicsMaterial;
    const implicit = json.extensions?.KHR_implicit_shapes?.shapes?.[collider?.geometry?.shape ?? -1];
    if (body === undefined) return;
    if (implicit) {
      const world = loaded(i).computeWorldMatrix(true);
      const scale = new Vector3();
      world.decompose(scale);
      const into = world.multiply(poses.get(body)!.inverse);
      if (implicit.sphere) {
        const radius = (implicit.sphere.radius ?? 0.5) * Math.abs(scale.x);
        add(body, { ball: { at: into.getTranslation(), radius }, material });
        floor = Math.min(floor, world.getTranslation().y - radius);
      } else if (implicit.box) {
        const [w, h, d] = implicit.box.size ?? [1, 1, 1];
        const points: number[] = [];
        for (let k = 0; k < 8; k++) {
          const corner = new Vector3((k & 1 ? w : -w) / 2, (k & 2 ? h : -h) / 2, (k & 4 ? d : -d) / 2);
          floor = Math.min(floor, Vector3.TransformCoordinates(corner, world).y);
          const at = Vector3.TransformCoordinates(corner, into);
          points.push(at.x, at.y, at.z);
        }
        add(body, { points, material });
      }
      return;
    }
    if (source === undefined) return;
    const from = loaded(source);
    const meshes = [from, ...from.getChildMeshes()].filter(
      (m): m is Mesh => "getTotalVertices" in m && (m as Mesh).getTotalVertices() > 0,
    );
    const points: number[] = [];
    for (const m of meshes) {
      const world = m.computeWorldMatrix(true);
      const data = m.getVerticesData("position")!;
      for (let k = 0; k < data.length; k += 3) {
        const p = Vector3.TransformCoordinates(Vector3.FromArray(data, k), world);
        floor = Math.min(floor, p.y);
        const local = Vector3.TransformCoordinates(p, poses.get(body)!.inverse);
        points.push(local.x, local.y, local.z);
      }
    }
    if (points.length) add(body, { points, material });
  });
  const frames = nodes.flatMap((_, i) => {
    const joint = physics(i)?.joint;
    if (!joint) return [];
    const a = owner.get(i);
    const b = owner.get(joint.connectedNode);
    if (a === undefined || b === undefined) return [];
    const side = (n: number, body: number) => {
      const world = loaded(n).computeWorldMatrix(true);
      const { inverse } = poses.get(body)!;
      const at = world.getTranslation();
      const x = Vector3.TransformNormal(Vector3.Right(), world).normalize();
      const y = Vector3.TransformNormal(Vector3.Up(), world).normalize();
      return {
        pivot: Vector3.TransformCoordinates(at, inverse),
        x: Vector3.TransformNormal(x, inverse),
        y: Vector3.TransformNormal(y, inverse),
        axis: x,
      };
    };
    return [
      {
        a,
        b,
        limits: shared?.physicsJoints?.[joint.joint]?.limits ?? [],
        A: side(i, a),
        B: side(joint.connectedNode, b),
      },
    ];
  });

  const bodies: World["bodies"] = new Map();
  for (const [index, { node }] of poses) {
    node.setParent(null);
    const shape = new PhysicsShapeContainer(scene);
    for (const [k, hull] of (hulls.get(index) ?? []).entries()) {
      let part;
      if (hull.ball) part = new PhysicsShapeSphere(hull.ball.at, hull.ball.radius, scene);
      else {
        const mesh = new Mesh(`hull ${index} ${k}`, scene);
        const data = new VertexData();
        data.positions = hull.points!;
        data.indices = Array.from({ length: hull.points!.length / 3 }, (_, i) => i);
        data.applyToMesh(mesh);
        part = new PhysicsShapeConvexHull(mesh, scene);
        mesh.dispose();
      }
      const material = shared?.physicsMaterials?.[hull.material ?? -1];
      part.material = { friction: material?.dynamicFriction ?? 0.5, restitution: material?.restitution ?? 0 };
      part.filterMembershipMask = PART;
      part.filterCollideMask = GROUND;
      shape.addChild(part);
    }
    shape.filterMembershipMask = PART;
    shape.filterCollideMask = GROUND;
    const motion = physics(index)?.motion;
    const body = new PhysicsBody(node, motion ? PhysicsMotionType.DYNAMIC : PhysicsMotionType.STATIC, false, scene);
    body.shape = shape;
    if (!motion) {
      bodies.set(node.name, { node, body, mass: 0 });
      continue;
    }
    const computed = body.computeMassProperties();
    body.setMassProperties({
      ...computed,
      mass: motion.mass ?? computed.mass,
      ...(motion.centerOfMass ? { centerOfMass: Vector3.FromArray(motion.centerOfMass) } : {}),
      ...(motion.inertiaDiagonal ? { inertia: Vector3.FromArray(motion.inertiaDiagonal) } : {}),
    });
    body.setLinearDamping(0);
    body.setAngularDamping(0);
    bodies.set(node.name, { node, body, mass: motion.mass ?? computed.mass ?? 1 });
  }

  const joints: Joint[] = frames.map((f) => {
    const parent = bodies.get(poses.get(f.a)!.node.name)!;
    const child = bodies.get(poses.get(f.b)!.node.name)!;
    const limits = f.limits.flatMap((l) =>
      [l.linearAxes, l.angularAxes].flatMap((axes, kind) =>
        (axes ?? []).map((n) => ({ axis: AXES[kind]![n]!, minLimit: l.min, maxLimit: l.max })),
      ),
    );
    const constraint = new Physics6DoFConstraint(
      {
        pivotA: f.A.pivot,
        pivotB: f.B.pivot,
        axisA: f.A.x,
        axisB: f.B.x,
        perpAxisA: f.A.y,
        perpAxisB: f.B.y,
        collision: false,
      },
      limits,
      scene,
    );
    parent.body.addConstraint(child.body, constraint);
    const centre = child.body.getMassProperties().centerOfMass ?? Vector3.Zero();
    const out = centre.subtract(f.B.pivot);
    const arm = out.subtract(f.B.x.scale(Vector3.Dot(out, f.B.x))).length();
    return {
      parent: parent.node.name,
      child: child.node.name,
      axis: f.A.axis,
      ...kindOf(f.limits),
      arm,
      constraint,
    };
  });

  const ground = new TransformNode("ground", scene);
  ground.position.y = floor - 0.5;
  const slab = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(2000, 1, 2000), scene);
  slab.material = { friction: 0.9, restitution: 0 };
  slab.filterMembershipMask = GROUND;
  slab.filterCollideMask = PART;
  new PhysicsBody(ground, PhysicsMotionType.STATIC, false, scene).shape = slab;

  return { dt: DT, step: () => engine._step(DT), bodies, joints, floor };
}
