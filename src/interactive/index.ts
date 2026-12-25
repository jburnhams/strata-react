// The interactive entry: `import { ScenePlayer } from "strata-react/interactive"`. Babylon.js is an optional peer that
// only this entry imports (Jonathan, 2026-12-25), so an app that plays no scenes never installs it, as `three` is for
// the model viewer. `@babylonjs/havok` is a third, imported only for `physics` or a scene with a vehicle. (`strata-react/scene` is the frame it draws in.)
export { ScenePlayer, type ScenePlayerProps } from "./scene-player";
export type { SceneFacts } from "./player-stage";
export type { Movable } from "./sandbox";
