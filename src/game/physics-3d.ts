import { type App, type Entity, type QuatLike, type Vec3Like } from "@ignifx/core";
import { BoxCollider, Rigidbody, SphereCollider } from "@ignifx/physics";
import { classifyKhrJoint, type KhrJointKind, type KhrJointLimit } from "../interactive/khr-physics.js";

// Bridges glTF `KHR_physics_rigid_bodies` + `KHR_implicit_shapes` metadata onto `@ignifx/physics`
// (Havok through Babylon Lite). Every rigidbody entity is created at the world root so it satisfies
// ignifx's `IGX-0907` rule (backend pose writes are local). Sliding/articulated props that do not
// yet have a wrapped Havok joint in `@ignifx/physics` use `createKinematicSlideDriver` with
// `kinematicSync: "velocity"` (`PrestepMode.velocity`) and `interpolation: "none"`, which drags
// resting dynamic bodies along with the mover (for example, a pencil resting inside a sliding drawer).

const GLB_MAGIC = 0x46546c67; // "glTF"
const GLB_CHUNK_JSON = 0x4e4f534a; // "JSON"

/** Minimal glTF JSON subset covering `KHR_physics_rigid_bodies` and `KHR_implicit_shapes`. */
export type GltfPhysicsJson = {
  readonly nodes?: readonly {
    readonly name?: string;
    readonly translation?: readonly [number, number, number];
    readonly rotation?: readonly [number, number, number, number];
    readonly scale?: readonly [number, number, number];
    readonly matrix?: readonly number[];
    readonly children?: readonly number[];
    readonly extensions?: {
      readonly KHR_physics_rigid_bodies?: {
        readonly motion?: {
          readonly isKinematic?: boolean;
          readonly mass?: number;
          readonly centerOfMass?: readonly [number, number, number];
          readonly inertiaDiagonal?: readonly [number, number, number];
        };
        readonly collider?: {
          readonly geometry?: { readonly node?: number; readonly mesh?: number; readonly shape?: number };
          readonly physicsMaterial?: number;
        };
        readonly joint?: { readonly connectedNode: number; readonly joint: number };
      };
    };
  }[];
  readonly extensions?: {
    readonly KHR_implicit_shapes?: {
      readonly shapes?: readonly {
        readonly type?: string;
        readonly box?: { readonly size?: readonly [number, number, number] };
        readonly sphere?: { readonly radius?: number };
      }[];
    };
    readonly KHR_physics_rigid_bodies?: {
      readonly physicsMaterials?: readonly {
        readonly staticFriction?: number;
        readonly dynamicFriction?: number;
        readonly restitution?: number;
      }[];
      readonly physicsJoints?: readonly {
        readonly limits?: readonly KhrJointLimit[];
      }[];
    };
  };
};

/** Parsed `KHR_implicit_shapes` box or sphere collider descriptor. */
export type ParsedCollider3D =
  | {
      readonly kind: "box";
      readonly size: Vec3Like;
      readonly center: Vec3Like;
      readonly friction: number;
      readonly staticFriction: number;
      readonly restitution: number;
    }
  | {
      readonly kind: "sphere";
      readonly radius: number;
      readonly center: Vec3Like;
      readonly friction: number;
      readonly staticFriction: number;
      readonly restitution: number;
    };

/** Parsed rigid body ready to attach as a root entity in `@ignifx/physics`. */
export type ParsedRigidBody3D = {
  readonly name: string;
  readonly nodeIndex: number;
  readonly translation: Vec3Like;
  readonly rotation: QuatLike;
  readonly bodyType: "dynamic" | "kinematic" | "static";
  readonly mass: number;
  readonly colliders: readonly ParsedCollider3D[];
};

/** Parsed joint classification matching `src/interactive/khr-physics.ts`. */
export type JointKind3D = KhrJointKind;

/** Parsed joint descriptor between two glTF nodes. */
export type ParsedJoint3D = {
  readonly nodeIndex: number;
  readonly connectedNodeIndex: number;
  readonly name: string;
  readonly connectedName: string;
  readonly kind: JointKind3D;
  readonly axis: 0 | 1 | 2;
  readonly min: number;
  readonly max: number;
  readonly pivot: Vec3Like;
};

/** Diagnostic recorded when a collider, transform, or body cannot be imported verbatim. */
export type SkippedPhysicsItem = {
  readonly name: string;
  readonly reason: string;
};

/** Full parsed physics metadata extracted from a glTF/GLB document. */
export type ParsedGltfPhysics = {
  readonly bodies: readonly ParsedRigidBody3D[];
  readonly joints: readonly ParsedJoint3D[];
  readonly skipped: readonly SkippedPhysicsItem[];
};

/** Options for {@link attachGltfPhysics}. */
export type AttachGltfPhysicsOptions = {
  /** World-space origin offset added to every created root entity. */
  readonly position?: Vec3Like;
  /** Optional prefix prepended to created entity names. */
  readonly namePrefix?: string;
};

/** Options for {@link createKinematicSlideDriver}. */
export type KinematicSlideOptions = {
  /** World-space reference origin; progress `0` sits at `origin + normalize(axis) * min` and progress `1` at `origin + normalize(axis) * max`. */
  readonly origin: Vec3Like;
  /** Slide axis vector (normalised internally). */
  readonly axis: Vec3Like;
  /** Minimum offset in metres along `axis`. */
  readonly min: number;
  /** Maximum offset in metres along `axis`. */
  readonly max: number;
  /** Maximum linear travel speed in metres per second. Defaults to `0.6`. */
  readonly speed?: number;
  /** Initial progress in `[0, 1]`. Defaults to `0`. */
  readonly initialProgress?: number;
};

/** Controller driving a root entity along a bounded slide axis via Havok `PrestepMode.velocity`. */
export type KinematicSlideHandle = {
  readonly entity: Entity;
  /** Sets the target slide progress clamped to `[0, 1]`. */
  setTarget(progress01: number): void;
  /** Immediately snaps progress and entity position to `progress01` (clamped to `[0, 1]`). */
  snapTo(progress01: number): void;
  /** Current normalized progress in `[0, 1]`. */
  getProgress(): number;
  /** Current offset in metres along the normalised slide axis. */
  getOffset(): number;
  /** Advances the kinematic entity towards its target; call once per fixed/update tick. */
  step(dt: number): void;
};

/**
 * Extracts and parses the JSON chunk from a binary GLB buffer. Returns `null` when the buffer is
 * truncated, not a GLB file, or contains invalid JSON.
 */
export function parseGlbJson(bytes: ArrayBuffer): GltfPhysicsJson | null {
  if (bytes.byteLength < 20) return null;
  const view = new DataView(bytes);
  if (view.getUint32(0, true) !== GLB_MAGIC) return null;
  if (view.getUint32(4, true) !== 2) return null;
  const totalLength = view.getUint32(8, true);
  const chunkLength = view.getUint32(12, true);
  const chunkType = view.getUint32(16, true);
  if (totalLength > bytes.byteLength || totalLength < 20 + chunkLength) return null;
  if (chunkType !== GLB_CHUNK_JSON || 20 + chunkLength > bytes.byteLength) return null;
  try {
    const text = new TextDecoder().decode(new Uint8Array(bytes, 20, chunkLength));
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object" ? (parsed as GltfPhysicsJson) : null;
  } catch {
    return null;
  }
}

type Trs = {
  readonly t: Vec3Like;
  readonly r: QuatLike;
  readonly s: Vec3Like;
};

const IDENTITY_TRS: Trs = {
  t: { x: 0, y: 0, z: 0 },
  r: { x: 0, y: 0, z: 0, w: 1 },
  s: { x: 1, y: 1, z: 1 },
};

function toVec3(tuple?: readonly [number, number, number], fallback: Vec3Like = { x: 0, y: 0, z: 0 }): Vec3Like {
  if (!tuple) return fallback;
  return { x: tuple[0], y: tuple[1], z: tuple[2] };
}

function toQuat(tuple?: readonly [number, number, number, number]): QuatLike {
  if (!tuple) return { x: 0, y: 0, z: 0, w: 1 };
  return { x: tuple[0], y: tuple[1], z: tuple[2], w: tuple[3] };
}

function quatMul(a: QuatLike, b: QuatLike): QuatLike {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

function quatConj(q: QuatLike): QuatLike {
  return { x: -q.x, y: -q.y, z: -q.z, w: q.w };
}

function rotateVec(q: QuatLike, v: Vec3Like): Vec3Like {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

function composeTrs(parent: Trs, local: Trs): Trs {
  const scaled: Vec3Like = { x: local.t.x * parent.s.x, y: local.t.y * parent.s.y, z: local.t.z * parent.s.z };
  const rotated = rotateVec(parent.r, scaled);
  return {
    t: { x: parent.t.x + rotated.x, y: parent.t.y + rotated.y, z: parent.t.z + rotated.z },
    r: quatMul(parent.r, local.r),
    s: { x: parent.s.x * local.s.x, y: parent.s.y * local.s.y, z: parent.s.z * local.s.z },
  };
}

function worldToOwnerLocal(owner: Trs, child: Trs): Vec3Like {
  const diff: Vec3Like = { x: child.t.x - owner.t.x, y: child.t.y - owner.t.y, z: child.t.z - owner.t.z };
  const unrotated = rotateVec(quatConj(owner.r), diff);
  return {
    x: Math.abs(owner.s.x) > 1e-9 ? unrotated.x / owner.s.x : unrotated.x,
    y: Math.abs(owner.s.y) > 1e-9 ? unrotated.y / owner.s.y : unrotated.y,
    z: Math.abs(owner.s.z) > 1e-9 ? unrotated.z / owner.s.z : unrotated.z,
  };
}

/**
 * Parses `KHR_physics_rigid_bodies` and `KHR_implicit_shapes` from a glTF JSON document into
 * backend-independent body, collider, material, and joint descriptors, composing ancestor node
 * TRS transforms and recording any unsupported colliders or matrix transforms in `skipped`.
 */
export function parseGltfPhysics(json: GltfPhysicsJson): ParsedGltfPhysics {
  const nodes = json.nodes ?? [];
  const shapes = json.extensions?.KHR_implicit_shapes?.shapes ?? [];
  const materials = json.extensions?.KHR_physics_rigid_bodies?.physicsMaterials ?? [];
  const jointDefs = json.extensions?.KHR_physics_rigid_bodies?.physicsJoints ?? [];

  const ownerOf = new Map<number, number>();
  const worldOf = new Map<number, Trs>();
  const skipped: SkippedPhysicsItem[] = [];
  const childSet = new Set(nodes.flatMap((n) => n.children ?? []));
  const walk = (idx: number, currentOwner: number | undefined, parentTrs: Trs) => {
    const node = nodes[idx];
    if (!node) return;
    if (node.matrix) {
      skipped.push({ name: node.name || `node-${idx}`, reason: "node matrix transforms are not supported" });
    }
    const localTrs: Trs = {
      t: toVec3(node.translation),
      r: toQuat(node.rotation),
      s: toVec3(node.scale, { x: 1, y: 1, z: 1 }),
    };
    const world = composeTrs(parentTrs, localTrs);
    worldOf.set(idx, world);
    const ext = node.extensions?.KHR_physics_rigid_bodies;
    const mine = ext?.motion || (ext?.collider && currentOwner === undefined) ? idx : currentOwner;
    if (mine !== undefined) ownerOf.set(idx, mine);
    for (const child of node.children ?? []) walk(child, mine, world);
  };
  nodes.forEach((_, idx) => {
    if (!childSet.has(idx)) walk(idx, undefined, IDENTITY_TRS);
  });

  const collidersByOwner = new Map<number, ParsedCollider3D[]>();
  nodes.forEach((node, idx) => {
    const collider = node.extensions?.KHR_physics_rigid_bodies?.collider;
    const owner = ownerOf.get(idx);
    if (!collider || owner === undefined) return;
    const label = node.name || `node-${idx}`;
    const shapeIdx = collider.geometry?.shape;
    if (shapeIdx === undefined) {
      skipped.push({ name: label, reason: "only KHR_implicit_shapes colliders are supported" });
      return;
    }
    const shape = shapes[shapeIdx];
    if (!shape) {
      skipped.push({ name: label, reason: `missing implicit shape index ${shapeIdx}` });
      return;
    }
    const mat = materials[collider.physicsMaterial ?? -1];
    const friction = mat?.dynamicFriction ?? 0.5;
    const staticFriction = mat?.staticFriction ?? friction;
    const restitution = mat?.restitution ?? 0.0;
    const world = worldOf.get(idx) ?? IDENTITY_TRS;
    const ownerWorld = worldOf.get(owner) ?? IDENTITY_TRS;
    const center = owner === idx ? { x: 0, y: 0, z: 0 } : worldToOwnerLocal(ownerWorld, world);
    const list = collidersByOwner.get(owner) ?? [];
    if (shape.sphere) {
      const maxScale = Math.max(Math.abs(world.s.x), Math.abs(world.s.y), Math.abs(world.s.z));
      list.push({
        kind: "sphere",
        radius: (shape.sphere.radius ?? 0.5) * maxScale,
        center,
        friction,
        staticFriction,
        restitution,
      });
    } else if (shape.box) {
      if (owner !== idx) {
        const rel = quatMul(quatConj(ownerWorld.r), world.r);
        const qLen = Math.hypot(rel.x, rel.y, rel.z, rel.w);
        if (qLen > 1e-9 && Math.hypot(rel.x, rel.y, rel.z) / qLen > 1e-4) {
          skipped.push({ name: label, reason: "rotated box colliders are not supported" });
          return;
        }
      }
      const [x, y, z] = shape.box.size ?? [1, 1, 1];
      list.push({
        kind: "box",
        size: { x: x * Math.abs(world.s.x), y: y * Math.abs(world.s.y), z: z * Math.abs(world.s.z) },
        center,
        friction,
        staticFriction,
        restitution,
      });
    } else {
      skipped.push({ name: label, reason: `unsupported implicit shape type ${shape.type ?? "unknown"}` });
      return;
    }
    collidersByOwner.set(owner, list);
  });

  const bodyIndices = [...new Set(ownerOf.values())];
  const bodies: ParsedRigidBody3D[] = [];
  for (const idx of bodyIndices) {
    const node = nodes[idx];
    if (!node) continue;
    const colliders = collidersByOwner.get(idx) ?? [];
    if (colliders.length === 0) {
      skipped.push({ name: node.name || `body-${idx}`, reason: "body has no supported colliders" });
      continue;
    }
    const world = worldOf.get(idx) ?? IDENTITY_TRS;
    const motion = node.extensions?.KHR_physics_rigid_bodies?.motion;
    const isKinematic = Boolean(motion?.isKinematic);
    const isDynamic = !isKinematic && Boolean(motion && (motion.mass === undefined || motion.mass > 0));
    const bodyType = isKinematic ? "kinematic" : isDynamic ? "dynamic" : "static";
    bodies.push({
      name: node.name || `body-${idx}`,
      nodeIndex: idx,
      translation: world.t,
      rotation: world.r,
      bodyType,
      mass: bodyType === "dynamic" ? (motion?.mass ?? 1) : 0,
      colliders,
    });
  }

  const joints: ParsedJoint3D[] = [];
  nodes.forEach((node, idx) => {
    const joint = node.extensions?.KHR_physics_rigid_bodies?.joint;
    if (!joint) return;
    const def = jointDefs[joint.joint];
    const target = nodes[joint.connectedNode];
    const classified = classifyKhrJoint(def?.limits ?? []);
    const world = worldOf.get(idx) ?? IDENTITY_TRS;
    joints.push({
      nodeIndex: idx,
      connectedNodeIndex: joint.connectedNode,
      name: node.name || `node-${idx}`,
      connectedName: target?.name || `node-${joint.connectedNode}`,
      kind: classified.kind,
      axis: classified.axis,
      min: classified.min,
      max: classified.max,
      pivot: world.t,
    });
  });

  return { bodies, joints, skipped };
}

/**
 * Spawns root `@ignifx/physics` entities for every parsed rigid body (`IGX-0907` requires rigid
 * bodies to live at the world root so backend pose writes are world-space).
 *
 * `@ignifx/physics` does not yet wrap Havok 6-DoF joint constraints, so this function attaches
 * bodies only and leaves `parsed.joints` for callers (for example, {@link createKinematicSlideDriver}).
 */
export function attachGltfPhysics(app: App, parsed: ParsedGltfPhysics, options?: AttachGltfPhysicsOptions): Entity[] {
  const origin = options?.position ?? { x: 0, y: 0, z: 0 };
  const prefix = options?.namePrefix ? `${options.namePrefix}-` : "";
  const created: Entity[] = [];
  for (const body of parsed.bodies) {
    const entity = app.world.createEntity(`${prefix}${body.name}`);
    entity.transform.position = {
      x: origin.x + body.translation.x,
      y: origin.y + body.translation.y,
      z: origin.z + body.translation.z,
    };
    entity.transform.rotation = { ...body.rotation };
    for (const col of body.colliders) {
      const inlineMaterial = {
        friction: col.friction,
        staticFriction: col.staticFriction,
        restitution: col.restitution,
      };
      if (col.kind === "sphere") {
        entity.addComponent(SphereCollider, {
          radius: col.radius,
          center: col.center,
          inlineMaterial,
        });
      } else {
        entity.addComponent(BoxCollider, {
          size: col.size,
          center: col.center,
          inlineMaterial,
        });
      }
    }
    if (body.bodyType === "kinematic") {
      entity.addComponent(Rigidbody, {
        bodyType: "kinematic",
        kinematicSync: "velocity",
        interpolation: "none",
        mass: 0,
      });
    } else {
      entity.addComponent(Rigidbody, {
        bodyType: body.bodyType,
        mass: body.mass,
      });
    }
    created.push(entity);
  }
  return created;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normaliseAxis(axis: Vec3Like): Vec3Like {
  const len = Math.hypot(axis.x, axis.y, axis.z);
  if (len <= 1e-9) return { x: 0, y: 0, z: 1 };
  return { x: axis.x / len, y: axis.y / len, z: axis.z / len };
}

/**
 * Configures a root entity as a velocity-synced kinematic body (`kinematicSync: "velocity"`,
 * `interpolation: "none"`, Havok `PrestepMode.velocity`) and slides it smoothly between `min` and
 * `max` along `axis` so resting dynamic objects inside a drawer or on a moving platform travel
 * along with it.
 */
export function createKinematicSlideDriver(entity: Entity, options: KinematicSlideOptions): KinematicSlideHandle {
  const dir = normaliseAxis(options.axis);
  const span = Math.max(0, options.max - options.min);
  const speed = options.speed ?? 0.6;
  if (!Number.isFinite(speed) || speed < 0) {
    throw new RangeError(`speed must be a finite non-negative number, got ${speed}`);
  }
  let progress = clamp(options.initialProgress ?? 0, 0, 1);
  let target = progress;

  const existingRb = entity.getComponent(Rigidbody);
  if (existingRb) {
    existingRb.bodyType = "kinematic";
    existingRb.kinematicSync = "velocity";
    existingRb.interpolation = "none";
    existingRb.mass = 0;
    existingRb.rebuild();
  } else {
    entity.addComponent(Rigidbody, {
      bodyType: "kinematic",
      kinematicSync: "velocity",
      interpolation: "none",
      mass: 0,
    });
  }

  const positionFor = (p: number): Vec3Like => {
    const offset = options.min + span * p;
    return {
      x: options.origin.x + dir.x * offset,
      y: options.origin.y + dir.y * offset,
      z: options.origin.z + dir.z * offset,
    };
  };
  const applyPose = () => {
    entity.transform.position = positionFor(progress);
  };
  applyPose();

  return {
    entity,
    setTarget(progress01: number): void {
      target = clamp(progress01, 0, 1);
    },
    snapTo(progress01: number): void {
      progress = clamp(progress01, 0, 1);
      target = progress;
      const pos = positionFor(progress);
      entity.transform.position = pos;
      entity.getComponent(Rigidbody)?.teleport(pos);
    },
    getProgress(): number {
      return progress;
    },
    getOffset(): number {
      return options.min + span * progress;
    },
    step(dt: number): void {
      if (span <= 1e-9 || dt <= 0) return;
      const diff = target - progress;
      if (Math.abs(diff) <= 1e-6) return;
      const maxDelta = (speed * dt) / span;
      progress = Math.abs(diff) <= maxDelta ? target : progress + Math.sign(diff) * maxDelta;
      applyPose();
    },
  };
}
