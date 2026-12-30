// The game entry: `import { IgnifxStage, etchAssets, createHttpStorageBackend } from "strata-react/game"`.
// `@ignifx/core`, `@ignifx/2d` and `@ignifx/audio` are optional peers that only this entry imports,
// so apps without games never install ignifx or Babylon Lite.
export { IgnifxStage, type IgnifxStageCleanup, type IgnifxStageProps } from "./ignifx-stage";
export {
  createEtchFetch,
  etchAssets,
  playFallbackTone,
  stripSvgBackground,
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
  BUNDLE_MAGIC,
  BUNDLE_MEDIA_TYPE,
  BUNDLE_VERSION,
  createBulkEtchFetch,
  isBundleableEtchPath,
  packBundle,
  unpackBundle,
  type BulkEtchFetch,
  type BulkEtchFetchOptions,
  type BundleEntry,
} from "./bundle";
export { createHttpStorageBackend, type HttpStorageBackendOptions } from "./storage";
export { HoldToConfirmButton, type HoldToConfirmButtonProps } from "./hold-button";
