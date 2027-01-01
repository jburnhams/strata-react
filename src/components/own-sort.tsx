import { BoardPrompt } from "./board-prompt";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { DragGhost, dragReturn, type DragReturn } from "./drag-ghost";
import { isShape, judged, ShapeArt, type ListBoardProps } from "./list-parts";
import { CheckRow, useBoardValue } from "./rule-parts";
import { usePickPlace } from "./use-pick-place";

// Sort cards into boxes by a rule of the learner's own (`strata.maths.own_sort@1`, MEP `sort-by-own-rule`). Shaped
// that way because:
// - The boxes have no names and no sizes, and nothing hints at a rule: the choice of rule is the exercise.
// - Drag a card, or tap it then a box; tap a card in a box to take it back to the pile.
// - For two ways, the first sort is kept as a small picture and the cards return, so the second is made afresh.
// - A sort the server does not know is never worded as wrong and no card is moved or marked.

/** One card. */
export type SortCard = { id: string; value?: number; art?: string };

/** `strata.maths.own_sort@1` stimulus payload. */
export type OwnSortStimulus = {
  kind: "own_sort";
  cards: readonly SortCard[];
  boxes: number;
  ways: number;
  prompt: string;
};

/** The response `check()` reads: one list of boxes for each sort, each box a list of card ids. */
export type OwnSortResponse = { sorts: string[][][] };

type Props = ListBoardProps<OwnSortStimulus, OwnSortResponse> & {
  /** Where the picture of a card's `art` is, when it is not a shape the board draws. */
  art?: (id: string) => string | undefined;
};

function Board({ stimulus: s, value, onChange, onSubmit, verdict, disabled = false, label, className, art }: Props) {
  const empty = () => Array.from({ length: s.boxes }, (): string[] => []);
  const [response, set] = useBoardValue<OwnSortResponse>(value, () => ({ sorts: [] }), onChange);
  // With two ways, a second sort in the response is the one being made and the first is kept.
  const kept = s.ways === 2 && response.sorts.length > 1 ? response.sorts.slice(0, 1) : [];
  const boxes = response.sorts[kept.length] ?? empty();
  const [back, setBack] = React.useState<DragReturn | null>(null);
  const { off } = judged(verdict, disabled);
  const placed = new Set(boxes.flat());
  const report = (next: string[][]) => set({ sorts: next.some((b) => b.length) || kept.length ? [...kept, next] : [] });
  const move = (card: string, to: number | null) => {
    const next = Array.from({ length: s.boxes }, (_, i) => (boxes[i] ?? []).filter((c) => c !== card));
    if (to !== null) next[to]!.push(card);
    report(next);
  };
  const drag = usePickPlace({
    locked: off,
    onDrop: (card, target) => move(card, target === "pile" ? null : Number(target)),
    onMiss: (card, at, from) => setBack(dragReturn(card, at, from)),
  });
  const card = (id: string) => s.cards.find((c) => c.id === id)!;
  const name = (c: SortCard) => (c.value !== undefined ? String(c.value) : (c.art ?? c.id));
  const face = (id: string) => {
    const c = card(id);
    if (c.value !== undefined) return <span className="type-title tabular-nums">{c.value}</span>;
    if (c.art && isShape(c.art)) return <ShapeArt name={c.art} />;
    const src = c.art ? art?.(c.art) : undefined;
    return src ? <img src={src} alt="" className="size-10" /> : <span className="type-label">{name(c)}</span>;
  };
  const chip = (id: string, inBox: boolean) => {
    const source = drag.source(id);
    return (
      <span
        key={id}
        onPointerDownCapture={source.onPointerDown}
        className={cn("flex touch-none", drag.drag?.id === id && "opacity-30")}
      >
        <AriaButton
          aria-label={`Card ${name(card(id))}${inBox ? ", in a box" : ""}`}
          aria-pressed={drag.held === id}
          isDisabled={off}
          onPress={() => {
            if (inBox && drag.held === null) move(id, null);
            else source.onClick();
          }}
          className="press flex size-14 cursor-pointer items-center justify-center rounded-control border-2 border-border bg-card aria-pressed:border-primary aria-pressed:bg-info-subtle"
        >
          {face(id)}
        </AriaButton>
      </span>
    );
  };
  const pile = drag.target("pile");
  return (
    <div
      role="group"
      aria-label={label ?? s.prompt}
      className={cn("flex w-full flex-col items-center gap-4", className)}
    >
      <BoardPrompt text={s.prompt} speaker="none" small />
      {kept.map((sort, i) => (
        <div
          key={i}
          role="img"
          aria-label={`Your first way: ${sort.map((b) => b.map((id) => name(card(id))).join(" ")).join(" | ")}`}
          className="flex gap-2 type-caption"
        >
          {sort.map((box, k) => (
            <span key={k} className="flex flex-wrap gap-1 rounded-control border border-border bg-muted p-1">
              {box.map((id) => (
                <span key={id}>{name(card(id))}</span>
              ))}
            </span>
          ))}
        </div>
      ))}
      <div ref={pile.ref} role="group" aria-label="Pile" className="flex min-h-16 flex-wrap justify-center gap-2">
        {s.cards.filter((c) => !placed.has(c.id)).map((c) => chip(c.id, false))}
      </div>
      <div className="grid w-full gap-3 sm:grid-flow-col sm:auto-cols-fr">
        {Array.from({ length: s.boxes }, (_, i) => {
          const target = drag.target(String(i));
          return (
            <div
              key={i}
              ref={target.ref}
              role="group"
              aria-label={`Box ${i + 1}`}
              className={cn(
                "flex min-h-28 flex-col items-center gap-2 rounded-surface border-2 border-dashed border-border p-2 data-[over=true]:border-primary",
                verdict?.correct && "border-solid border-success bg-success-subtle beckon",
              )}
              data-over={drag.drag?.over === String(i) || undefined}
            >
              <div className="flex flex-wrap justify-center gap-2">{(boxes[i] ?? []).map((id) => chip(id, true))}</div>
              {drag.held !== null && !off && (
                <Button variant="outline" size="sm" onPress={target.onClick}>
                  Put in box {i + 1}
                </Button>
              )}
            </div>
          );
        })}
      </div>
      {s.ways === 2 && !kept.length && !off && (
        <Button
          variant="outline"
          disabled={placed.size < s.cards.length}
          onPress={() => set({ sorts: [boxes, empty()] })}
        >
          Keep this way, then sort again
        </Button>
      )}
      <DragGhost drag={drag.drag} back={back} onReturned={() => setBack(null)}>
        {face}
      </DragGhost>
      <CheckRow
        value={{ sorts: response.sorts.filter((sort) => sort.some((b) => b.length)) }}
        onSubmit={onSubmit}
        disabled={off}
      />
    </div>
  );
}

/** Sort cards into unlabelled boxes by a rule of your own. */
export function OwnSortBoard(props: Props) {
  return <Board key={JSON.stringify(props.stimulus)} {...props} />;
}
