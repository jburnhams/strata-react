// The model entry: `import { ModelViewer } from "strata-react/model"`. three.js is an optional peer dependency that
// only this entry imports, so an app that shows no models never installs it (as `leaflet` is for the map).
export { ModelViewer, MODEL_CAMERA, type ModelFacts, type ModelViewerProps } from "./model-viewer";
export type { ModelSound } from "../scene/sounds";
export { MODEL_LOOKS, type ModelLook } from "./looks";
