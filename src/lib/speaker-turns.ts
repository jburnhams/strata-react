// Who spoke when, as an app edits it: turns of named voices on a time axis (strata-react issue: a person corrects a
// diarization model's answer on a home video in strata-reels; strata-voice's recordings of several people next). The
// server side is strata-python's `speakers` (turns, Audacity labels, the agreement score); these are the edits a
// person makes, as pure functions so `SpeakerTimeline`, an app's own keys and its tests share one definition, and an
// app's `useHistory` gets each edit's new list and its name.
//
// Every function returns a new list (never changes the one given) in time order, and a name for the step in the
// person's words ("Split Mum at 0:12"), so undo says what it undoes. Ids are the app's; a turn made here (the second
// half of a split, a copy) gets one from `freshId`, unique in the list.

/** One turn: `speaker` is a voice's name (a model's S1, or a person's "Mum"); `UNCLEAR` marks what nobody could make out. */
export type SpeakerTurn = { id: string; start: number; end: number; speaker: string };

/** The speaker of a stretch nobody could make out: kept, not scored (strata-python `speakers.UNCLEAR`). */
export const UNCLEAR = "?";

/** An edit's result: the new turns and the step's name. `null` when there was nothing to do (no turn under the time). */
export type TurnEdit = { turns: SpeakerTurn[]; step: string } | null;

const byTime = (a: SpeakerTurn, b: SpeakerTurn) => a.start - b.start || a.end - b.end || a.id.localeCompare(b.id);
const sorted = (turns: SpeakerTurn[]) => [...turns].sort(byTime);
const nameOf = (speaker: string) => (speaker === UNCLEAR ? "unclear" : speaker);

/** An id not yet in `turns`: `base`, else `base-2`, `base-3`… */
export function freshId(turns: readonly SpeakerTurn[], base: string): string {
  const taken = new Set(turns.map((t) => t.id));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** The voices in order of first speech (the unclear stretches last), as a person reads down the lanes. */
export function voicesOf(turns: readonly SpeakerTurn[]): string[] {
  const first = new Map<string, number>();
  for (const t of turns)
    if (t.speaker !== UNCLEAR) first.set(t.speaker, Math.min(first.get(t.speaker) ?? Infinity, t.start));
  return [...first.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([s]) => s);
}

/** A name for a new voice that is not taken: "Voice 3" when two are named. */
export function newVoiceName(turns: readonly SpeakerTurn[], word = "Voice"): string {
  const taken = new Set(turns.map((t) => t.speaker));
  let n = voicesOf(turns).length + 1;
  while (taken.has(`${word} ${n}`)) n++;
  return `${word} ${n}`;
}

/** The turns that cover `time` (a turn holds its start, not its end), latest start first. */
export function turnsAt(turns: readonly SpeakerTurn[], time: number): SpeakerTurn[] {
  return turns.filter((t) => t.start <= time && time < t.end).sort((a, b) => b.start - a.start);
}

/** Cut the turn in two at `time`; the second half gets a fresh id. Nothing to do when `time` is not inside it. */
export function splitTurn(
  turns: readonly SpeakerTurn[],
  id: string,
  time: number,
  format: (t: number) => string,
): TurnEdit {
  const t = turns.find((x) => x.id === id);
  if (!t || time <= t.start || time >= t.end) return null;
  const rest = { ...t, id: freshId(turns, `${t.id}b`), start: time };
  return {
    turns: sorted(turns.flatMap((x) => (x.id === id ? [{ ...x, end: time }, rest] : [x]))),
    step: `Split ${nameOf(t.speaker)} at ${format(time)}`,
  };
}

/** Give the turns to `speaker` (an existing voice, a new one, or `UNCLEAR`). */
export function assignTurns(turns: readonly SpeakerTurn[], ids: readonly string[], speaker: string): TurnEdit {
  const chosen = new Set(ids);
  const moving = turns.filter((t) => chosen.has(t.id) && t.speaker !== speaker);
  if (!moving.length) return null;
  const what = moving.length === 1 ? "turn" : `${moving.length} turns`;
  return {
    turns: sorted(turns.map((t) => (chosen.has(t.id) ? { ...t, speaker } : t))),
    step: speaker === UNCLEAR ? `Marked ${what} unclear` : `Gave ${what} to ${speaker}`,
  };
}

/** Join the turn with the next turn of the same voice: one turn from the first's start to the later end. */
export function mergeWithNext(turns: readonly SpeakerTurn[], id: string): TurnEdit {
  const t = turns.find((x) => x.id === id);
  if (!t) return null;
  const next = sorted(turns.filter((x) => x.speaker === t.speaker && x.id !== id && x.start >= t.start))[0];
  if (!next) return null;
  return {
    turns: sorted(
      turns.filter((x) => x.id !== next.id).map((x) => (x.id === id ? { ...x, end: Math.max(x.end, next.end) } : x)),
    ),
    step: `Joined two turns of ${nameOf(t.speaker)}`,
  };
}

/** Move the turn's start or end to `time`; refused (null) where it would leave the turn with no length. */
export function setEdge(
  turns: readonly SpeakerTurn[],
  id: string,
  edge: "start" | "end",
  time: number,
  format: (t: number) => string,
): TurnEdit {
  const t = turns.find((x) => x.id === id);
  if (!t || (edge === "start" ? time >= t.end : time <= t.start) || t[edge] === time) return null;
  return {
    turns: sorted(turns.map((x) => (x.id === id ? { ...x, [edge]: time } : x))),
    step: `${nameOf(t.speaker)}'s turn ${edge === "start" ? "starts" : "ends"} at ${format(time)}`,
  };
}

/** Rename a voice in every turn; joining two voices is renaming one to the other's name. */
export function renameVoice(turns: readonly SpeakerTurn[], from: string, to: string): TurnEdit {
  const name = to.trim();
  if (!name || name === from || !turns.some((t) => t.speaker === from)) return null;
  const joined = turns.some((t) => t.speaker === name);
  return {
    turns: sorted(turns.map((t) => (t.speaker === from ? { ...t, speaker: name } : t))),
    step: joined ? `Joined ${from} into ${name}` : `Renamed ${from} to ${name}`,
  };
}

/** Take the turns out. */
export function removeTurns(turns: readonly SpeakerTurn[], ids: readonly string[]): TurnEdit {
  const gone = new Set(ids);
  const n = turns.filter((t) => gone.has(t.id)).length;
  if (!n) return null;
  return { turns: turns.filter((t) => !gone.has(t.id)), step: n === 1 ? "Removed a turn" : `Removed ${n} turns` };
}

/** Add copies of other turns (another answer's) under `speaker`, or under their own speaker's name when none is given. */
export function copyTurns(turns: readonly SpeakerTurn[], from: readonly SpeakerTurn[], speaker?: string): TurnEdit {
  if (!from.length) return null;
  const out = [...turns];
  for (const t of from) out.push({ ...t, id: freshId(out, `${t.id}c`), speaker: speaker ?? t.speaker });
  return { turns: sorted(out), step: from.length === 1 ? "Copied a turn" : `Copied ${from.length} turns` };
}
