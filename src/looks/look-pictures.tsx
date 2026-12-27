import * as React from "react";
import { Skeleton } from "../components/data-view";
import { useInView } from "../lib/in-view";
import { cn } from "../lib/utils";
import { frameFor, type OrbitCamera } from "../scene/camera";
import {
  LENS,
  LookProgram,
  channels,
  filesOf,
  read,
  type ReadyLook,
  type ReadyScene,
  type SceneFacts,
} from "./program";

// Many looks at once over one scene: a page of them to choose from. Jonathan (2026-12-27) asked for the looks page to
// run on WebGPU itself, not only its big picture.
//
// - **One GPU device for them all.** A `LookViewer` each would send the scene to the GPU once a picture and start sixty
//   devices, which browsers refuse. Here one program draws them in turn, each into a canvas of its own.
// - **One after another, a picture a frame.** So a big `LookViewer` beside them stays smooth, and sixty looks are drawn
//   in about a second. A picture is drawn when it comes near the screen, and again when `view` turns or its size changes.
// - **Nothing is fetched or compiled twice, and the next few are made ready while one is drawn.** Half the looks are laid
//   over another and most share a shader file: each on its own took 398 fetches for 124 files and 11 seconds for 61 looks.
// - **`still` behind each**, as in `LookViewer`: shown until the first drawing, and kept where there is no WebGPU.

type Picture = {
  canvas: HTMLCanvasElement;
  look: string;
  ground: "look" | "none" | `#${string}`;
  onDrawn: (look: string, good: boolean) => void;
};

// How many of the waiting looks are made ready at a time: enough that the GPU's compiler is never idle between two
// pictures, few enough that a page scrolled past does not leave dozens to finish.
const AHEAD = 6;

/** Draws the pictures that are waiting, one a frame, on one device. */
class Queue {
  private readonly waiting = new Set<Picture>();
  private readonly known = new Map<string, Promise<ReadyLook>>();
  private readonly files = new Map<string, Promise<string>>();
  private readonly read: (file: string) => Promise<string>;
  private busy = false;
  private stopped = false;
  camera: OrbitCamera | undefined;

  constructor(
    private readonly program: LookProgram,
    private readonly scene: ReadyScene,
    looks: string,
  ) {
    this.read = filesOf(looks);
  }

  /** One that is waiting already keeps its place, so a view that never stops turning still reaches the last of them. */
  add(picture: Picture) {
    this.waiting.add(picture);
    if (this.busy) this.ahead();
    else void this.run();
  }

  remove(picture: Picture) {
    this.waiting.delete(picture);
  }

  stop() {
    this.stopped = true;
    this.waiting.clear();
    this.scene.dispose();
    this.program.dispose();
  }

  private look(name: string) {
    let made = this.known.get(name);
    if (!made) {
      made = this.program.look(name, this.file, {}, (under) => this.look(under));
      made.catch(() => this.known.delete(name)); // so the next time it is asked for is another try
      this.known.set(name, made);
    }
    return made;
  }

  private readonly file = (name: string) => {
    let text = this.files.get(name);
    if (!text) {
      text = this.read(name);
      text.catch(() => this.files.delete(name));
      this.files.set(name, text);
    }
    return text;
  };

  /** Sets the next few looks going. One that fails is told of when its turn comes. */
  private ahead() {
    [...this.waiting].slice(0, AHEAD).forEach((p) => void this.look(p.look));
  }

  private async run() {
    this.busy = true;
    for (let next = this.next(); next; next = this.next()) {
      let good = false;
      const name = next.look;
      this.ahead();
      try {
        const look = await this.look(name);
        if (this.stopped) break;
        if (!next.canvas.isConnected) continue;
        good = await this.draw(next, look);
      } catch {
        good = false; // a look that cannot be had or drawn leaves its still, and the rest go on
      }
      if (this.stopped) break;
      next.onDrawn(name, good);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    this.busy = false;
  }

  private next() {
    const [first] = this.waiting;
    if (first) this.waiting.delete(first);
    return first;
  }

  private async draw({ canvas, ground }: Picture, look: ReadyLook) {
    const box = canvas.getBoundingClientRect();
    const scale = window.devicePixelRatio || 1;
    const across = (points: number) => Math.min(1024, Math.max(16, Math.round(points * scale)));
    const { yaw, pitch, away } = this.scene.facts.camera;
    const camera = this.camera ?? { target: [0, 0, 0], distance: away, yaw, pitch };
    const frame = frameFor(camera, across(box.width), across(box.height), { fov: LENS });
    const behind = ground === "none" ? null : channels(ground === "look" ? look.file.ground : ground);
    return (await this.program.draw(canvas, look, this.scene, frame, behind)) ?? true;
  }
}

type Shared = { queue: Queue | null; camera: OrbitCamera | undefined; failed: boolean };
const Shared = React.createContext<Shared | null>(null);

export type LookPicturesProps = {
  /** Where the looks' files are, as `LookViewer`'s: a folder's URL with its last slash, or the URL of one file of them all. */
  looks: string;
  /** The URL of the scene's JSON file. */
  scene: string;
  /** The URL of the scene's data file. */
  data: string;
  /** Where they are all seen from: a `LookViewer`'s `view`, to turn them with it. The scene's own place when left out. */
  view?: OrbitCamera;
  children: React.ReactNode;
};

/** One scene and one GPU device for the `LookPicture`s inside it: a page of looks to choose from, all drawn in the browser. */
export function LookPictures({ looks, scene, data, view, children }: LookPicturesProps) {
  const [queue, setQueue] = React.useState<Queue | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let gone = false;
    let mine: Queue | null = null;
    setFailed(false);
    const start = async () => {
      const program = await LookProgram.start();
      if (!program) return gone || setFailed(true);
      try {
        const [facts, arrays] = await Promise.all([
          read(scene).then((r) => r.json() as Promise<SceneFacts>),
          read(data).then((r) => r.arrayBuffer()),
        ]);
        if (gone) return program.dispose();
        mine = new Queue(program, program.scene(facts, arrays), looks);
        setQueue(mine);
        // Taken away by a driver reset, not by us: begin again, with what was drawn still showing.
        void program.lost.then(() => gone || setAttempt((n) => n + 1));
      } catch {
        program.dispose();
        if (!gone) setFailed(true);
      }
    };
    void start();
    return () => {
      gone = true;
      mine?.stop();
      setQueue(null);
    };
  }, [looks, scene, data, attempt]);

  const shared = React.useMemo(() => ({ queue, camera: view, failed }), [queue, view, failed]);
  return <Shared.Provider value={shared}>{children}</Shared.Provider>;
}

export type LookPictureProps = {
  /** The look's name: "lamplit". */
  look: string;
  /** What the picture is of: "Potion shop, lamplit". Pass `""` where the words beside it say so. Required. */
  label: string;
  /** What it stands on: the look's own colour (the default), `"none"` to show the page through, or `#rrggbb`. */
  ground?: "look" | "none" | `#${string}`;
  /** The server's picture of the same look, shown until it is drawn and kept where nothing can be. */
  still?: string;
  /** The shape of the box. Default 1. */
  aspect?: number | `${number}/${number}`;
  className?: string;
};

/** A `LookPictures` scene in one look: a picture, not a view to turn. It is drawn as it comes near the screen. */
export function LookPicture({ look, label, ground = "look", still, aspect = 1, className }: LookPictureProps) {
  const shared = React.useContext(Shared);
  if (!shared) throw new Error("LookPicture goes inside LookPictures.");
  const { queue, camera, failed } = shared;
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const [box, setBox] = React.useState<HTMLElement | null>(null);
  const near = useInView({ rootMargin: "200px", unsupported: true });
  // Which look the canvas holds, and whether the one asked for could not be drawn.
  const [state, setState] = React.useState<{ look: string; good: boolean } | null>(null);
  const [size, setSize] = React.useState("");

  React.useEffect(() => {
    if (!box || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => setSize(`${box.clientWidth} ${box.clientHeight}`));
    watch.observe(box);
    return () => watch.disconnect();
  }, [box]);

  // One object for as long as it is on screen, so that a change keeps its place in the queue.
  const picture = React.useRef<Picture | null>(null);
  React.useEffect(() => {
    if (!queue || !near.inView || !canvas.current) return;
    const onDrawn = (of: string, good: boolean) => setState({ look: of, good });
    const it: Picture = { canvas: canvas.current, look: "", ground: "look", onDrawn };
    picture.current = it;
    return () => {
      queue.remove(it);
      picture.current = null;
    };
  }, [queue, near.inView]);
  React.useEffect(() => {
    if (!queue || !picture.current) return;
    queue.camera = camera;
    Object.assign(picture.current, { look, ground });
    queue.add(picture.current);
  }, [queue, near.inView, look, ground, camera, size]);

  const mine = state?.look === look ? state : null;
  const missing = failed || mine?.good === false;
  return (
    <div
      ref={(el) => {
        near.ref(el);
        setBox(el);
      }}
      role={label ? "img" : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      data-visual-wait={mine || missing || !near.inView ? undefined : ""}
      className={cn("relative min-w-0 overflow-hidden rounded-surface bg-surface-sunken", className)}
      style={{ aspectRatio: aspect }}
    >
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      {!mine?.good && (
        <div className="absolute inset-0 grid place-items-center bg-surface-sunken">
          {still ? (
            <img src={still} alt="" loading="lazy" className="size-full object-contain" />
          ) : missing ? (
            <span className="type-caption text-muted-foreground">No picture</span>
          ) : (
            <Skeleton className="size-full" />
          )}
        </div>
      )}
    </div>
  );
}
