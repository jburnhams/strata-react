// The looks entry: `import { LookViewer } from "strata-react/looks"`. It has no peer: the browser's own WebGPU draws,
// and the looks and scenes are files the app's server hands out (strata-python's `model3d.looks`).
export { LookViewer, LOOK_CAMERA, type LookViewerProps } from "./look-viewer";
export { LookPictures, LookPicture, type LookPicturesProps, type LookPictureProps } from "./look-pictures";
export type { LookFile, LookNumber, LookNumbers, LookPass, SceneFacts, SceneMoves, ScenePart } from "./program";
export type { ModelSound } from "../scene/sounds";
