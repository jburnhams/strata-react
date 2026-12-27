import * as React from "react";
import { Button } from "../components/button";
import { Skeleton } from "../components/data-view";
import { cn } from "../lib/utils";
import { SceneViewport, useOrbitCamera, type SceneViewportHandle } from "../scene/scene-viewport";
import type { OrbitCamera, SceneFrame } from "../scene/camera";
import type { ModelLook } from "./looks";
import { ModelStage, readModel, type LoadedModel, type ModelFacts } from "./model-stage";
import { useMovements } from "../scene/movements";
import type { ModelSound } from "../scene/sounds";

// One 3D model (a GLB file) a person turns round and looks at, for the strata apps' model library and for a round
// that shows an object. The frame, the camera, the keys, the words and Reset are `SceneViewport`'s; three.js reads
// the file and draws it (Jonathan, 2026-12-24: three.js as an optional peer, behind this entry, the way `leaflet` is
// behind the map). React Aria has no 3D part; the buttons are Strata's.
//
// - **Fitted, always.** A model is scaled to one size before it is shown, whatever units it was made in, so nothing
//   opens as a dot or from inside a wall. Its real size goes to `onLoad` for the app to say in words.
// - **A still first.** `still` is a picture of the model (a server's thumbnail), shown until the first frame is drawn
//   and kept where there is no WebGL or the file fails, so the box is never empty. Without one, a skeleton.
// - **Loading and failure are here**, not the app's to remember: the file is fetched by the viewer (a new `src`
//   abandons the last one), a failure says so in words with Try again, and both are announced.
// - **Drawn on change.** Nothing runs while the model stands still, so a page of settled models costs no battery.
// - **Movements, their sounds and Pause** are `useMovements`' (src/scene/movements.tsx), shared with `LookViewer`.
// - **The view can be shared.** `view` and `onViewChange` hand the camera to the app, so several models being
//   compared turn and zoom as one; every model is fitted to the same size, so one camera suits them all.
// Compressed files (Draco, Meshopt, KTX2) are not read: each needs a decoder shipped beside the app.

/** The camera a `ModelViewer` opens on and resets to: from the front (glTF models face +z), a little to one side and above. */
export const MODEL_CAMERA: OrbitCamera = { target: [0, 0, 0], distance: 4.17, yaw: 150, pitch: -20 };
const FOV = 30; // long enough a lens that a cube looks like a cube; the model fills the view at MODEL_CAMERA's distance
const NONE: readonly string[] = [];
const LIMITS = { minDistance: 1.4, maxDistance: 12, maxPitch: 89 };

export type ModelViewerProps = {
  /** The GLB file's URL (put it through `withBase` or `api.url` as any other). */
  src: string;
  /** What the model is: "Carrot". Names the view. Required. */
  label: string;
  /** A picture of the model, shown until it can be drawn and kept if it cannot. */
  still?: string;
  /** Where the camera starts and Reset goes, over `MODEL_CAMERA`: the model has radius 1 round the origin. */
  camera?: Partial<OrbitCamera>;
  /** The camera now, held by the app: give several viewers of one `aspect` the same one to turn them together. It is used as it is (no fitting to the box, and `flat` does not re-aim it), so leave it out, or set it back to `undefined` on a change of look, for each viewer's own. */
  view?: OrbitCamera;
  /** The person moved the camera. A `look` turning a viewer's own camera is not reported. */
  onViewChange?: (view: OrbitCamera) => void;
  /** How it is drawn. Default `"standard"`. `"flat"` turns the view side on, and leaving it turns it back. */
  look?: ModelLook;
  /** The shape of the box. Default 1. */
  aspect?: number | `${number}/${number}`;
  /** The movement playing, by its name in the file; `null` for still. Leave out to let the viewer's list choose. */
  clip?: string | null;
  /** The person chose a movement, or "Still" (`null`). */
  onClipChange?: (clip: string | null) => void;
  /** Sounds tied to the movements, played as each passes. A Sound button is shown for a movement that has some. */
  sounds?: readonly ModelSound[];
  /** The model was read: its real size, its triangles and its movements. */
  onLoad?: (facts: ModelFacts) => void;
  className?: string;
};

export type { ModelFacts };

type Reading = { src: string; attempt: number; model?: LoadedModel; failed?: string; arrived?: boolean };

const reason = (status: number) =>
  status === 404 ? "The model's file is not there." : `The server did not send the model (${status}).`;

/** A 3D model from a GLB file, to turn, zoom and pan by pointer, touch or keyboard, with a still while it loads and words when it cannot. Needs `three`. */
export function ModelViewer({
  src,
  label,
  still,
  camera: start,
  view,
  onViewChange,
  aspect = 1,
  look = "standard",
  clip,
  onClipChange,
  sounds = [],
  onLoad,
  className,
}: ModelViewerProps) {
  // The view's angle is its height's, so a box narrower than it is tall needs the eye further back to keep the sides in.
  const [w = 1, h = 1] = String(aspect).split("/").map(Number);
  const back = MODEL_CAMERA.distance / Math.min(1, w / h);
  const own = useOrbitCamera({ ...MODEL_CAMERA, distance: back, ...start }, LIMITS);
  const { home } = own;
  const camera = view ?? own.camera;
  const moved = React.useRef(onViewChange);
  moved.current = onViewChange;
  const setOwn = own.setCamera;
  const setCamera = React.useCallback(
    (next: OrbitCamera) => {
      setOwn(next);
      moved.current?.(next);
    },
    [setOwn],
  );
  const viewport = React.useRef<SceneViewportHandle>(null);
  const stage = React.useRef<{ context: number; stage: ModelStage } | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  const [reading, setReading] = React.useState<Reading>({ src, attempt });
  const [drawn, setDrawn] = React.useState<LoadedModel | null>(null);
  const told = React.useRef(onLoad);
  told.current = onLoad;

  React.useEffect(() => {
    const abort = new AbortController();
    let model: LoadedModel | undefined;
    setReading({ src, attempt });
    void (async () => {
      let failed = "The model's file could not be fetched.";
      try {
        const answer = await fetch(src, { signal: abort.signal });
        if (!answer.ok) {
          failed = reason(answer.status);
          throw new Error(failed);
        }
        const bytes = await answer.arrayBuffer();
        setReading({ src, attempt, arrived: true });
        failed = "The model's file cannot be read.";
        const read = await readModel(bytes, new URL(src, document.baseURI).href);
        if (abort.signal.aborted) return read.dispose();
        model = read;
      } catch {
        if (!abort.signal.aborted) setReading({ src, attempt, failed });
        return;
      }
      setReading({ src, attempt, model });
      told.current?.(model.facts); // outside the try: a mistake in the app's handler is not a bad file
    })();
    return () => {
      abort.abort();
      model?.dispose();
    };
  }, [src, attempt]);

  // What was read belongs to the `src` it was read from: a render with a new one shows its still, not the last model.
  const now: Reading = reading.src === src && reading.attempt === attempt ? reading : { src, attempt };
  const model = now.model ?? null;
  const clips = model?.facts.clips ?? NONE;
  const { playing, running, tick, controls } = useMovements({ label, of: src, clips, clip, onClipChange, sounds });
  React.useEffect(() => {
    model?.play(playing);
    viewport.current?.invalidate();
  }, [model, playing]);
  React.useEffect(() => viewport.current?.invalidate(), [model, look]);
  // A drawing is seen square on, from whichever side shows more of the thing: a fish from its side, a chair from its
  // front. Turned only when the look or the model changes, so a person can still turn it.
  const size = model?.facts.size;
  const sideways = size !== undefined && size.depth > size.width * 1.2;
  const flat = look === "flat";
  // Its own camera only: a model that finishes loading must not undo a turn the app is holding.
  const wasFlat = React.useRef(false);
  React.useEffect(() => {
    if (flat) setOwn({ ...home, yaw: sideways ? 90 : 180, pitch: 0 });
    else if (wasFlat.current) setOwn(home);
    wasFlat.current = flat;
  }, [flat, sideways, home, setOwn]);
  React.useEffect(
    () => () => {
      stage.current?.stage.dispose();
      stage.current = null;
    },
    [],
  );

  const render = (gl: WebGL2RenderingContext, frame: SceneFrame) => {
    if (!stage.current && !model) return; // nothing to light yet, and lighting a room costs a frame
    if (stage.current?.context !== frame.context) {
      stage.current?.stage.dispose();
      stage.current = { context: frame.context, stage: new ModelStage(gl) };
    }
    // Nothing moves on, or is heard, until the file is read.
    if (running && model)
      tick((seconds) => {
        model.advance(seconds);
        return model.time();
      });
    stage.current.stage.draw(frame, model?.root ?? null, look);
    if (drawn !== model) setDrawn(model);
  };

  const showing = model !== null && drawn === model;
  return (
    <div className={cn("grid min-w-0 gap-2", className)}>
      {/* A model that failed leaves an empty view under the still: nothing in it is worth a Tab stop. */}
      <div className="relative min-w-0" inert={now.failed !== undefined}>
        <SceneViewport
          label={label}
          camera={camera}
          onCameraChange={setCamera}
          home={home}
          limits={LIMITS}
          fov={FOV}
          near={0.1}
          far={20}
          aspect={aspect}
          handle={viewport}
          render={render}
          continuous={running}
        />
        {!showing && (
          <div
            // The file is here and not yet drawn: `strata-visual` waits for this to go, so a shot never catches the still
            // on a slow machine.
            data-visual-wait={now.arrived || model ? "" : undefined}
            className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden rounded-surface bg-surface-sunken"
            style={{ aspectRatio: aspect }}
          >
            {still ? (
              <img src={still} alt="" className="size-full object-contain" />
            ) : (
              !now.failed && <Skeleton className="size-full" />
            )}
          </div>
        )}
      </div>
      {controls}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span role="status" className="type-body-sm text-muted-foreground empty:hidden">
          {now.failed ?? (model ? null : `Loading ${label}…`)}
        </span>
        {now.failed && (
          <Button size="sm" onPress={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}
