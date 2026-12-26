import * as React from "react";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Button } from "../components/button";
import { Skeleton } from "../components/data-view";
import { NativeSelect } from "../components/field";
import { cn } from "../lib/utils";
import { SceneViewport, useOrbitCamera, type SceneViewportHandle } from "../scene/scene-viewport";
import type { OrbitCamera, SceneFrame } from "../scene/camera";
import type { Ride } from "./bicycle";
import type { Drive, Movable } from "./sandbox";
import { loadScene, PhysicsError, type PlayerStage, type SceneFacts } from "./player-stage";

// An authored 3D scene (a GLB with its behaviour) a person plays: tap a thing and it does what the file says. Babylon.js
// reads KHR_interactivity, which three.js does not (Jonathan, 2026-12-25); `ModelViewer` stays on three.js. The frame,
// camera, keys, words and Reset are `SceneViewport`'s, and Babylon draws into its context.
//
// - **A tap is a press that did not drag** (a drag turns the view). The keyboard and screen readers get a button that
//   taps the scene, shown when the file listens for taps.
// - **With `physics`, anything with a weight is played with** (Jonathan, 2026-12-25): a press on a part takes hold of it
//   (a press beside it still turns the view), and the joints get buttons from what they are, so nothing is written per
//   model. A button is one tap, never a hold, for small hands; the part worked is chosen by touching it or by name.
// - **The view follows** the middle of what is drawn, so a ride does not leave the picture.
// - **WebGPU where the browser has an adapter, WebGL otherwise** (Jonathan, 2026-12-25). Asked first, because a canvas
//   keeps its first kind of context; if WebGPU then fails to start or to read the scene, the view is made again on
//   WebGL. Its engine is its own chunk, so a WebGL browser does not load it.
// - **Still first, drawn on change**, and continuously only while something moves.
// - **A vehicle is ridden live** (Jonathan, 2026-12-25): a file with bodies, joints and a `vehicle` record gets Havok,
//   loaded only then, and controls to hold, by touch or with W, A, S and D (the arrows stay the camera's).

const CAMERA: OrbitCamera = { target: [0, 0, 0], distance: 5, yaw: 90, pitch: -15 };
const LIMITS = { minDistance: 1.4, maxDistance: 20, maxPitch: 89 };
const SETTLE = 10;
const SLOP = 5; // pixels a press may wander and still be a tap
const STEP = 0.05; // the most one drawn frame lets the physics run, so a tab left behind does not leap

type Control = "pedal" | "brake" | "left" | "right";
const KEYS: Record<string, Control> = { w: "pedal", s: "brake", a: "left", d: "right" };
const CONTROLS: { control: Control; name: string; pushed?: string; key: string }[] = [
  { control: "left", name: "Left", key: "A" },
  { control: "pedal", name: "Pedal", pushed: "Forward", key: "W" },
  { control: "brake", name: "Brake", pushed: "Back", key: "S" },
  { control: "right", name: "Right", key: "D" },
];
const want = (held: Set<Control>): Ride => ({
  pedal: held.has("pedal"),
  brake: held.has("brake"),
  turn: Number(held.has("right")) - Number(held.has("left")),
});

type Backend = "asking" | "webgpu" | "webgl";
type Gpu = { requestAdapter: () => Promise<unknown> };
const gpu = () => (typeof navigator === "undefined" ? undefined : (navigator as { gpu?: Gpu }).gpu);

async function startWebGpu(canvas: HTMLCanvasElement): Promise<AbstractEngine> {
  const { WebGPUEngine } = await import("@babylonjs/core/Engines/webgpuEngine.js");
  const engine = new WebGPUEngine(canvas, { antialias: true, premultipliedAlpha: true });
  await engine.initAsync();
  return engine;
}

/** The buttons for each kind of joint: what it says and which way it drives. */
const WORKS: Record<Movable["kind"], [string, Drive][]> = {
  slide: [
    ["Pull", 1],
    ["Push", -1],
  ],
  hinge: [
    ["Open", 1],
    ["Close", -1],
  ],
  turn: [
    ["Turn", 1],
    ["Turn back", -1],
  ],
  spin: [
    ["Spin", 1],
    ["Stop", 0],
  ],
};

export type ScenePlayerProps = {
  /** The GLB file's URL (put it through `withBase` or `api.url` as any other). */
  src: string;
  /** What the scene is: "Bicycle". Names the view. Required. */
  label: string;
  /** Play with the thing: drag, throw and toss it and work its joints. For any file with physics bodies; needs `@babylonjs/havok`. */
  physics?: boolean;
  /** Where the camera starts and Reset goes; distances are in scene radii. */
  camera?: Partial<OrbitCamera>;
  /** The shape of the box. Default 16/9. */
  aspect?: number | `${number}/${number}`;
  /** The scene was read. */
  onLoad?: (facts: SceneFacts) => void;
  /**
   * Where Havok's `HavokPhysics.wasm` is served, for `physics` or a scene with a vehicle. A Vite app passes
   * `import url from "@babylonjs/havok/lib/esm/HavokPhysics.wasm?url"`; without it the file is looked for beside the code.
   */
  havokUrl?: string;
  className?: string;
};

type Reading = { src: string; attempt: number; bytes?: Uint8Array; failed?: string };

/** A GLB scene to play: tap what it lets you tap, pick a movement, ride its bicycle, play with its physics, turn and zoom. Needs `@babylonjs/core` and `@babylonjs/loaders`, and `@babylonjs/havok` for physics. */
export function ScenePlayer({
  src,
  label,
  camera: start,
  aspect = "16/9",
  onLoad,
  havokUrl,
  physics = false,
  className,
}: ScenePlayerProps) {
  const { camera, setCamera, home } = useOrbitCamera({ ...CAMERA, ...start }, LIMITS);
  const viewport = React.useRef<SceneViewportHandle>(null);
  const [attempt, setAttempt] = React.useState(0);
  const [reading, setReading] = React.useState<Reading>({ src, attempt });
  const now: Reading = reading.src === src && reading.attempt === attempt ? reading : { src, attempt };
  const player = React.useRef<{
    context: number;
    bytes: Uint8Array;
    physics: boolean;
    engine?: AbstractEngine;
    stage?: PlayerStage;
  } | null>(null);
  const [backend, setBackend] = React.useState<Backend>(() => (gpu() ? "asking" : "webgl"));
  const [chosen, setChosen] = React.useState("");
  const holding = React.useRef(false);
  const [facts, setFacts] = React.useState<{ bytes: Uint8Array; facts: SceneFacts } | null>(null);
  const [clip, setClip] = React.useState("");
  const [moving, setMoving] = React.useState(false);
  // A behaviour graph acts over the next few frames, so a tap keeps the view drawing before it is asked whether anything moves.
  const owed = React.useRef(0);
  const told = React.useRef(onLoad);
  told.current = onLoad;
  const held = React.useRef(new Set<Control>());
  const clock = React.useRef<number | null>(null);
  const [fallen, setFallen] = React.useState(false);

  React.useEffect(() => {
    const abort = new AbortController();
    setReading({ src, attempt });
    setClip("");
    setMoving(false);
    setFallen(false);
    held.current.clear();
    clock.current = null;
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
    player.current?.engine?.dispose();
    player.current = null;
  }, []);
  React.useEffect(() => drop, [drop]);
  React.useEffect(() => viewport.current?.invalidate(), [now.bytes, physics]);

  React.useEffect(() => {
    if (backend !== "asking") return;
    let gone = false;
    const answer = (got: unknown) => !gone && setBackend(got ? "webgpu" : "webgl");
    gpu()!
      .requestAdapter()
      .then(answer, () => answer(null));
    return () => void (gone = true);
  }, [backend]);
  React.useEffect(() => viewport.current?.invalidate(), [backend]);

  const havok = async () => {
    const { default: HavokPhysics } = await import("@babylonjs/havok");
    return HavokPhysics(havokUrl ? { locateFile: () => havokUrl } : {}) as Promise<unknown>;
  };

  // The scene is built on the viewport's canvas, so it is made at the first draw, and again after a lost context.
  const draw = (start: () => AbstractEngine | Promise<AbstractEngine>, frame: SceneFrame) => {
    const bytes = now.bytes;
    if (!bytes) return;
    let shown = player.current;
    if (shown?.context !== frame.context || shown.bytes !== bytes || shown.physics !== physics) {
      drop();
      const next: NonNullable<typeof shown> = { context: frame.context, bytes, physics };
      player.current = shown = next;
      holding.current = false;
      const read = async (engine: AbstractEngine) => {
        if (player.current !== next) return engine.dispose();
        next.engine = engine;
        // A device lost before the first picture would leave "Loading" for good; after it, Babylon restores.
        if (backend === "webgpu")
          engine.onContextLostObservable.addOnce(() => !next.stage && failed(new Error("The device was lost.")));
        return loadScene(engine, bytes, havok, { play: physics }).then((stage) => {
          if (player.current !== next) return stage.dispose();
          next.stage = stage;
          stage.ride(want(held.current)); // a control held while the scene was read
          setFacts({ bytes, facts: stage.facts });
          setChosen("");
          viewport.current?.invalidate();
          told.current?.(stage.facts);
        });
      };
      const failed = (why: unknown) => {
        if (player.current !== next) return;
        if (!(why instanceof PhysicsError) && backend === "webgpu") {
          drop();
          return setBackend("webgl");
        }
        setReading({
          src,
          attempt,
          failed: why instanceof PhysicsError ? why.message : "The scene's file cannot be read.",
        });
      };
      const engine = start();
      (engine instanceof Promise ? engine.then(read) : read(engine)).catch(failed);
    }
    const { stage, engine } = shown;
    if (!stage || !engine) return;
    engine.setSize(frame.width, frame.height);
    const now_ = performance.now();
    stage.advance(Math.min((now_ - (clock.current ?? now_ - 1000 / 60)) / 1000, STEP));
    stage.draw(frame);
    if (owed.current > 0) owed.current -= 1;
    const going = owed.current > 0 || stage.moving();
    clock.current = going ? now_ : null;
    setMoving(going);
    setFallen(!!stage.state()?.fallen);
  };
  const render = (gl: WebGL2RenderingContext, frame: SceneFrame) => draw(() => new Engine(gl, true), frame);
  const surface = (canvas: HTMLCanvasElement, frame: SceneFrame) => {
    if (backend === "webgpu") draw(() => startWebGpu(canvas), frame);
  };

  const loaded = facts && facts.bytes === now.bytes && !now.failed ? facts.facts : null;
  const tap = (at?: { x: number; y: number }) => {
    player.current?.stage?.tap(at);
    owed.current = SETTLE;
    setMoving(true);
    viewport.current?.invalidate();
  };
  const redraw = () => {
    owed.current = SETTLE;
    setMoving(true);
    viewport.current?.invalidate();
  };
  const movables = loaded?.movables ?? [];
  const part = movables.find((m) => m.part === chosen) ?? movables[0];
  const choose = (name: string) => {
    setChosen(name);
    player.current?.stage?.mark(movables.length > 1 ? name : null);
    viewport.current?.invalidate();
  };
  const at = (e: React.PointerEvent) => {
    const canvas = viewport.current!.canvas!;
    const box = canvas.getBoundingClientRect();
    // Babylon picks in the canvas's own pixels, which are not the page's on a dense screen.
    const dense = box.width ? canvas.width / box.width : 1;
    return { x: (e.clientX - box.left) * dense, y: (e.clientY - box.top) * dense };
  };
  const hold = (control: Control, down: boolean) => {
    if (down) held.current.add(control);
    else if (!held.current.delete(control)) return;
    player.current?.stage?.ride(want(held.current));
    setMoving(true);
    viewport.current?.invalidate();
  };
  const letGo = () => {
    for (const c of [...held.current]) hold(c, false);
  };
  const again = () => {
    held.current.clear();
    holding.current = false;
    clock.current = null;
    setFallen(false);
    setMoving(false);
    drop();
    viewport.current?.invalidate();
  };
  const keys = (down: boolean) => (e: React.KeyboardEvent) => {
    const control = KEYS[e.key.toLowerCase()];
    if (!(loaded?.vehicle || loaded?.rolls) || !control || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (!e.repeat) hold(control, down);
  };
  const press = React.useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      className={cn("grid min-w-0 gap-2", className)}
      onKeyDown={keys(true)}
      onKeyUp={keys(false)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) letGo();
      }}
    >
      <div
        className="min-w-0"
        // A press on a part takes hold of it before the view does: captured on the way down, so the drag is not a turn.
        onPointerDownCapture={(e) => {
          const onCanvas = e.target === viewport.current?.canvas;
          if (!loaded?.physics || !onCanvas || !e.isPrimary || e.button !== 0) return;
          const got = player.current?.stage?.grab(at(e));
          if (!got) return;
          e.stopPropagation();
          e.preventDefault();
          (e.target as Element).setPointerCapture?.(e.pointerId);
          holding.current = true;
          press.current = { x: e.clientX, y: e.clientY };
          if (movables.some((m) => m.part === got)) choose(got);
          redraw();
        }}
        onPointerMoveCapture={(e) => {
          if (!holding.current) return;
          e.stopPropagation();
          player.current?.stage?.drag(at(e));
          redraw();
        }}
        onPointerCancel={() => {
          holding.current = false;
          press.current = null;
          player.current?.stage?.release();
        }}
        onPointerDown={(e) => {
          press.current = e.target instanceof HTMLButtonElement ? null : { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          if (holding.current) {
            holding.current = false;
            player.current?.stage?.release();
            redraw();
          }
          const from = press.current;
          press.current = null;
          if (!from || !viewport.current?.canvas || Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLOP) return;
          tap(at(e));
        }}
      >
        <SceneViewport
          key={backend === "webgl" ? "webgl" : "webgpu"}
          surface={backend === "webgl" ? undefined : surface}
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
          {loaded.physics && part && (
            <div role="group" aria-label={`Move ${label}`} className="flex flex-wrap items-center gap-2">
              {movables.length > 1 ? (
                <NativeSelect
                  aria-label={`Part of ${label}`}
                  size="sm"
                  className="w-auto"
                  value={part.part}
                  onChange={(e) => choose(e.target.value)}
                >
                  {movables.map((m) => (
                    <option key={m.part} value={m.part}>
                      {m.label}
                    </option>
                  ))}
                </NativeSelect>
              ) : (
                <span className="type-label">{part.label}</span>
              )}
              {WORKS[part.kind].map(([name, way]) => (
                <Button
                  key={name}
                  size="sm"
                  onPress={() => {
                    player.current?.stage?.drive(part.part, way);
                    redraw();
                  }}
                >
                  {name}
                </Button>
              ))}
            </div>
          )}
          {loaded.physics && (
            <>
              <Button
                size="sm"
                onPress={() => {
                  player.current?.stage?.toss();
                  redraw();
                }}
              >
                Toss
              </Button>
              {!loaded.vehicle && (
                <>
                  <Button size="sm" variant="ghost" onPress={again}>
                    Start again
                  </Button>
                  <span className="type-caption text-muted-foreground">Drag it to move or throw it.</span>
                </>
              )}
            </>
          )}
          {loaded.rolls && (
            <>
              <div role="group" aria-label={`Push ${label}`} className="flex flex-wrap gap-2">
                {CONTROLS.map(({ control, name, pushed, key }) => (
                  <Button
                    key={control}
                    size="sm"
                    className="touch-none select-none"
                    aria-keyshortcuts={key}
                    onPressStart={() => hold(control, true)}
                    onPressEnd={() => hold(control, false)}
                  >
                    {pushed ?? name}
                  </Button>
                ))}
              </div>
              <span className="type-caption text-muted-foreground">Hold to push, or use W, A, S and D.</span>
            </>
          )}
          {loaded.vehicle && (
            <>
              <div role="group" aria-label={`Ride ${label}`} className="flex flex-wrap gap-2">
                {CONTROLS.map(({ control, name, key }) => (
                  <Button
                    key={control}
                    size="sm"
                    className="touch-none select-none"
                    aria-keyshortcuts={key}
                    onPressStart={() => hold(control, true)}
                    onPressEnd={() => hold(control, false)}
                  >
                    {name}
                  </Button>
                ))}
              </div>
              <Button size="sm" variant="ghost" onPress={again}>
                Start again
              </Button>
              <span className="type-caption text-muted-foreground">Hold to ride, or use W, A, S and D.</span>
            </>
          )}
          {!loaded.vehicle && !loaded.physics && loaded.clips.length > 0 && (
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
      {/* Babylon and Havok load after the file has: a screenshot waits for them, or shows no controls. */}
      <div
        data-visual-wait={now.bytes && !loaded && !now.failed ? "" : undefined}
        className="flex flex-wrap items-center gap-x-3 gap-y-1"
      >
        <span role="status" className="type-body-sm text-muted-foreground empty:hidden">
          {now.failed ?? (loaded ? (fallen ? `${label} fell over. Start again to ride.` : null) : `Loading ${label}…`)}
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
