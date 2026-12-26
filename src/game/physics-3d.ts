import { type App, type Entity, type Vec3Like } from "@ignifx/core";
import { BoxCollider, Rigidbody, SphereCollider } from "@ignifx/physics";

// Bridges glTF `KHR_physics_rigid_bodies` + `KHR_implicit_shapes` metadata onto `@ignifx/physics`
// (Havok through Babylon Lite). Every rigidbody entity is created at the world root so it satisfies
// ignifx's `IGX-0907` rule (backend pose writes are local). Sliding/articulated props that do not
// yet have a wrapped Havok joint in `@ignifx/physics` use `createKinematicSlideDriver` with
// `kinematicSync: "velocity"` (`PrestepMode.velocity`), which drags resting dynamic bodies along
// with the mover (for example, a pencil resting inside a sliding drawer).

const GLB_MAGIC = 0x46546c67; // "glTF"
const GLB_CHUNK_JSON = 0x4e4f534a; // "JSON"

/** Minimal glTF JSON subset covering `KHR_physics_rigid_bodies` and `KHR_implicit_shapes`. */
export type GltfPhysicsJson = {
  readonly nodes?: readonly {
    readonly name?: string;
    readonly translation?: readonly [number, number, number];
    readonly children?: readonly number[];
    readonly extensions?: {
      readonly KHR_physics_rigid_bodies?: {
        readonly motion?: {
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
        readonly limits?: readonly {
          readonly linearAxes?: readonly number[];
          readonly angularAxes?: readonly number[];
          readonly min?: number;
          readonly max?: number;
        }[];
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
  readonly bodyType: "dynamic" | "static";
  readonly mass: number;
  readonly colliders: readonly ParsedCollider3D[];
};

/** Parsed joint classification matching `src/interactive/physics.ts`. */
export type JointKind3D = "slide" | "hinge" | "spin" | "fixed";

/** Parsed joint descriptor between two glTF nodes. */
export type ParsedJoint3D = {
  readonly nodeIndex: number;
  readonly connectedNodeIndex: number;
  readonly name: string;
  readonly connectedName: string;
  readonly kind: JointKind3D;
  readonly min: number;
  readonly max: number;
  readonly pivot: Vec3Like;
};

/** Full parsed physics metadata extracted from a glTF/GLB document. */
export type ParsedGltfPhysics = {
  readonly bodies: readonly ParsedRigidBody3D[];
  readonly joints: readonly ParsedJoint3D[];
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
  /** Rest world-space position (offset `0`). */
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
  const chunkLength = view.getUint32(12, true);
  const chunkType = view.getUint32(16, true);
  if (chunkType !== GLB_CHUNK_JSON || 20 + chunkLength > bytes.byteLength) return null;
  try {
    const text = new TextDecoder().decode(new Uint8Array(bytes, 20, chunkLength));
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object" ? (parsed as GltfPhysicsJson) : null;
  } catch {
    return null;
  }
}

function classifyJoint(
  limits: readonly {
    readonly linearAxes?: readonly number[];
    readonly angularAxes?: readonly number[];
    readonly min?: number;
    readonly max?: number;
  }[],
): { kind: JointKind3D; min: number; max: number } {
  const slide = limits.find((l) => l.linearAxes?.includes(0));
  const turn = limits.find((l) => l.angularAxes?.includes(0));
  const isFree = (l: { readonly min?: number; readonly max?: number }) =>
    l.min === undefined || l.max === undefined || l.max > l.min;
  if (slide && isFree(slide)) return { kind: "slide", min: slide.min ?? -1, max: slide.max ?? 1 };
  if (!turn) return { kind: "spin", min: -Infinity, max: Infinity };
  if (isFree(turn)) return { kind: "hinge", min: turn.min ?? -Math.PI, max: turn.max ?? Math.PI };
  return { kind: "fixed", min: 0, max: 0 };
}

function toVec3(tuple?: readonly [number, number, number]): Vec3Like {
  if (!tuple) return { x: 0, y: 0, z: 0 };
  return { x: tuple[0], y: tuple[1], z: tuple[2] };
}

/**
 * Parses `KHR_physics_rigid_bodies` and `KHR_implicit_shapes` from a glTF JSON document into
 * backend-independent body, collider, material, and joint descriptors.
 */
export function parseGltfPhysics(json: GltfPhysicsJson): ParsedGltfPhysics {
  const nodes = json.nodes ?? [];
  const shapes = json.extensions?.KHR_implicit_shapes?.shapes ?? [];
  const materials = json.extensions?.KHR_physics_rigid_bodies?.physicsMaterials ?? [];
  const jointDefs = json.extensions?.KHR_physics_rigid_bodies?.physicsJoints ?? [];

  const ownerOf = new Map<number, number>();
  const childSet = new Set(nodes.flatMap((n) => n.children ?? []));
  const walk = (idx: number, currentOwner: number | undefined) => {
    const node = nodes[idx];
    if (!node) return;
    const ext = node.extensions?.KHR_physics_rigid_bodies;
    const mine = ext?.motion || (ext?.collider && currentOwner === undefined) ? idx : currentOwner;
    if (mine !== undefined) ownerOf.set(idx, mine);
    for (const child of node.children ?? []) walk(child, mine);
  };
  nodes.forEach((_, idx) => {
    if (!childSet.has(idx)) walk(idx, undefined);
  });

  const collidersByOwner = new Map<number, ParsedCollider3D[]>();
  nodes.forEach((node, idx) => {
    const collider = node.extensions?.KHR_physics_rigid_bodies?.collider;
    const owner = ownerOf.get(idx);
    if (!collider || owner === undefined) return;
    const shapeIdx = collider.geometry?.shape;
    if (shapeIdx === undefined) return;
    const shape = shapes[shapeIdx];
    if (!shape) return;
    const mat = materials[collider.physicsMaterial ?? -1];
    const friction = mat?.dynamicFriction ?? 0.5;
    const staticFriction = mat?.staticFriction ?? friction;
    const restitution = mat?.restitution ?? 0.0;
    const center = owner === idx ? { x: 0, y: 0, z: 0 } : toVec3(node.translation);
    const list = collidersByOwner.get(owner) ?? [];
    if (shape.sphere) {
      list.push({
        kind: "sphere",
        radius: shape.sphere.radius ?? 0.5,
        center,
        friction,
        staticFriction,
        restitution,
      });
    } else if (shape.box) {
      const [x, y, z] = shape.box.size ?? [1, 1, 1];
      list.push({
        kind: "box",
        size: { x, y, z },
        center,
        friction,
        staticFriction,
        restitution,
      });
    }
    collidersByOwner.set(owner, list);
  });

  const bodyIndices = [...new Set(ownerOf.values())];
  const bodies: ParsedRigidBody3D[] = [];
  for (const idx of bodyIndices) {
    const node = nodes[idx];
    const colliders = collidersByOwner.get(idx) ?? [];
    if (!node || colliders.length === 0) continue;
    const motion = node.extensions?.KHR_physics_rigid_bodies?.motion;
    const isDynamic = Boolean(motion && (motion.mass === undefined || motion.mass > 0));
    bodies.push({
      name: node.name || `body-${idx}`,
      nodeIndex: idx,
      translation: toVec3(node.translation),
      bodyType: isDynamic ? "dynamic" : "static",
      mass: isDynamic ? (motion?.mass ?? 1) : 0,
      colliders,
    });
  }

  const joints: ParsedJoint3D[] = [];
  nodes.forEach((node, idx) => {
    const joint = node.extensions?.KHR_physics_rigid_bodies?.joint;
    if (!joint) return;
    const def = jointDefs[joint.joint];
    const target = nodes[joint.connectedNode];
    const classified = classifyJoint(def?.limits ?? []);
    joints.push({
      nodeIndex: idx,
      connectedNodeIndex: joint.connectedNode,
      name: node.name || `node-${idx}`,
      connectedName: target?.name || `node-${joint.connectedNode}`,
      kind: classified.kind,
      min: classified.min,
      max: classified.max,
      pivot: toVec3(node.translation),
    });
  });

  return { bodies, joints };
}

/**
 * Spawns root `@ignifx/physics` entities for every parsed rigid body (`IGX-0907` requires rigid
 * bodies to live at the world root so backend pose writes are world-space).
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
    entity.addComponent(Rigidbody, {
      bodyType: body.bodyType,
      mass: body.mass,
    });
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
 * Havok `PrestepMode.velocity`) and slides it smoothly between `min` and `max` along `axis` so
 * resting dynamic objects inside a drawer or on a moving platform travel along with it.
 */
export function createKinematicSlideDriver(entity: Entity, options: KinematicSlideOptions): KinematicSlideHandle {
  const dir = normaliseAxis(options.axis);
  const span = Math.max(0, options.max - options.min);
  const speed = Math.max(0.05, options.speed ?? 0.6);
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
