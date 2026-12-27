import * as React from "react";
import { isUnjudged } from "../lib/verdict";
import { Act, Chip, NumberKeys, toggled } from "./answer-chips";
import type { ComparisonCountBoardProps, ComparisonCountResponse } from "./comparison-count";
import { PictureScene } from "./picture-scene";
import { QuestionFrame } from "./question-frame";
import { useDraft } from "./use-draft";
import { useWalk } from "./use-walk";

// A mixed scene (the MEP `mixed-scene` component): everything in one picture, with no group, outline or number, so
// that picking out what is asked about is the learner's work. Tapping a thing marks it as counted (kept, never
// judged). Once judged the server's marks show which taps were right (`item_statuses`, in the order sent), the things
// it names (`highlight`, only once right) or else the right taps are counted aloud one at a time, and from the second
// miss the one it offers (`demo`) is ringed.

/** A counting or comparing question over one picture. */
export function MixedQuestion({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  art,
  label = "Counting question",
  className,
}: ComparisonCountBoardProps) {
  const [response, set] = useDraft<ComparisonCountResponse>(value, () => ({}), onChange);
  const off = disabled || !!verdict;
  const { op, picture, groups = [] } = stimulus;
  const marks = response.marks ?? [];
  // `item_statuses` are in the order the marks were sent, which a mark changed while the verdict is on its way is not.
  const [sent, setSent] = React.useState<readonly string[]>();
  const marked = verdict ? (sent ?? marks) : marks;
  const judged = !!verdict && !isUnjudged(verdict);
  const statuses = judged
    ? Object.fromEntries(
        marked.flatMap((id, i) => (verdict.item_statuses?.[i] ? [[id, verdict.item_statuses[i]]] : [])),
      )
    : undefined;
  const counting = verdict?.highlight?.length ? verdict.highlight : marked.filter((id) => statuses?.[id] !== "wrong");
  const demo = judged ? (verdict.demo as { node?: string } | undefined)?.node : undefined;
  const words = counting.map((_, i) => String(i + 1));
  const shown = useWalk(judged && words.length > 0, words);
  const scene = {
    ...picture!,
    nodes: picture!.nodes.map((n) => ({ ...n, interactive: stimulus.mark ? ("tap" as const) : ("none" as const) })),
  };
  const name = (id: string) => groups.find((g) => g.id === id)?.label ?? id;
  // Every thing could be counted, so the last key is not the answer.
  const keys = Math.max(20, Math.ceil((picture!.nodes.length + 1) / 10) * 10);
  const sides = op === "compare" ? (stimulus.ids as readonly (readonly string[])[]) : [];
  const ready =
    op === "compare"
      ? response.side !== undefined && (!stimulus.difference || response.difference !== undefined)
      : op === "extreme"
        ? response.ids !== undefined
        : response.n !== undefined;

  return (
    <QuestionFrame
      label={label}
      prompt={stimulus.prompt}
      verdict={verdict}
      ready={ready}
      disabled={off}
      submit={
        onSubmit &&
        (() => {
          setSent(marks);
          onSubmit(response);
        })
      }
      className={className}
    >
      <PictureScene
        scene={scene}
        alt="The picture"
        disabled={off || !stimulus.mark}
        art={art && ((n) => art(String(n.props?.art ?? n.props?.kind)))}
        pressed={stimulus.mark ? marks : undefined}
        highlight={judged ? [...counting.slice(Math.max(shown - 1, 0), shown), ...(demo ? [demo] : [])] : marks}
        statuses={statuses}
        numbered={judged ? counting.slice(0, shown) : undefined}
        onEvent={(e) => e.type === "tap" && set({ ...response, marks: toggled(marks, e.node) })}
      />
      {stimulus.mark && marks.length > 0 && !off && (
        <Act onPress={() => set({ ...response, marks: [] })}>Clear the marks</Act>
      )}
      {(op === "count" || op === "total") && (
        <NumberKeys
          label="How many"
          value={response.n}
          disabled={off}
          max={keys}
          onValue={(n) => set({ ...response, n })}
        />
      )}
      {op === "extreme" && (
        <div role="group" aria-label="Which" className="flex flex-wrap justify-center gap-1">
          {groups.map((g) => (
            <Chip
              key={g.id}
              on={!!response.ids?.includes(g.id)}
              disabled={off}
              onPress={() => set({ ...response, ids: toggled(response.ids ?? [], g.id) })}
            >
              {g.label}
            </Chip>
          ))}
        </div>
      )}
      {op === "compare" && (
        <>
          <div role="group" aria-label="Which side" className="flex flex-wrap justify-center gap-1">
            {(["a", "b", "same"] as const).map((side, k) => (
              <Chip
                key={side}
                on={response.side === side}
                disabled={off}
                onPress={() =>
                  set({
                    ...response,
                    side,
                    difference: side === "same" && stimulus.difference ? 0 : response.difference,
                  })
                }
              >
                {side === "same" ? "Same" : (sides[k] ?? []).map(name).join(" and ")}
              </Chip>
            ))}
          </div>
          {stimulus.difference && response.side !== "same" && (
            <NumberKeys
              label={
                stimulus.direction === "more"
                  ? "How many more"
                  : stimulus.direction === "fewer"
                    ? "How many fewer"
                    : "How many more or fewer"
              }
              value={response.difference}
              max={keys}
              disabled={off}
              onValue={(difference) => set({ ...response, difference })}
            />
          )}
        </>
      )}
    </QuestionFrame>
  );
}
