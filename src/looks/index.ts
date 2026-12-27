// The looks entry: `import { LookViewer } from "strata-react/looks"`. It has no peer: the browser's own WebGPU draws,
// and the looks and scenes are files the app's server hands out (strata-python's `model3d.looks`).
export { LookViewer, LOOK_CAMERA, type LookViewerProps } from "./look-viewer";
export type { LookFile, LookNumber, LookNumbers, LookPass, SceneFacts, ScenePart } from "./program";
