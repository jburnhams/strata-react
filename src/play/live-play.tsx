import * as React from "react";
import { frameDocument, shape } from "../components/animation-frame";
import { strike, useTake } from "../components/animation-sound";
import { Button } from "../components/button";
import { cn } from "../lib/utils";
import { createWorld, type LiveBody, type LiveScene, type Pose, type World } from "./world";

// The thing in a baked animation, thrown about by hand. `AnimationPlayer` replays what was recorded; this runs the same body
// on the same stage in Rapier 2D as the person plays. Checked: React Aria has no drag that carries a velocity (`useMove` gives
// deltas in page pixels with no grab test), so the stage takes pointer events itself and the keyboard has buttons. Shaped so:
// - It takes the same SVG the player does and moves the parts strata-etch names in it (`etch-move`, `etch-turn`, `etch-give`,
//   `etch-shade`), with its own animations switched off. So round things only; a hinged drawing has no such parts.
// - Nothing moves until it is touched.
// - Rapier is an optional peer behind `strata-react/play`, loaded when the component mounts.

export type LivePlayProps = {
  /** Names the stage and its controls: "Beach ball". */
  label: string;
  /** The animated SVG of this thing on this stage, as strata-etch bakes it. */
  svg: string;
  scene: LiveScene;
  body: LiveBody;
  /** A recording of one hit. */
  sound?: string;
  className?: string;
};

/** A hit this fast (a drop of a metre) is the take at full strength. */
const HARD = 4.4;
const PART = ["move", "turn", "give", "shade"] as const;

function draw(doc: Document | null | undefined, scene: LiveScene, body: LiveBody, pose: Pose) {
  if (!doc) return;
  const [move, turn, give, shade] = PART.map((name) => doc.getElementById(`etch-${name}`));
  const r = body.radius * scene.pixelsPerMetre;
  const high = Math.max(0, scene.floor - pose.y - r) / scene.floor;
  if (move) move.style.transform = `translate(${pose.x}px,${pose.y}px)`;
  if (turn) turn.style.transform = `rotate(${pose.angle}deg)`;
  if (give)
    give.style.transform = `translate(0px,${r}px) scale(${1 + pose.squash * 0.8},${1 - pose.squash}) translate(0px,${-r}px)`;
  if (shade) {
    shade.style.transform = `translate(${pose.x}px,${scene.floor}px) scale(${1 - 0.6 * high})`;
    shade.style.opacity = String(0.3 * (1 - 0.8 * high));
  }
}

/** A round thing from a baked animation, to drag, throw and drop, with the sound of its hits. */
export function LivePlay({ label, svg, scene, body, sound, className }: LivePlayProps) {
  const { context, take, wake } = useTake(sound);
  const hit = React.useRef<(speed: number) => void>(() => {});
  hit.current = (speed) => {
    if (take && context.current) strike(context.current, take, speed, HARD);
  };

  const frame = React.useRef<HTMLIFrameElement>(null);
  const world = React.useRef<World | null>(null);
  const [state, setState] = React.useState<"loading" | "ready" | "failed">("loading");
  // By value, so an app that writes the objects inline does not rebuild the world each render.
  const setup = JSON.stringify([scene, body]);
  const drawNow = React.useCallback(() => {
    const [s, b] = JSON.parse(setup) as [LiveScene, LiveBody];
    if (world.current) draw(frame.current?.contentDocument, s, b, world.current.pose());
  }, [setup]);

  const running = React.useRef(0);
  const run = React.useCallback(() => {
    if (running.current) return;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      // A tab that was away does not replay the time it missed.
      world.current?.advance(Math.min(0.05, (now - last) / 1000));
      last = now;
      drawNow();
      running.current = world.current && !world.current.resting() ? requestAnimationFrame(tick) : 0;
    };
    running.current = requestAnimationFrame(tick);
  }, [drawNow]);

  React.useEffect(() => {
    let gone = false;
    const [s, b] = JSON.parse(setup) as [LiveScene, LiveBody];
    import("@dimforge/rapier2d-deterministic-compat")
      .then(async ({ default: rapier }) => {
        await rapier.init();
        if (gone) return;
        world.current = createWorld(rapier, s, b, (speed) => hit.current(speed));
        drawNow();
        setState("ready");
      })
      .catch(() => !gone && setState("failed"));
    return () => {
      gone = true;
      cancelAnimationFrame(running.current);
      running.current = 0;
      world.current?.free();
      world.current = null;
      setState("loading");
    };
  }, [setup, drawNow]);

  const act = (change: (w: World) => void) => {
    if (!world.current) return;
    wake();
    change(world.current);
    run();
  };
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - box.left) / box.width) * scene.width,
      ((e.clientY - box.top) / box.height) * scene.height,
    ] as const;
  };
  const off = state !== "ready";
  return (
    <div role="group" aria-label={label} className={cn("grid min-w-0 gap-2", className)}>
      <div className="relative">
        <iframe
          ref={frame}
          title={label}
          sandbox="allow-same-origin"
          srcDoc={React.useMemo(() => frameDocument(svg, "*{animation:none!important}"), [svg])}
          tabIndex={-1}
          onLoad={drawNow}
          style={{ aspectRatio: shape(svg) }}
          className="pointer-events-none block w-full rounded-surface border-0"
        />
        <div
          data-testid="live-stage"
          className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={(e) => {
            if (!world.current?.grab(...point(e))) return;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            act(() => {});
          }}
          onPointerMove={(e) => world.current?.move(...point(e))}
          onPointerUp={() => world.current?.release()}
          onPointerCancel={() => world.current?.release()}
        />
      </div>
      {state === "failed" ? (
        <p role="alert" className="type-body-sm text-danger">
          The physics engine did not load, so this cannot be thrown.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button disabled={off} onPress={() => act((w) => w.throw(-2.5, 3))}>
            Throw left
          </Button>
          <Button disabled={off} onPress={() => act((w) => w.throw(2.5, 3))}>
            Throw right
          </Button>
          <Button disabled={off} onPress={() => act((w) => w.reset())}>
            Drop again
          </Button>
        </div>
      )}
    </div>
  );
}
