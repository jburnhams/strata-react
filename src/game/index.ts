// The game entry: `import { IgnifxStage, etchAssets, createHttpStorageBackend } from "strata-react/game"`.
// `@ignifx/core`, `@ignifx/2d` and `@ignifx/audio` are optional peers that only this entry imports,
// so apps without games never install ignifx or Babylon Lite.
export { IgnifxStage, type IgnifxStageCleanup, type IgnifxStageProps } from "./ignifx-stage";
export {
  createEtchFetch,
  etchAssets,
  playFallbackTone,
  type EtchAssetsOptions,
  type EtchAttribution,
  type EtchFetchOptions,
  type EtchModelOptions,
  type EtchModelStillOptions,
  type EtchService,
  type EtchSoundOptions,
  type EtchSpriteOptions,
  type FallbackToneKind,
} from "./etch";
export {
  attachGltfPhysics,
  createKinematicSlideDriver,
  parseGlbJson,
  parseGltfPhysics,
  type AttachGltfPhysicsOptions,
  type GltfPhysicsJson,
  type JointKind3D,
  type KinematicSlideHandle,
  type KinematicSlideOptions,
  type ParsedCollider3D,
  type ParsedGltfPhysics,
  type ParsedJoint3D,
  type ParsedRigidBody3D,
} from "./physics-3d";
export { createHttpStorageBackend, type HttpStorageBackendOptions } from "./storage";
export { HoldToConfirmButton, type HoldToConfirmButtonProps } from "./hold-button";
