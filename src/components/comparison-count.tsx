import { Act, Chip, NumberKeys, toggled } from "./answer-chips";
import { LengthBar } from "./length-bar";
import { PictureScene } from "./picture-scene";
import { MathText } from "./math-text";
import { QuestionFrame, type QuestionBoardProps } from "./question-frame";
import { useDraft } from "./use-draft";
import * as React from "react";

// Counting and comparing drawn groups and lengths (`strata.maths.comparison_count@1`). Groups are `PictureScene`s so
// they can be counted and never print a number; sizes are `LengthBar`s on one scale. It reports what was chosen and
// never judges.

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
  /** The two sides for `compare`, else the items asked about. */
  ids: readonly string[] | readonly (readonly string[])[];
  difference: boolean;
  signs: readonly string[];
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
};

/** Props of `ComparisonCountBoard`. */
export type ComparisonCountBoardProps = QuestionBoardProps<ComparisonCountStimulus, ComparisonCountResponse>;

function ItemPicture({ item, dimension }: { item: ComparisonCountItem; dimension: string }) {
  const size = item.magnitude?.[dimension as "length"];
  if (dimension !== "count" && size !== undefined)
    return (
      <LengthBar length={size} max={100} upright={dimension === "height"} label={item.label} className="max-w-40" />
    );
  if (item.items === 0) return <p className="type-caption">No {item.label}</p>;
  return <PictureScene scene={[{ kind: item.label, items: item.items ?? 0 }]} alt={item.label} />;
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
  const off = disabled || !!verdict;
  const { op, scene, dimension } = stimulus;
  const name = (id: string) => scene.find((i) => i.id === id)?.label ?? id;
  const flat = stimulus.ids.filter((i): i is string => typeof i === "string");
  const pairs = response.pairs ?? [];
  const ids = response.ids;
  const gaps = Math.max(flat.length - 1, 0);
  // Totals go past 20 (four groups of ten). Rounded up to a ten past the whole scene, so the last key is not the answer.
  const sum = scene.reduce((t, i) => t + (i.items ?? 0), 0);
  const keys = sum <= 20 ? 20 : Math.ceil((sum + 1) / 10) * 10;
  const boxes = response.signs ?? Array.from({ length: gaps }, () => [] as string[]);

  const tapMatch = (id: string) => {
    if (first === null) return setFirst(id);
    if (first !== id) set({ pairs: [...pairs, [first, id]] });
    setFirst(null);
  };

  let input: React.ReactNode = null;
  if (op === "count" || op === "total" || op === "make") {
    input = <NumberKeys label="How many" value={response.n} disabled={off} onValue={(n) => set({ n })} max={keys} />;
  } else if (op === "compare") {
    const sides = stimulus.ids as readonly (readonly string[])[];
    const words = (k: number) => (sides[k] ?? []).map(name).join(" and ");
    input = (
      <>
        <div role="group" aria-label="Which side" className="flex flex-wrap justify-center gap-1">
          {(["a", "b", "same"] as const).map((side, k) => (
            <Chip
              key={side}
              on={response.side === side}
              disabled={off}
              onPress={() =>
                set(side === "same" ? { side, ...(stimulus.difference && { difference: 0 }) } : { ...response, side })
              }
            >
              {side === "same" ? "Same" : words(k)}
            </Chip>
          ))}
        </div>
        {stimulus.difference && response.side !== "same" && (
          <NumberKeys
            label="How many more or fewer"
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
      <Chip on={ids !== undefined && ids.length === 0} disabled={off} onPress={() => set({ ids: [] })}>
        Nobody
      </Chip>
    );
  } else if (op === "possible") {
    input = (
      <div role="group" aria-label="Can it be done" className="flex gap-1">
        {[true, false].map((yes) => (
          <Chip key={String(yes)} on={response.possible === yes} disabled={off} onPress={() => set({ possible: yes })}>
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
              {name(a)} to {name(b)} ✕
            </Act>
          </li>
        ))}
      </ul>
    );
  }

  const choosable = op === "extreme" || op === "relative" || op === "match";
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
      <ul
        aria-label="Pictures"
        className="grid w-full grid-cols-1 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]"
      >
        {scene.map((item) => (
          <li
            key={item.id}
            className="grid content-start justify-items-center gap-1 rounded-surface border border-border p-2"
          >
            <ItemPicture item={item} dimension={dimension} />
            {choosable ? (
              <Chip
                on={op === "match" ? first === item.id : !!ids?.includes(item.id)}
                disabled={off}
                onPress={() => (op === "match" ? tapMatch(item.id) : set({ ids: toggled(ids ?? [], item.id) }))}
              >
                {item.label}
              </Chip>
            ) : (
              <span className="type-label">{item.label}</span>
            )}
          </li>
        ))}
      </ul>
      {input}
    </QuestionFrame>
  );
}

/** A counting or comparing question. */
export function ComparisonCountBoard(props: ComparisonCountBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
