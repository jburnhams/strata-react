import * as React from "react";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Button } from "../components/button";
import { Skeleton } from "../components/data-view";
import { NativeSelect } from "../components/field";
import { cn } from "../lib/utils";
import { SceneViewport, useOrbitCamera, type SceneViewportHandle } from "../scene/scene-viewport";
import type { OrbitCamera, SceneFrame } from "../scene/camera";
import { loadScene, type PlayerStage, type SceneFacts } from "./player-stage";

// An authored 3D scene (a GLB with its behaviour) a person plays: tap a thing and it does what the file says. Babylon.js
// reads KHR_interactivity, which three.js does not (Jonathan, 2026-12-25); `ModelViewer` stays on three.js. The frame,
// camera, keys, words and Reset are `SceneViewport`'s, and Babylon draws into its context.
//
// - **A tap is a press that did not drag** (a drag turns the view). The keyboard and screen readers get a button that
//   taps the scene, shown when the file listens for taps.
// - **The view follows** the middle of what is drawn, so a ride does not leave the picture.
// - **Still first, drawn on change**, and continuously only while something moves.
// - No physics engine yet: what moves is the file's clips. Havok comes with the first scene that needs it live.

const CAMERA: OrbitCamera = { target: [0, 0, 0], distance: 5, yaw: 90, pitch: -15 };
const LIMITS = { minDistance: 1.4, maxDistance: 20, maxPitch: 89 };
const SETTLE = 10;
const SLOP = 5; // pixels a press may wander and still be a tap

export type ScenePlayerProps = {
  /** The GLB file's URL (put it through `withBase` or `api.url` as any other). */
  src: string;
  /** What the scene is: "Bicycle". Names the view. Required. */
  label: string;
  /** Where the camera starts and Reset goes; distances are in scene radii. */
  camera?: Partial<OrbitCamera>;
  /** The shape of the box. Default 16/9. */
  aspect?: number | `${number}/${number}`;
  /** The scene was read. */
  onLoad?: (facts: SceneFacts) => void;
  className?: string;
};

type Reading = { src: string; attempt: number; bytes?: Uint8Array; failed?: string };

/** A GLB scene to play: tap what it lets you tap, pick a movement, turn and zoom. Needs `@babylonjs/core` and `@babylonjs/loaders`. */
export function ScenePlayer({ src, label, camera: start, aspect = "16/9", onLoad, className }: ScenePlayerProps) {
  const { camera, setCamera, home } = useOrbitCamera({ ...CAMERA, ...start }, LIMITS);
  const viewport = React.useRef<SceneViewportHandle>(null);
  const [attempt, setAttempt] = React.useState(0);
  const [reading, setReading] = React.useState<Reading>({ src, attempt });
  const now: Reading = reading.src === src && reading.attempt === attempt ? reading : { src, attempt };
  const player = React.useRef<{ context: number; bytes: Uint8Array; engine: Engine; stage?: PlayerStage } | null>(null);
  const [facts, setFacts] = React.useState<{ bytes: Uint8Array; facts: SceneFacts } | null>(null);
  const [clip, setClip] = React.useState("");
  const [moving, setMoving] = React.useState(false);
  // A behaviour graph acts over the next few frames, so a tap keeps the view drawing before it is asked whether anything moves.
  const owed = React.useRef(0);
  const told = React.useRef(onLoad);
  told.current = onLoad;

  React.useEffect(() => {
    const abort = new AbortController();
    setReading({ src, attempt });
    setClip("");
    setMoving(false);
    void (async () => {
      try {
        const answer = await fetch(src, { signal: abort.signal });
        if (!answer.ok) {
          const why =
            answer.status === 404
              ? "The scene's file is not there."
              : `The server did not send the scene (${answer.status}).`;
          return setReading({ src, attempt, failed: why });
        }
        const bytes = new Uint8Array(await answer.arrayBuffer());
        if (!abort.signal.aborted) setReading({ src, attempt, bytes });
      } catch {
        if (!abort.signal.aborted) setReading({ src, attempt, failed: "The scene's file could not be fetched." });
      }
    })();
    return () => abort.abort();
  }, [src, attempt]);

  const drop = React.useCallback(() => {
    player.current?.stage?.dispose();
    player.current?.engine.dispose();
    player.current = null;
  }, []);
  React.useEffect(() => drop, [drop]);
  React.useEffect(() => viewport.current?.invalidate(), [now.bytes]);

  // The scene is built on the viewport's context, so it is made at the first draw, and again after a lost context.
  const render = (gl: WebGL2RenderingContext, frame: SceneFrame) => {
    const bytes = now.bytes;
    if (!bytes) return;
    let held = player.current;
    if (held?.context !== frame.context || held.bytes !== bytes) {
      drop();
      const engine = new Engine(gl, true);
      const next: NonNullable<typeof held> = { context: frame.context, bytes, engine };
      player.current = held = next;
      loadScene(engine, bytes).then(
        (stage) => {
          if (player.current !== next) return stage.dispose();
          next.stage = stage;
          setFacts({ bytes, facts: stage.facts });
          viewport.current?.invalidate();
          told.current?.(stage.facts);
        },
        () => {
          if (player.current === next) setReading({ src, attempt, failed: "The scene's file cannot be read." });
        },
      );
    }
    if (!held.stage) return;
    held.engine.setSize(frame.width, frame.height);
    held.stage.draw(frame);
    if (owed.current > 0) owed.current -= 1;
    setMoving(owed.current > 0 || held.stage.moving());
  };

  const loaded = facts && facts.bytes === now.bytes && !now.failed ? facts.facts : null;
  const tap = (at?: { x: number; y: number }) => {
    player.current?.stage?.tap(at);
    owed.current = SETTLE;
    setMoving(true);
    viewport.current?.invalidate();
  };
  const press = React.useRef<{ x: number; y: number } | null>(null);
  return (
    <div className={cn("grid min-w-0 gap-2", className)}>
      <div
        className="min-w-0"
        onPointerDown={(e) => {
          press.current = e.target instanceof HTMLButtonElement ? null : { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          const from = press.current;
          press.current = null;
          const canvas = viewport.current?.canvas;
          if (!from || !canvas || Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLOP) return;
          const box = canvas.getBoundingClientRect();
          tap({ x: e.clientX - box.left, y: e.clientY - box.top });
        }}
      >
        <SceneViewport
          label={label}
          camera={camera}
          onCameraChange={setCamera}
          home={home}
          limits={LIMITS}
          fov={35}
          aspect={aspect}
          handle={viewport}
          render={render}
          continuous={moving}
        />
      </div>
      {!loaded && !now.failed && !now.bytes && <Skeleton className="h-8" />}
      {loaded && (
        <div className="flex flex-wrap items-center gap-2">
          {loaded.tappable && (
            <Button size="sm" onPress={() => tap()}>
              Tap {label}
            </Button>
          )}
          {loaded.clips.length > 0 && (
            <NativeSelect
              aria-label={`Movement of ${label}`}
              size="sm"
              className="w-auto"
              value={clip}
              onChange={(e) => {
                setClip(e.target.value);
                player.current?.stage?.play(e.target.value || null);
                setMoving(e.target.value !== "");
                viewport.current?.invalidate();
              }}
            >
              <option value="">Still</option>
              {loaded.clips.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </NativeSelect>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span role="status" className="type-body-sm text-muted-foreground empty:hidden">
          {now.failed ?? (loaded ? null : `Loading ${label}…`)}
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
