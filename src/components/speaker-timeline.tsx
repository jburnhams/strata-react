import * as React from "react";
import { Pencil } from "lucide-react";
import { cn } from "../lib/utils";
import {
  UNCLEAR,
  assignTurns,
  copyTurns,
  mergeWithNext,
  newVoiceName,
  removeTurns,
  renameVoice,
  setEdge,
  splitTurn,
  turnsAt,
  voicesOf,
  type SpeakerTurn,
  type TurnEdit,
} from "../lib/speaker-turns";
import { Button, IconButton } from "./button";
import { Field, Input } from "./field";
import { KeysLegend, useHotkeys, type Shortcut } from "./hotkeys";
import { Popover } from "./popover";
import { Timeline, type TimelineChange, type TimelineItem, type TimelineLane } from "./timeline";

// Who spoke when, corrected by a person (strata-reels: a model's diarization of a home video, judged and fixed with the
// picture beside it; strata-voice's recordings of several people next). It is `Timeline`, not a timeline of its own:
// checked in `timeline.tsx`, a lane per voice makes "give this turn to Tom" the move Timeline already has (Ctrl+Up/Down,
// or a drag to another lane), and its trims, keyboard model, announcements, current-time slider and windowed rendering
// are what a turn needs. What it adds is the speaker's work on top, each edit a pure function in `lib/speaker-turns`:
//
// - **The person's turns are lanes, one per voice**, in order of first speech, then a lane for what nobody could make
//   out (kept, not scored: strata-python's `speakers` leaves it out of the agreement). The digit keys give the chosen
//   turns to the voice in that place, `n` to a new voice, `u` to the unclear lane; a voice is renamed from its lane's
//   header, and renaming one to another's name joins them.
// - **Other answers are read-only lanes below** (`references`: each model's answer, named blind as A, B, C when the app
//   wants the person not to know which is which). A turn there cannot be moved (the refusal says why and what to do);
//   `c` copies the chosen ones into the person's lanes. Each answer is one lane, its voices told apart by the item's
//   kind (a word and a colour stripe), since one lane per voice per answer would bury the person's own.
// - **Cuts at the playhead**: `s` splits the chosen turn (or the person's turn under the playhead) at the current time,
//   `[` and `]` move its start or end there, `m` joins it with that voice's next turn. Playing and seeking are the
//   app's (`position`, `onPositionChange`, its `MediaPlayer`): listening is how a person decides.
// - **The component draws and the app decides**, as Timeline does: every edit is reported as the new list and its name
//   (`onChange({ turns, step })`, "Split Mum at 0:12"), so the app's `useHistory` undoes it by name and its autosave
//   keeps it; the turns are never held here.

export type SpeakerReference = {
  /** Stable id (a model's key). */
  id: string;
  /** The lane's name: the model's, or a blind letter. */
  label: string;
  turns: readonly SpeakerTurn[];
};

export type SpeakerTimelineProps = {
  /** Names the timeline: "Who speaks, 10:50 to 20:50". */
  label: string;
  /** The person's turns. */
  turns: readonly SpeakerTurn[];
  /** An edit: the new turns and its name. Apply it (and push it to `useHistory`). */
  onChange: (edit: NonNullable<TurnEdit>) => void;
  /** Other answers, drawn read-only under the person's lanes. */
  references?: readonly SpeakerReference[];
  /** The axis, in seconds of the media. */
  from?: number;
  to: number;
  /** Pixels per second. */
  zoom: number;
  onZoomChange?: (zoom: number) => void;
  /** The playhead: the media's current time. Splits and edges are made here. */
  position: number;
  onPositionChange: (time: number) => void;
  /** Scroll to keep the playhead in view while it plays. */
  follow?: boolean;
  /** The turns chosen, controlled (an app that plays the chosen turn). Uncontrolled otherwise. */
  selectedIds?: ReadonlySet<string>;
  onSelect?: (ids: string[]) => void;
  /** The lane of what nobody could make out. Default "Unclear". */
  unclearLabel?: string;
  /** Show the legend of the keys. Default true. */
  legend?: boolean;
  formatTime?: (t: number) => string;
  className?: string;
};

// Timeline's ids for lanes and items, in namespaces of their own: a voice's name and a turn's id are the app's (any
// string, "ref:Tom" too), so a reference is told apart by its namespace, never by what the app's strings start with.
const voiceLane = (name: string) => `v:${name}`;
const UNCLEAR_LANE = "u";
const refLane = (ref: string) => `r:${ref}`;
const ownItem = (turn: string) => `t:${turn}`;
const refItem = (ref: string, turn: string) => `r:${ref.length}:${ref}:${turn}`;
const isOwnItem = (id: string) => id.startsWith("t:");
const turnOf = (id: string) => id.slice(2);
const laneOf = (speaker: string) => (speaker === UNCLEAR ? UNCLEAR_LANE : voiceLane(speaker));
const speakerOf = (lane: string) => (lane === UNCLEAR_LANE ? UNCLEAR : lane.startsWith("v:") ? lane.slice(2) : null);
// m:ss on the ruler's whole seconds, and tenths where a cut or an edge falls between them ("Split Mum at 0:12.4").
const defaultFormat = (t: number) => {
  const s = Math.max(0, Math.round(t * 10) / 10);
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${m}:${Number.isInteger(sec) ? String(sec).padStart(2, "0") : sec.toFixed(1).padStart(4, "0")}`;
};

/** Correct who spoke when: the person's turns as a lane per voice, other answers read-only beneath, and keys to split at the playhead, give turns to a voice, join, mark unclear and copy. Reports each edit with its name; the app holds the turns. */
export function SpeakerTimeline({
  label,
  turns,
  onChange,
  references = [],
  from = 0,
  to,
  zoom,
  onZoomChange,
  position,
  onPositionChange,
  follow,
  selectedIds,
  onSelect,
  unclearLabel = "Unclear",
  legend = true,
  formatTime = defaultFormat,
  className,
}: SpeakerTimelineProps) {
  const region = React.useRef<HTMLDivElement>(null);
  // The selection the app sees is its own turn ids (and the references' items as Timeline names them, to copy); Timeline
  // sees its own ids, so the two are translated at this edge.
  const [ownSelection, setOwnSelection] = React.useState<ReadonlySet<string>>(new Set());
  const outside = selectedIds ?? ownSelection;
  const turnIds = new Set(turns.map((t) => t.id));
  const selected = new Set([...outside].map((id) => (turnIds.has(id) ? ownItem(id) : id)));
  const select = (ids: string[]) => {
    const out = ids.map((id) => (isOwnItem(id) ? turnOf(id) : id));
    if (!selectedIds) setOwnSelection(new Set(out));
    onSelect?.(out);
  };
  const voices = voicesOf(turns);
  // A turn given to another voice is drawn again in that voice's lane, so the focus it had is lost; put it back once the
  // app has applied the edit, so the next key (another digit, `u`, Delete) still reaches it.
  const refocus = React.useRef<string | null>(null);
  React.useEffect(() => {
    const id = refocus.current;
    refocus.current = null;
    if (id) region.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(ownItem(id))}"]`)?.focus();
  }, [turns]);
  const apply = (edit: TurnEdit, focus?: string | null) => {
    if (!edit) return;
    refocus.current = focus ?? null;
    onChange(edit);
  };

  const [renaming, setRenaming] = React.useState<string | null>(null);
  const [name, setName] = React.useState("");
  const rename = (from: string) => {
    apply(renameVoice(turns, from, name));
    setRenaming(null);
  };
  const lanes: TimelineLane[] = [
    ...voices.map((v, i) => ({
      id: voiceLane(v),
      label: v,
      header: (
        <span className="flex items-center gap-1">
          {i < 9 && (
            <kbd aria-hidden className="type-caption text-muted-foreground">
              {i + 1}
            </kbd>
          )}
          <Popover
            label={`Rename ${v}`}
            size="sm"
            open={renaming === v}
            onOpenChange={(open) => {
              setRenaming(open ? v : null);
              setName(v);
            }}
            trigger={<IconButton icon={Pencil} size="sm" label={`Rename ${v}`} />}
          >
            <form
              className="grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                rename(v);
              }}
            >
              <Field label="Name" hint="A name already in use joins the two voices.">
                <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
              </Field>
              <Button type="submit">Rename</Button>
            </form>
          </Popover>
        </span>
      ),
    })),
    { id: UNCLEAR_LANE, label: unclearLabel },
    ...references.map((r) => ({ id: refLane(r.id), label: r.label })),
  ];
  const items: TimelineItem[] = [
    ...turns.map((t) => ({
      id: ownItem(t.id),
      lane: laneOf(t.speaker),
      start: t.start,
      length: t.end - t.start,
      label: t.speaker === UNCLEAR ? unclearLabel : t.speaker,
    })),
    ...references.flatMap((r) =>
      r.turns.map((t) => ({
        id: refItem(r.id, t.id),
        lane: refLane(r.id),
        start: t.start,
        length: t.end - t.start,
        label: `${r.label}: ${t.speaker}`,
        kind: t.speaker,
      })),
    ),
  ];
  const own = (ids: Iterable<string>) => [...ids].filter(isOwnItem).map(turnOf);
  const refTurns = new Map(references.flatMap((r) => r.turns.map((t) => [refItem(r.id, t.id), t] as const)));
  const fromRefs = (ids: Iterable<string>) => [...ids].flatMap((id) => refTurns.get(id) ?? []);
  const readOnly = "Another answer is read-only: choose its turns and press C to copy them into the voices above.";
  const validate = (item: string, next: TimelineChange) =>
    !isOwnItem(item) || speakerOf(next.lane) === null ? readOnly : null;
  const onItemChange = (item: string, next: TimelineChange) => {
    const id = turnOf(item);
    const t = turns.find((x) => x.id === id);
    const to = speakerOf(next.lane);
    if (!isOwnItem(item) || !t || to === null) return;
    if (to !== t.speaker) {
      const moved = turns.map((x) => (x.id === id ? { ...x, start: next.start, end: next.start + next.length } : x));
      return apply(assignTurns(moved, [id], to), id);
    }
    const end = next.start + next.length;
    const what = t.speaker === UNCLEAR ? unclearLabel : `${t.speaker}'s turn`;
    onChange({
      turns: turns.map((x) => (x.id === id ? { ...x, start: next.start, end } : x)).sort((a, b) => a.start - b.start),
      step: next.length === t.end - t.start ? `Moved ${what} to ${formatTime(next.start)}` : `Trimmed ${what}`,
    });
  };

  const chosen = own(selected);
  const one = chosen.length === 1 ? chosen[0] : null;
  // The chosen turn that has the focus keeps it when the turns go to another voice (its element is drawn again in the
  // new lane), so the next key still reaches it: with one chosen, that one; with several, the one the person is on.
  const focused = () => {
    const at = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-item]")?.dataset.item;
    return at && isOwnItem(at) && chosen.includes(turnOf(at)) ? turnOf(at) : one;
  };
  const atPlayhead = turnsAt(turns, position)[0]?.id ?? null;
  const shortcuts: Shortcut[] = [
    {
      keys: ["s"],
      label: "Split at the playhead",
      run: () => apply(splitTurn(turns, one ?? atPlayhead ?? "", position, formatTime)),
    },
    ...voices.slice(0, 9).map((v, i) => ({
      keys: [String(i + 1)],
      label: `Give to ${v}`,
      id: `voice-${i + 1}`,
      run: () => apply(assignTurns(turns, chosen, v), focused()),
      disabled: !chosen.length,
    })),
    {
      keys: ["n"],
      label: "Give to a new voice",
      run: () => apply(assignTurns(turns, chosen, newVoiceName(turns)), focused()),
      disabled: !chosen.length,
    },
    {
      keys: ["u"],
      label: `Mark ${unclearLabel.toLowerCase()}`,
      run: () => apply(assignTurns(turns, chosen, UNCLEAR), focused()),
      disabled: !chosen.length,
    },
    {
      keys: ["m"],
      label: "Join with the voice's next turn",
      run: () => one && apply(mergeWithNext(turns, one)),
      disabled: !one,
    },
    {
      keys: ["["],
      label: "Start at the playhead",
      run: () => one && apply(setEdge(turns, one, "start", position, formatTime)),
      disabled: !one,
    },
    {
      keys: ["]"],
      label: "End at the playhead",
      run: () => one && apply(setEdge(turns, one, "end", position, formatTime)),
      disabled: !one,
    },
    {
      keys: ["c"],
      label: "Copy into the voices",
      run: () => apply(copyTurns(turns, fromRefs(selected))),
      disabled: !fromRefs(selected).length,
    },
  ];
  useHotkeys(shortcuts, { within: region });

  return (
    <div ref={region} className={cn("grid min-w-0 gap-2", className)}>
      <Timeline
        label={label}
        lanes={lanes}
        items={items}
        from={from}
        to={to}
        zoom={zoom}
        onZoomChange={onZoomChange}
        position={position}
        onPositionChange={onPositionChange}
        follow={follow}
        selectedIds={selected}
        onSelect={select}
        onItemChange={onItemChange}
        onDelete={(ids) => apply(removeTurns(turns, own(ids)))}
        validate={validate}
        step={0.1}
        minLength={0.1}
        snap={false}
        formatTime={formatTime}
      />
      {legend && <KeysLegend shortcuts={shortcuts} />}
    </div>
  );
}
