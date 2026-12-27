import * as React from "react";
import { Button } from "../components/button";
import { Skeleton } from "../components/data-view";
import { cn } from "../lib/utils";
import type { OrbitCamera, SceneFrame } from "../scene/camera";
import { useMovements } from "../scene/movements";
import type { ModelSound } from "../scene/sounds";
import { SceneViewport, useOrbitCamera, type SceneViewportHandle } from "../scene/scene-viewport";
import {
  LENS,
  LookProgram,
  channels,
  filesOf,
  movesOf,
  read,
  type LookFile,
  type LookNumbers,
  type ReadyLook,
  type ReadyScene,
  type SceneFacts,
} from "./program";

// A model or a small scene in one of many looks (painted, watercolour, halftone...), to turn round. Jonathan
// (2026-12-26) asked for looks as data, so that a server's still and the live view are the same picture, and for a page
// to try them on. The frame, the camera, the keys, the words and Reset are `SceneViewport`'s; `program.ts` draws.
//
// - **Not `ModelViewer`.** That one reads any GLB itself. This draws arrays a server has made
//   ready (strata-python's `looks.scene.prepare`), because two readers of one GLB would pose and smooth it in two
//   ways, and the live view would stop matching the still.
// - **WebGPU, with a still behind it.** The looks are WGSL. `still` is the server's picture of the same look from the
//   same place, shown until the first frame and kept where there is no WebGPU or a file fails, so the box is never
//   empty and the change to live is hardly seen.
// - **`quick`, a lighter copy to show meanwhile.** The whole scene can be many megabytes. The two are framed alike, so the
//   whole one takes its place without a jump, and a view turned in the meantime is kept.
// - **Drawn on change.** Nothing runs while it stands still.
// - **Movements as `ModelViewer` has them** (`useMovements`), for a scene prepared with its moves (`moves=True`). The server
//   has worked out where the bones are, so a moment here is the moment a server draws. Another look goes on from there.
// - **The numbers are the app's to change** (`numbers`, a slider's say): the look is made again, and the last picture
//   stays until the new one is ready.

/** The camera a `LookViewer` opens on when its scene does not say: the one strata-python's looks draw from. */
export const LOOK_CAMERA: OrbitCamera = { target: [0, 0, 0], distance: 4.1727, yaw: -155, pitch: -8 };
const NONE: readonly never[] = [];
const LIMITS = { minDistance: 1.4, maxDistance: 12, maxPitch: 89 };

export type LookViewerProps = {
  /** What is shown: "Potion bottle". Names the view. Required. */
  label: string;
  /** The look's name: "lamplit". */
  look: string;
  /** The folder URL the looks' files are under, with its last slash: `api.url("/api/v1/looks/files/")`. Or the URL of one JSON file of them all (strata-python's `looks.bundle()`), one download however many looks are shown. */
  looks: string;
  /** The URL of the scene's JSON file. */
  scene: string;
  /** The URL of the scene's data file. */
  data: string;
  /** A lighter copy of the same scene (strata-python's `looks.light.lighter`), shown until the whole one is here. It has no movements to play: those come with the whole one. */
  quick?: { scene: string; data: string };
  /** Some of the look's numbers, over its own. Names it has not got are left out. Keep the object the same between renders when nothing changed. */
  numbers?: LookNumbers;
  /** What it stands on: the look's own colour (the default), `"none"` to show the page through, or `#rrggbb`. */
  ground?: "look" | "none" | `#${string}`;
  /** The server's picture of the same look, shown until the first frame and kept where nothing can be drawn. */
  still?: string;
  /** The camera now, held by the app, to turn several together. */
  view?: OrbitCamera;
  onViewChange?: (view: OrbitCamera) => void;
  /** The movement playing, by its name in the scene; `null` for still. Leave out to let the viewer's list choose. A scene prepared without its moves offers none. */
  clip?: string | null;
  /** The person chose a movement, or "Still" (`null`). */
  onClipChange?: (clip: string | null) => void;
  /** Sounds tied to the movements, played as each passes. A Sound button is shown for a movement that has some. */
  sounds?: readonly ModelSound[];
  /** Called with the look's file (its title, numbers and credit) once it can be drawn. */
  onLook?: (look: LookFile) => void;
  /** The shape of the box. Default 1. */
  aspect?: number | `${number}/${number}`;
  className?: string;
};

/** A model or scene drawn in a look with WebGPU, to turn, zoom and pan by pointer, touch or keyboard, over the server's still of it. The looks and scenes come from strata-python's `model3d.looks`. */
export function LookViewer({ scene, data, ...rest }: LookViewerProps) {
  // Another scene has another opening view, so it starts afresh.
  return <Viewer key={`${scene} ${data}`} scene={scene} data={data} {...rest} />;
}

function Viewer({
  label,
  look,
  looks,
  scene,
  data,
  quick,
  numbers,
  ground = "look",
  still,
  view,
  onViewChange,
  clip,
  onClipChange,
  sounds = NONE,
  onLook,
  aspect = 1,
  className,
}: LookViewerProps) {
  const { camera: own, setCamera } = useOrbitCamera(LOOK_CAMERA, LIMITS);
  const [home, setHome] = React.useState(LOOK_CAMERA);
  const camera = view ?? own;
  const [attempt, setAttempt] = React.useState(0);
  const [program, setProgram] = React.useState<LookProgram | null>(null);
  const [ready, setReady] = React.useState<{ look: ReadyLook; of: string } | null>(null);
  const [placed, setPlaced] = React.useState<(ReadyScene & { whole: boolean }) | null>(null);
  // Apart, so a look that loads does not clear what is said about a scene that did not.
  const [failures, setFailures] = React.useState<{ gpu?: boolean; scene?: boolean; look?: boolean }>({});
  // Each names what is shown: the view that has its name is out of reach meanwhile.
  const failed =
    (failures.gpu && `This browser cannot draw ${label} live.`) ||
    (failures.scene && `${label} could not be loaded.`) ||
    (failures.look && `${label} could not be drawn in this look.`) ||
    null;
  const [drawn, setDrawn] = React.useState<string | null>(null);
  const current = React.useRef(ready);
  current.current = ready;
  const viewport = React.useRef<SceneViewportHandle>(null);
  // Only the whole scene's: a lighter one may have been made with its moves, and is about to go.
  const clips = React.useMemo(() => (placed?.whole ? movesOf(placed.facts) : NONE), [placed]);
  const { playing, running, tick, controls } = useMovements({ label, of: scene, clips, clip, onClipChange, sounds });
  const at = React.useRef(0); // seconds into the movement
  React.useEffect(() => {
    at.current = 0;
    viewport.current?.invalidate();
  }, [playing]);
  const { scene: quickScene, data: quickData } = quick ?? {};
  const files = React.useRef(looks); // the shader that moves a scene is the same in every folder
  files.current = looks;
  const told = React.useRef(onLook);
  told.current = onLook;

  // One program a viewer, made again if the GPU is taken away.
  React.useEffect(() => {
    let gone = false;
    let mine: LookProgram | null = null;
    void LookProgram.start().then((made) => {
      if (gone) return made?.dispose();
      if (!made) return setFailures({ gpu: true });
      mine = made;
      setProgram(made);
      void made.lost.then(() => {
        if (gone) return;
        setProgram(null);
        setDrawn(null);
        setAttempt((n) => n + 1);
      });
    });
    return () => {
      gone = true;
      mine?.dispose();
      setProgram(null);
      setReady(null);
      setPlaced(null);
    };
  }, [attempt]);

  React.useEffect(() => {
    if (!program) return;
    let gone = false;
    let mine: ReadyScene | null = null;
    const show = (facts: SceneFacts, arrays: ArrayBuffer, whole: boolean) => {
      const before = mine;
      const next = { ...program.scene(facts, arrays), whole };
      mine = next;
      if (!before) {
        const { yaw, pitch, away } = facts.camera;
        const from = { target: [0, 0, 0], distance: away, yaw, pitch } as const;
        setHome(from);
        setCamera(from);
      }
      setPlaced(next);
      before?.dispose();
    };
    const both = (of: { scene: string; data: string }) =>
      Promise.all([
        read(of.scene).then((r) => r.json() as Promise<SceneFacts>),
        read(of.data).then((r) => r.arrayBuffer()),
      ]);
    // Without the lighter one the whole one is only longer in coming, so nothing is said if it fails.
    if (quickScene && quickData)
      both({ scene: quickScene, data: quickData })
        .then(([facts, arrays]) => gone || mine || show(facts, arrays, false))
        .catch(() => {});
    both({ scene, data })
      .then(async ([facts, arrays]) => {
        if (facts.moves && !gone) await program.mover(filesOf(files.current));
        if (!gone) show(facts, arrays, true);
      })
      .catch(() => !gone && setFailures((f) => ({ ...f, scene: true })));
    return () => {
      gone = true;
      mine?.dispose();
    };
  }, [program, scene, data, quickScene, quickData, setCamera]);

  React.useEffect(() => {
    if (!program) return;
    let gone = false;
    program
      .look(look, filesOf(looks), numbers)
      .then((made) => {
        if (gone) return;
        setFailures((f) => ({ ...f, look: undefined }));
        setReady({ look: made, of: look });
        told.current?.(made.file);
      })
      .catch(() => !gone && setFailures((f) => ({ ...f, look: true })));
    return () => {
      gone = true;
    };
  }, [program, look, looks, numbers]);

  const behind = React.useMemo(() => {
    if (ground === "none") return null;
    return channels(ground === "look" ? (ready?.look.file.ground ?? "#000000") : ground);
  }, [ground, ready]);
  const surface = (canvas: HTMLCanvasElement, frame: SceneFrame) => {
    if (!program || !ready || !placed) return;
    if (running && playing !== null)
      tick((seconds) => {
        at.current += seconds;
        const { clips: all = [] } = placed.facts.moves ?? {};
        return at.current % (all.find((c) => c.name === playing)?.seconds || 1);
      });
    const move = playing === null ? null : { name: playing, time: at.current };
    const mine = () => current.current === ready; // not a look, or a GPU, that has gone since
    program.draw(canvas, ready.look, placed, frame, behind, move)?.then(
      (good) => good && mine() && setDrawn(ready.of),
      () => mine() && setFailures((f) => (f.look ? f : { ...f, look: true })), // the same again would draw for ever
    );
  };
  React.useEffect(() => viewport.current?.invalidate(), [ready, placed, behind]);

  const live = drawn !== null && !failed;
  // The still is of one look: while another is being made, the last live picture is the better stand-in.
  return (
    <div className={cn("grid min-w-0 gap-2", className)}>
      <div className="relative min-w-0" inert={failed !== null}>
        <SceneViewport
          key={attempt}
          label={label}
          camera={camera}
          onCameraChange={(next) => {
            setCamera(next);
            onViewChange?.(next);
          }}
          home={home}
          limits={LIMITS}
          fov={LENS}
          near={0.1}
          far={20}
          aspect={aspect}
          handle={viewport}
          render={() => {}}
          surface={surface}
          continuous={running}
        />
        {!live && (
          <div
            data-visual-wait={failed ? undefined : ""}
            className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden rounded-surface bg-surface-sunken"
            style={{ aspectRatio: aspect }}
          >
            {still ? (
              <img src={still} alt="" className="size-full object-contain" />
            ) : (
              !failed && <Skeleton className="size-full" />
            )}
          </div>
        )}
      </div>
      {!failed && controls}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span role="status" className="type-body-sm text-muted-foreground empty:hidden">
          {failed ?? (live ? null : `Loading ${label}…`)}
        </span>
        {failed && !failures.gpu && (
          <Button
            size="sm"
            onPress={() => {
              setFailures({});
              setDrawn(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}
