import * as React from "react";

// Reading a set of tiles aloud one at a time, each lit while it is said (Flashtap's owner, 2026-11-29: day and month
// names on tiles, for a learner who cannot read them yet: "once at the start in turn highlighting as spoken"). The
// grids draw the tile being read (`reading` on ChoiceGrid and PlaceBoard); this hook decides which one it is.
//
// - The app says each one (`say(key, done)`), so it can use its recordings or the browser's voice (`speak`'s
//   `onEnd` is the `done`); the hook only moves on when the one before has been said, with a short gap between.
// - Once per set of tiles: `start` after the prompt has been said, and `stop` as soon as the learner does anything
//   (a tap, a hover that says a tile), after which `start` does nothing until the keys change. A tap cuts the speech
//   off, and a cut-off prompt or tile still calls its `done`: without the once, that would start the reading again
//   over the tap's own words.
// - A `done` from a tile that is no longer being read (stopped, or a new set) is ignored.
// Not a React Aria part: there is none for speech.

/** Options for `useReadAloud`. */
export type ReadAloudOptions = {
  /** The tiles to read, in the order they are read (a grid's order, top left first). A new set reads again. */
  keys: readonly string[];
  /** Say one tile, calling `done` once it has been said (or was cut off). Return false if it cannot be said: the reading stops. */
  say: (key: string, done: () => void) => boolean;
  /** Pause between one tile and the next, in ms; default 300. */
  gapMs?: number;
};

/** What `useReadAloud` returns. */
export type ReadAloud = {
  /** The tile being read now, or null: pass it to the grid's `reading`. */
  reading: string | null;
  /** Read the tiles from the first. Does nothing once they have been read or stopped, until the keys change. */
  start: () => void;
  /** Stop reading, for good for this set of tiles. */
  stop: () => void;
};

const SEP = "\u0000";

/** Reads a grid's tiles aloud once, one at a time, and says which is being read so the grid can light it. */
export function useReadAloud({ keys, say, gapMs = 300 }: ReadAloudOptions): ReadAloud {
  const [reading, setReading] = React.useState<string | null>(null);
  const setKey = keys.join(SEP); // by value: a new array each render is the same set
  const run = React.useRef({ token: 0, spent: false, timer: undefined as ReturnType<typeof setTimeout> | undefined });
  const latest = React.useRef({ keys, say, gapMs });
  latest.current = { keys, say, gapMs };

  const stop = React.useCallback(() => {
    const r = run.current;
    r.token += 1;
    r.spent = true;
    clearTimeout(r.timer);
    setReading(null);
  }, []);

  // A new set of tiles can be read again; the old one's reading ends.
  React.useEffect(() => {
    const r = run.current;
    r.spent = false;
    return () => {
      r.token += 1;
      clearTimeout(r.timer);
      setReading(null);
    };
  }, [setKey]);

  const start = React.useCallback(() => {
    const r = run.current;
    if (r.spent) return;
    r.spent = true;
    const token = ++r.token;
    const from = (i: number) => {
      if (token !== r.token) return;
      const key = latest.current.keys[i];
      if (key === undefined) {
        setReading(null);
        return;
      }
      setReading(key);
      let said = false;
      const done = () => {
        if (said || token !== r.token) return;
        said = true;
        r.timer = setTimeout(() => from(i + 1), latest.current.gapMs);
      };
      if (!latest.current.say(key, done)) {
        r.token += 1;
        setReading(null);
      }
    };
    from(0);
  }, []);

  return { reading, start, stop };
}
