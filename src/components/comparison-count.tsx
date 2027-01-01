import { Button as AriaButton } from "react-aria-components";
import { sceneFromGroups, type SceneColour, type SceneData } from "../lib/scene";
import { isFinal, isUnjudged } from "../lib/verdict";
import { Act, Chip, NumberKeys, toggled } from "./answer-chips";
import { PairUp, WideSign } from "./comparison-feedback";
import { TAP_STROKE } from "./order-slots";
import { usePickPlace } from "./use-pick-place";
import { useWalk } from "./use-walk";
import { LengthBar } from "./length-bar";
import { MixedQuestion } from "./comparison-mixed";
import { PictureScene } from "./picture-scene";
import { MathText } from "./math-text";
import { QuestionFrame, type QuestionBoardProps } from "./question-frame";
import { useDraft } from "./use-draft";
import { X } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/utils";
import { StepMark } from "./step-mark";

// Counting and comparing drawn groups and lengths (`strata.maths.comparison_count@1`). Groups are `PictureScene`s so
// they can be counted and never print a number; sizes are `LengthBar`s on one scale, in a column or row so their
// starts line up. Groups are joined by dragging or two taps, and a set is made by dragging or tapping things into a
// box. Once judged it shows the counting: one by one, sides paired off, the start line, and each sign's wide opening.
// It reports what was chosen and never judges.

/** One thing or group in a comparison-count scene. */
export type ComparisonCountItem = {
  id: string;
  label: string;
  items: number | null;
  magnitude: { length?: number; width?: number; height?: number } | null;
  attributes: Readonly<Record<string, string>>;
};

/** `strata.maths.comparison_count@1` stimulus. */
export type ComparisonCountStimulus = {
  kind: "comparison_count";
  op: "count" | "total" | "compare" | "extreme" | "relative" | "possible" | "signs" | "make" | "match";
  scene: readonly ComparisonCountItem[];
  prompt: string;
  instruction: string;
  dimension: "count" | "length" | "width" | "height";
  /** `compare` asks which has more or fewer. */
  direction?: string | null;
  /** The two sides for `compare`, else the items asked about. */
  ids: readonly string[] | readonly (readonly string[])[];
  difference: boolean;
  signs: readonly string[];
  where?: Readonly<Record<string, string>> | null;
  target?: number | null;
  /** `make`: the answer is one of the pictured groups, not one built. */
  choose?: boolean;
  /** A mixed scene: things of several kinds drawn together, so sorting them is part of the question. */
  picture?: SceneData;
  /** Each thing can be tapped as it is counted. */
  mark?: boolean;
  /** The groups a mixed scene is asked to choose between. */
  groups?: readonly { id: string; label: string }[];
};

/** `strata.maths.comparison_count@1` response: which fields depends on `op`. */
export type ComparisonCountResponse = {
  n?: number;
  side?: "a" | "b" | "same";
  difference?: number;
  ids?: string[];
  possible?: boolean;
  signs?: string[][];
  pairs?: [string, string][];
  /** The things of a mixed scene tapped while counting; kept, not judged. */
  marks?: string[];
};

/** Props of `ComparisonCountBoard`. */
export type ComparisonCountBoardProps = QuestionBoardProps<ComparisonCountStimulus, ComparisonCountResponse> & {
  /** Where a picture is, for a mixed scene's things: asked for a thing's `art` name if it has one, else for its kind. */
  art?: (name: string) => string | undefined;
};

/** An answer picked from two or three words: the one thing to press, so it is the size of a choice tile's word and not
 * of a key among twenty. */
const ANSWER = "min-h-16 min-w-24 px-4 type-heading";

const COLOURS: readonly string[] = [
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
  "pink",
  "brown",
  "grey",
  "black",
  "white",
];

/** A group's picture, coloured when the item says so. */
/** What the number keys ask for: the difference, in the word the question uses. */
export const differenceLabel = (direction: string | null | undefined) =>
  direction === "more" ? "How many more" : direction === "fewer" ? "How many fewer" : "How many more or fewer";

function groupScene(item: ComparisonCountItem, beside: readonly ComparisonCountItem[] = []): SceneData {
  const scene = sceneFromGroups([{ kind: item.label, items: item.items ?? 0 }]);
  // Five to a row in a box half as wide as the general scene, so a thing in a narrow panel is big enough to count.
  const nodes = scene.nodes.map((n, i) => ({
    ...n,
    at: [52 + 99 * (i % 5), 52 + 99 * Math.floor(i / 5)] as [number, number],
    size: 88,
  }));
  // As tall as the fullest group beside it, so the boxes match and none is mostly empty.
  const most = Math.max(1, nodes.length, ...beside.map((i) => i.items ?? 0));
  const viewBox: [number, number] = [500, 4 + 99 * Math.ceil(most / 5)];
  const colour = item.attributes.colour;
  if (!colour || !COLOURS.includes(colour)) return { viewBox, nodes };
  return { viewBox, nodes: nodes.map((n) => ({ ...n, props: { ...n.props, colour: colour as SceneColour } })) };
}

function ItemPicture({
  item,
  beside,
  dimension,
  numbered,
  highlight,
}: {
  item: ComparisonCountItem;
  beside: readonly ComparisonCountItem[];
  dimension: string;
  numbered?: readonly string[];
  highlight?: readonly string[];
}) {
  const size = item.magnitude?.[dimension as "length"];
  if (dimension !== "count" && size !== undefined)
    return (
      <LengthBar length={size} max={100} upright={dimension === "height"} label={item.label} className="max-w-40" />
    );
  if (item.items === 0) return <p className="type-caption">No {item.label}</p>;
  return <PictureScene scene={groupScene(item, beside)} alt={item.label} numbered={numbered} highlight={highlight} />;
}

/** The ids of an item's pictures, as `sceneFromGroups` names them. */
const nodeIds = (item: ComparisonCountItem) => groupScene(item).nodes.map((n) => n.id);

/** Build a set: drag a thing into the box or tap it; tap or drag one out to take it back. */
function SetBuilder({
  item,
  count,
  disabled,
  onCount,
  numbered,
}: {
  item: ComparisonCountItem;
  count: number | undefined;
  disabled: boolean;
  onCount: (n: number) => void;
  numbered: number;
}) {
  const n = count ?? 0;
  const one = (
    <PictureScene
      alt={item.label}
      className="pointer-events-none w-12"
      scene={{
        viewBox: [100, 100],
        nodes: [{ id: "thing", type: "object", at: [50, 50], size: 84, props: { kind: item.label } }],
      }}
    />
  );
  const pp = usePickPlace({
    locked: disabled,
    start: TAP_STROKE,
    accepts: (source, target) => (source === "supply") === (target === "box"),
    onDrop: (_, target) => onCount(target === "box" ? Math.min(n + 1, 20) : Math.max(n - 1, 0)),
  });
  const box = pp.target("box");
  const tray = pp.target("tray");
  const supply = pp.source("supply");
  return (
    <div role="group" aria-label={`Make a set of ${item.label}`} className="grid w-full justify-items-center gap-2">
      <div
        ref={tray.ref}
        data-over={tray["data-over"]}
        className="rounded-surface border border-border p-2 data-[over]:ring-4 data-[over]:ring-primary"
      >
        <AriaButton
          {...supply}
          onClick={() => !pp.dragged() && onCount(Math.min(n + 1, 20))}
          isDisabled={disabled || n >= 20}
          aria-label={`Add a ${item.label}`}
          className="press grid cursor-pointer touch-none place-items-center rounded-control p-1"
        >
          {one}
        </AriaButton>
      </div>
      <div
        ref={box.ref}
        data-over={box["data-over"]}
        aria-label={`Your set: ${n}`}
        role="group"
        className="flex min-h-24 w-full max-w-md flex-wrap content-start justify-center gap-1 rounded-surface border-2 border-dashed border-foreground p-2 data-[over]:ring-4 data-[over]:ring-primary"
      >
        {Array.from({ length: n }, (_, i) => (
          <AriaButton
            key={i}
            {...pp.source(`in-${i}`)}
            onClick={() => !pp.dragged() && onCount(n - 1)}
            isDisabled={disabled}
            aria-label={`Take out ${item.label} ${i + 1}`}
            className="press relative cursor-pointer touch-none rounded-control"
          >
            {one}
            {i < numbered && <StepMark n={i + 1} current={i + 1 === numbered} />}
          </AriaButton>
        ))}
      </div>
      <Act disabled={disabled} onPress={() => onCount(0)}>
        None
      </Act>
    </div>
  );
}

/** Lines between the middles of joined groups. */
function JoinLines({
  root,
  pairs,
}: {
  root: React.RefObject<HTMLUListElement | null>;
  pairs: readonly (readonly [string, string])[];
}) {
  const [lines, setLines] = React.useState<{ x1: number; y1: number; x2: number; y2: number }[]>([]);
  React.useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      const middle = (id: string) => {
        const r = el.querySelector(`[data-join="${CSS.escape(id)}"]`)!.getBoundingClientRect();
        return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top] as const;
      };
      setLines(
        pairs.map(([a, b]) => {
          const [x1, y1] = middle(a);
          const [x2, y2] = middle(b);
          return { x1, y1, x2, y2 };
        }),
      );
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [root, pairs]);
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
      {lines.map((l, i) => (
        <line key={i} data-join-line {...l} strokeWidth={4} strokeLinecap="round" className="stroke-primary" />
      ))}
    </svg>
  );
}

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Counting question",
  className,
}: ComparisonCountBoardProps) {
  const [response, set] = useDraft<ComparisonCountResponse>(value, () => ({}), onChange);
  const [first, setFirst] = React.useState<string | null>(null);
  const off = disabled || isFinal(verdict);
  const { op, scene, dimension } = stimulus;
  const name = (id: string) => scene.find((i) => i.id === id)?.label ?? id;
  const flat = stimulus.ids.filter((i): i is string => typeof i === "string");
  const pairs = response.pairs ?? [];
  const ids = response.ids;
  const gaps = Math.max(flat.length - 1, 0);
  // A few things to count need few keys: twenty-one under a picture of three was most of the board. Totals go past 20
  // (four groups of ten). Always past the whole scene, so the last key is not the answer.
  const sum = scene.reduce((t, i) => t + (i.items ?? 0), 0);
  const keys = sum < 5 ? 5 : sum < 10 ? 10 : sum <= 20 ? 20 : Math.ceil((sum + 1) / 10) * 10;
  const boxes = response.signs ?? Array.from({ length: gaps }, () => [] as string[]);

  const join = (a: string, b: string) => {
    const made = pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
    if (a !== b && !made) set({ pairs: [...pairs, [a, b]] });
  };
  const tapMatch = (id: string) => {
    if (first === null) return setFirst(id);
    join(first, id);
    setFirst(null);
  };
  const drag = usePickPlace({ locked: off || op !== "match", start: TAP_STROKE, onDrop: join });
  const list = React.useRef<HTMLUListElement>(null);

  // Feedback, once judged.
  const judged = !!verdict && !isUnjudged(verdict);
  const where = Object.entries(stimulus.where ?? {});
  const counted = scene.filter((i) => flat.includes(i.id) && where.every(([k, v]) => i.attributes[k] === v));
  const building = op === "make" && !stimulus.choose;
  // The things to count one by one: the items asked about, or the set that was made.
  const toCount =
    op === "count" || op === "total" || op === "possible"
      ? counted.flatMap((i) => nodeIds(i).map((node) => ({ item: i.id, node })))
      : (op === "extreme" || op === "relative") && dimension === "count"
        ? scene.filter((i) => flat.includes(i.id)).flatMap((i) => nodeIds(i).map((node) => ({ item: i.id, node })))
        : [];
  const limit = op === "possible" ? Math.min(toCount.length, stimulus.target ?? 0) : toCount.length;
  // Sets being compared for size are each counted from one.
  const perGroup = op === "extreme" || op === "relative";
  const words = building
    ? Array.from({ length: response.n ?? 0 }, (_, i) => String(i + 1))
    : toCount
        .slice(0, limit)
        .map((t, i) => String(perGroup ? toCount.slice(0, i + 1).filter((x) => x.item === t.item).length : i + 1));
  const shown = useWalk(judged && words.length > 0, words);
  // `PictureScene` numbers by place in this list, so another picture's things keep their place as blanks: a total
  // counts on from one picture to the next.
  const marks = (item: ComparisonCountItem) => {
    const done = toCount.slice(0, shown).filter((t) => !perGroup || t.item === item.id);
    const numbered = done.map((t) => (t.item === item.id ? t.node : ""));
    return { numbered, latest: numbered.slice(-1).filter(Boolean) };
  };
  const rest = op === "total" && typeof stimulus.target === "number" ? stimulus.target - toCount.length : null;

  let input: React.ReactNode = null;
  if (building) {
    const kind = scene.find((i) => i.id === flat[0]) ?? scene[0]!;
    input = <SetBuilder item={kind} count={response.n} disabled={off} numbered={shown} onCount={(n) => set({ n })} />;
  } else if (op === "make") {
    input = null;
  } else if (op === "count" || op === "total") {
    input = <NumberKeys label="How many" value={response.n} disabled={off} onValue={(n) => set({ n })} max={keys} />;
  } else if (op === "compare") {
    // A side is chosen by pressing its picture; only "the same" has none to press.
    input = (
      <>
        <Chip
          className={ANSWER}
          on={response.side === "same"}
          disabled={off}
          onPress={() => set({ side: "same", ...(stimulus.difference && { difference: 0 }) })}
        >
          Same
        </Chip>
        {stimulus.difference && response.side !== "same" && (
          <NumberKeys
            label={differenceLabel(stimulus.direction)}
            value={response.difference}
            max={keys}
            disabled={off}
            onValue={(difference) => set({ ...response, difference })}
          />
        )}
      </>
    );
  } else if (op === "extreme" || op === "relative") {
    input = (
      <Chip
        className={ANSWER}
        on={ids !== undefined && ids.length === 0}
        disabled={off}
        onPress={() => set({ ids: [] })}
      >
        Nobody
      </Chip>
    );
  } else if (op === "possible") {
    input = (
      <div role="group" aria-label="Can it be done" className="flex gap-2">
        {[true, false].map((yes) => (
          <Chip
            key={String(yes)}
            className={ANSWER}
            on={response.possible === yes}
            disabled={off}
            onPress={() => set({ possible: yes })}
          >
            {yes ? "Yes" : "No"}
          </Chip>
        ))}
      </div>
    );
  } else if (op === "signs") {
    input = boxes.map((box, gap) => (
      <div
        key={gap}
        role="group"
        aria-label={`Box ${gap + 1}: ${name(flat[gap]!)} and ${name(flat[gap + 1]!)}`}
        className="flex flex-wrap items-center justify-center gap-1"
      >
        <span className="type-label">{name(flat[gap]!)}</span>
        {stimulus.signs.map((sign) => (
          <Chip
            key={sign}
            on={box.includes(sign)}
            disabled={off}
            label={`Box ${gap + 1} ${sign}`}
            onPress={() => set({ signs: boxes.map((b, k) => (k === gap ? toggled(b, sign) : b)) })}
          >
            <MathText>{sign}</MathText>
          </Chip>
        ))}
        <span className="type-label">{name(flat[gap + 1]!)}</span>
      </div>
    ));
  } else {
    input = (
      <ul aria-label="Joined" className="flex flex-wrap justify-center gap-1">
        {pairs.map(([a, b], k) => (
          <li key={`${a}-${b}-${k}`}>
            <Act
              disabled={off}
              label={`Remove join ${name(a)} to ${name(b)}`}
              onPress={() => set({ pairs: pairs.filter((_, j) => j !== k) })}
            >
              {name(a)} to {name(b)} <X aria-hidden className="inline size-4" />
            </Act>
          </li>
        ))}
      </ul>
    );
  }

  const sideOf = (id: string) =>
    op === "compare"
      ? (["a", "b"] as const)[(stimulus.ids as readonly (readonly string[])[]).findIndex((side) => side.includes(id))]
      : undefined;
  // What pressing a picture answers; nothing for a picture that is only looked at.
  const press = (item: ComparisonCountItem): (() => void) | undefined => {
    const side = sideOf(item.id);
    if (side) return () => set({ ...response, side });
    if (op === "extreme" || op === "relative") return () => set({ ids: toggled(ids ?? [], item.id) });
    if (op === "make" && !building) return () => set({ n: item.items ?? 0 });
    return undefined;
  };
  const ready =
    op === "compare"
      ? response.side !== undefined && (!stimulus.difference || response.difference !== undefined)
      : op === "signs"
        ? boxes.every((b) => b.length > 0)
        : Object.values(response).length > 0;

  return (
    <QuestionFrame
      label={label}
      prompt={stimulus.prompt}
      verdict={verdict}
      ready={ready}
      disabled={off}
      submit={onSubmit && (() => onSubmit(op === "signs" ? { signs: boxes } : response))}
      className={className}
    >
      <div className="relative w-full">
        <ul
          ref={list}
          aria-label="Pictures"
          className={cn(
            "grid w-full gap-2",
            // Lengths are compared from one start line: a column for length and width, a row for height.
            dimension === "length" || dimension === "width"
              ? "grid-cols-1 justify-items-start"
              : dimension === "height"
                ? "grid-flow-col items-end justify-center"
                : "grid-cols-1 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]",
          )}
        >
          {scene.map((item) => {
            const { numbered, latest } = marks(item);
            const chosen =
              op === "match"
                ? (drag.held ?? first) === item.id
                : op === "make"
                  ? response.n === item.items
                  : op === "compare"
                    ? response.side !== undefined && sideOf(item.id) === response.side
                    : !!ids?.includes(item.id);
            const target = drag.target(item.id);
            const choose = press(item);
            const along = dimension === "length" || dimension === "width";
            const tile = cn(
              "grid w-full content-start gap-1 rounded-surface border border-border p-2",
              along ? "max-w-md justify-items-start" : "justify-items-center",
            );
            const pressed =
              "press cursor-pointer bg-card disabled:cursor-default aria-pressed:border-2 aria-pressed:border-primary aria-pressed:bg-info-subtle";
            const inside = (
              <>
                <ItemPicture item={item} beside={scene} dimension={dimension} numbered={numbered} highlight={latest} />
                <span
                  data-join={item.id}
                  // Clear of the line the lengths start from, which is drawn down the tiles after a miss.
                  className={cn("type-label", along && "ps-4", op === "match" && "relative z-10 bg-card px-2")}
                >
                  {item.label}
                </span>
                {Object.entries(item.attributes)
                  .filter(([k]) => k !== "colour")
                  .map(([k, v]) => (
                    <span key={k} className="type-caption">
                      {v}
                    </span>
                  ))}
              </>
            );
            return (
              <li key={item.id} className={cn("grid", along && "w-full")}>
                {op === "match" ? (
                  <AriaButton
                    {...drag.source(item.id)}
                    ref={target.ref}
                    data-over={target["data-over"]}
                    onClick={() => {
                      if (drag.dragged()) return;
                      tapMatch(item.id);
                    }}
                    isDisabled={off}
                    aria-label={item.label}
                    aria-pressed={chosen}
                    className={cn(tile, pressed, "touch-none data-[over]:ring-4 data-[over]:ring-primary")}
                  >
                    {inside}
                  </AriaButton>
                ) : choose ? (
                  // The picture is the button: a button under it was one thing to look at and another to press.
                  <AriaButton
                    isDisabled={off}
                    aria-label={item.label}
                    aria-pressed={chosen}
                    onPress={choose}
                    className={cn(tile, pressed)}
                  >
                    {inside}
                  </AriaButton>
                ) : (
                  <div className={tile}>{inside}</div>
                )}
              </li>
            );
          })}
        </ul>
        {op === "match" && <JoinLines root={list} pairs={pairs} />}
        {judged && dimension !== "count" && (
          <span
            aria-hidden
            data-start-line
            className={cn(
              "enter-moment absolute bg-primary",
              dimension === "height" ? "inset-x-0 bottom-10 h-0.5" : "inset-y-0 left-3 w-0.5",
            )}
          />
        )}
      </div>
      {judged && dimension !== "count" && <p className="type-body-sm">The starts are lined up.</p>}
      {judged && rest !== null && rest > 0 && shown >= limit && (
        <p className="type-body-sm">
          {rest} more to make {stimulus.target}.
        </p>
      )}
      {judged && op === "compare" && dimension === "count" && (
        <PairUp
          names={
            (stimulus.ids as readonly (readonly string[])[]).map((side) => side.map(name).join(" and ")) as [
              string,
              string,
            ]
          }
          counts={
            (stimulus.ids as readonly (readonly string[])[]).map((side) =>
              side.reduce((t, id) => t + (scene.find((i) => i.id === id)?.items ?? 0), 0),
            ) as [number, number]
          }
        />
      )}
      {judged &&
        op === "signs" &&
        flat.slice(1).map((right, i) => {
          const value = (id: string) => {
            const item = scene.find((x) => x.id === id)!;
            return dimension === "count" ? (item.items ?? 0) : (item.magnitude?.[dimension] ?? 0);
          };
          return (
            <WideSign key={right} left={name(flat[i]!)} right={name(right)} a={value(flat[i]!)} b={value(right)} />
          );
        })}
      {input}
    </QuestionFrame>
  );
}

/** A counting or comparing question. */
export function ComparisonCountBoard(props: ComparisonCountBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  const Board = props.stimulus.picture ? MixedQuestion : Question;
  return <Board key={JSON.stringify(props.stimulus)} {...props} />;
}
