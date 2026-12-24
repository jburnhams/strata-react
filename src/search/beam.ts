// Beam search with an archive of the best state per cell (the idea Go-Explore shares): width bounds the work per depth,
// the archive stops the search spending it on many ways of reaching the same place, and the trace keeps every option
// that was weighed so a UI can say afterwards why the path went where it did.

/** What became of an option: expanded next, or left out because its cell already had as good a state, or for width. */
export type BeamOutcome = "kept" | "cell" | "width";

/** One state the search scored. */
export interface BeamOption<S> {
  /** Unique within the search. */
  id: number;
  /** The option it was expanded from; `null` for a start. */
  parent: number | null;
  state: S;
  /** Higher is better. */
  score: number;
  outcome: BeamOutcome;
}

/** The options weighed at one depth, best first. Depth 0 is the starts. */
export interface BeamDepth<S> {
  depth: number;
  options: BeamOption<S>[];
}

/** What {@link beamSearch} found. */
export interface BeamResult<S> {
  /** The highest-scoring state kept at any depth (the shallowest on a tie). */
  best: BeamOption<S>;
  /** From a start to `best`. */
  path: BeamOption<S>[];
  trace: BeamDepth<S>[];
}

/** How {@link beamSearch} scores: one state at a time, or a whole depth at once. */
export type BeamScoring<S> =
  | {
      /** Higher is better. */
      score: (state: S) => number | Promise<number>;
      evaluate?: never;
    }
  | {
      /** Scores a whole depth in one call, in order, so the caller can share it between workers. Higher is better. */
      evaluate: (states: S[], depth: number) => readonly number[] | Promise<readonly number[]>;
      score?: never;
    };

/** What {@link beamSearch} searches. */
export type BeamOptions<S> = BeamScoring<S> & {
  start: readonly S[];
  /** The states that follow one; none for a state that ends its line. */
  expand: (state: S, depth: number) => readonly S[] | Promise<readonly S[]>;
  /** States kept at each depth. */
  width: number;
  /** Expansions from a start, at most. */
  maxDepth: number;
  /**
   * States with the same key count as the same place: only one is kept per cell at a depth, and a later depth keeps one
   * only if it scores higher than every state kept there before.
   */
  cell?: (state: S) => string | number;
};

/**
 * Searches forward from `start`, keeping the `width` best states at each depth, until `maxDepth` or nothing is left to
 * expand. Scores are maximised. Deterministic when `expand` and the scoring are: ties keep expansion order.
 */
export async function beamSearch<S>(options: BeamOptions<S>): Promise<BeamResult<S>> {
  const { start, expand, width, maxDepth, cell } = options;
  if (!start.length) throw new RangeError("beamSearch needs at least one start state");
  if (!(width >= 1)) throw new RangeError("width must be at least 1");
  const byId: BeamOption<S>[] = [];
  const archive = new Map<string | number, number>();
  const trace: BeamDepth<S>[] = [];
  let best: BeamOption<S> | undefined;

  const scoreAll = async (states: S[], depth: number): Promise<readonly number[]> => {
    const scores = options.evaluate
      ? await options.evaluate(states, depth)
      : await Promise.all(states.map(async (state) => options.score(state)));
    if (scores.length !== states.length) throw new Error(`${scores.length} scores for ${states.length} states`);
    if (scores.some(Number.isNaN)) throw new Error("a score is NaN");
    return scores;
  };

  let next: { state: S; parent: number | null }[] = start.map((state) => ({ state, parent: null }));
  for (let depth = 0; next.length; depth++) {
    const scores = await scoreAll(
      next.map((c) => c.state),
      depth,
    );
    const scored = next.map(({ state, parent }, i): BeamOption<S> => {
      const option: BeamOption<S> = { id: byId.length, parent, state, score: scores[i]!, outcome: "width" };
      byId.push(option);
      return option;
    });
    scored.sort((a, b) => (a.score === b.score ? 0 : b.score > a.score ? 1 : -1));
    const kept: BeamOption<S>[] = [];
    for (const option of scored) {
      const key = cell?.(option.state);
      const held = key === undefined ? undefined : archive.get(key);
      if (held !== undefined && option.score <= held) option.outcome = "cell";
      else if (kept.length < width) {
        option.outcome = "kept";
        kept.push(option);
        if (key !== undefined) archive.set(key, option.score);
        if (!best || option.score > best.score) best = option;
      }
    }
    trace.push({ depth, options: scored });
    if (depth >= maxDepth) break;
    const children = await Promise.all(kept.map((o) => expand(o.state, depth)));
    next = children.flatMap((states, i) => states.map((state) => ({ state, parent: kept[i]!.id })));
  }

  const path: BeamOption<S>[] = [];
  for (let at: BeamOption<S> | undefined = best; at; at = at.parent === null ? undefined : byId[at.parent]) {
    path.unshift(at);
  }
  return { best: best!, path, trace };
}
