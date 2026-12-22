import type { Drawing, Stroke } from "./drawing";

// The raw record of how something was drawn, shared by every pen activity (tracing, colouring, letters,
// recognition). Unlike a `Drawing` or a canvas response, which keep what is needed to show or mark the
// result, this keeps what the device said: every coalesced sample with its pressure and tilt, contacts that
// were cancelled, and undo, redo, clear and rubbing out as events. Nothing is thinned, clamped or made up,
// so a later scorer or model can be run again over old attempts. `strata_python.ink_recording` reads the
// same format; change both together. Pure, no DOM.

/** One sample: x, y in sheet units, milliseconds since the stroke began, pressure 0 to 1 and tilt in degrees, each `null` where the device has none. */
export type InkSample = readonly [
  x: number,
  y: number,
  dt: number,
  pressure: number | null,
  tiltX: number | null,
  tiltY: number | null,
];

/** One contact, from touching down to lifting (`up`) or being taken away (`cancel`: a palm, a lost pointer; not ink). */
export type InkContact = {
  type: "stroke";
  pointer: "pen" | "touch" | "mouse";
  /** `erase` rubbed out whole lines; what went is its own `erase` event. A rubber that paints is `draw` in the paper's colour. */
  tool: "draw" | "erase";
  /** The line's colour and width as drawn. */
  ink: string;
  width: number;
  end: "up" | "cancel";
  samples: readonly InkSample[];
};

/** Something done to the sheet. `t` is milliseconds since `startedAt`. */
export type InkEvent = { seq: number; t: number } & (
  | InkContact
  | { type: "undo" }
  | { type: "redo" }
  | { type: "clear" }
  | { type: "erase"; targets: readonly number[] }
  | { type: "fill"; object: string; ink: string }
  | { type: "stamp"; kind: string; place: readonly [number, number] }
);

/** An event before it has its place in the recording; `at` is when it happened, in epoch milliseconds (now). */
export type NewInkEvent = InkEvent extends infer E
  ? E extends InkEvent
    ? Omit<E, "seq" | "t"> & { at?: number }
    : never
  : never;

/** A whole recording. */
export type InkRecording = {
  format: "strata.ink";
  version: 1;
  /** The coordinate space of the samples. */
  sheet: { width: number; height: number };
  /** The screen it was drawn on: device pixels per CSS pixel, and sheet units per CSS pixel. */
  device: { dpr: number; unitsPerPx: number };
  startedAt: number;
  events: readonly InkEvent[];
};

/** Collects a recording while something is drawn. */
export type InkRecorder = {
  /** Adds an event and returns its `seq`. */
  add(event: NewInkEvent): number;
  /** Marks a contact the sheet would not take (it was full), so it is not replayed as ink. */
  refuse(seq: number): void;
  /** What the sheet is, told by the surface drawn on. */
  measure(sheet: InkRecording["sheet"], unitsPerPx: number): void;
  /** The recording so far. */
  take(): InkRecording;
  /** Forgets everything, for a new attempt. */
  reset(): void;
};

/** A recorder; give it to `SketchPad` or `PenCanvas` as `recorder`. */
export function createInkRecorder(sheet = { width: 1000, height: 700 }): InkRecorder {
  let events: InkEvent[] = [];
  let startedAt = Date.now();
  let size = sheet;
  let scale = 1;
  return {
    add({ at = Date.now(), ...event }) {
      const seq = events.length + 1;
      events.push({ ...event, seq, t: Math.max(0, Math.round(at - startedAt)) } as InkEvent);
      return seq;
    },
    refuse(seq) {
      events = events.map((e) => (e.seq === seq && e.type === "stroke" ? { ...e, end: "cancel" } : e));
    },
    measure(next, unitsPerPx) {
      size = next;
      scale = unitsPerPx;
    },
    take: () => ({
      format: "strata.ink",
      version: 1,
      sheet: size,
      device: { dpr: (typeof window !== "undefined" && window.devicePixelRatio) || 1, unitsPerPx: scale },
      startedAt,
      events: [...events],
    }),
    reset() {
      events = [];
      startedAt = Date.now();
    },
  };
}

type Placed = Extract<InkEvent, { type: "stroke" }>;

/** How long a contact lasted. */
const lasted = (e: InkEvent) => (e.type === "stroke" ? (e.samples.at(-1)?.[2] ?? 0) : 0);

/**
 * The contacts that are ink on the sheet after every event up to `ms` into the recording (all of it by
 * default); a contact still being drawn then is cut off there.
 */
export function replayInk(recording: InkRecording, ms = Infinity): Placed[] {
  type Change = { add: Placed[]; remove: Placed[] };
  const live = new Map<number, Placed>();
  const done: Change[] = [];
  let undone: Change[] = [];
  const apply = ({ add, remove }: Change) => {
    for (const e of remove) live.delete(e.seq);
    for (const e of add) live.set(e.seq, e);
  };
  const revert = ({ add, remove }: Change) => apply({ add: remove, remove: add });
  const act = (change: Change) => {
    apply(change);
    done.push(change);
    undone = [];
  };
  for (const e of recording.events) {
    // A contact is added when it ends, so it began its own length earlier.
    const began = e.t - lasted(e);
    if (began > ms) continue;
    if (e.type === "stroke") {
      if (e.tool !== "draw" || e.end !== "up") continue;
      const samples = e.t > ms ? e.samples.filter((s, i) => i === 0 || began + s[2] <= ms) : e.samples;
      act({ add: [{ ...e, samples }], remove: [] });
    } else if (e.type === "erase") act({ add: [], remove: e.targets.flatMap((seq) => live.get(seq) ?? []) });
    else if (e.type === "clear") act({ add: [], remove: [...live.values()] });
    else if (e.type === "undo") {
      const last = done.pop();
      if (last) {
        revert(last);
        undone.push(last);
      }
    } else if (e.type === "redo") {
      const next = undone.pop();
      if (next) {
        apply(next);
        done.push(next);
      }
    } else act({ add: [], remove: [] });
  }
  return [...live.values()].sort((a, b) => a.seq - b.seq);
}

/** How long a recording takes to play. */
export const inkDuration = (recording: InkRecording) => recording.events.reduce((n, e) => Math.max(n, e.t), 0);

/**
 * The recording with the waits between events cut to at most `pause` milliseconds, for watching it back.
 * Times within a contact are as drawn.
 */
export function paceInk(recording: InkRecording, pause = 300): InkRecording {
  let was = 0;
  let now = 0;
  const events = recording.events.map((e) => {
    const length = lasted(e);
    now += Math.min(pause, Math.max(0, e.t - length - was)) + length;
    was = e.t;
    return { ...e, t: now };
  });
  return { ...recording, events };
}

/** The ink on the sheet at `ms` as drawing strokes, oldest first, for any surface or reader that takes `Stroke`s. */
export function inkStrokes(recording: InkRecording, ms?: number): Stroke[] {
  return replayInk(recording, ms).map((e) => ({
    id: String(e.seq),
    brush: { kind: "marker", colour: e.ink, width: e.width, opacity: 1, hardness: 1, nib: "round", pressure: false },
    points: e.samples.map(([x, y, dt, p]) => [x, y, p ?? 0.5, dt] as const),
    at: recording.startedAt + e.t - lasted(e),
  }));
}

/** The sheet at `ms` as a `Drawing`. */
export function inkDrawing(recording: InkRecording, ms?: number): Drawing {
  return { ...recording.sheet, strokes: inkStrokes(recording, ms) };
}
