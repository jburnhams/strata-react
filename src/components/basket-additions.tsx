import { BoardPrompt } from "./board-prompt";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { DragGhost, dragReturn, type DragReturn } from "./drag-ghost";
import { Coin, coinText, judged, MARKED, type ListBoardProps } from "./list-parts";
import { CheckRow, DigitBox, useBoardValue } from "./rule-parts";
import { usePickPlace } from "./use-pick-place";

// Put priced things in boxes and write the addition (`strata.maths.basket_additions@1`, MEP `other-interactions`).
// Shaped that way because:
// - Things come in unlimited copies: drag or tap one into a box, drag or tap it out again.
// - No running sum: adding the prices is the exercise.
// - Money is written in pence, or in pounds and pence where the things or boxes reach a pound.

/** One priced thing. */
export type BasketItem = { id: string; art: string; p: number };

/** `strata.maths.basket_additions@1` stimulus payload. */
export type BasketStimulus = {
  kind: "basket_additions";
  items: readonly BasketItem[];
  boxes: readonly { id: string; total?: number; purse?: readonly number[] }[];
  prompt: string;
};

/** Money as written: pence, or pounds and pence in two boxes. */
export type Money = number | { pounds?: number; pence?: number };

/** One box: the things in it, the numbers added and the total written. */
export type BasketBoxValue = { items: string[]; terms: Money[]; total: Money | null };

/** The response `check()` reads, keyed by box id. */
export type BasketResponse = Record<string, BasketBoxValue>;

type Props = ListBoardProps<BasketStimulus, BasketResponse> & { art?: (id: string) => string | undefined };

const inPence = (m: Money | null) =>
  m === null ? null : typeof m === "number" ? m : (m.pounds ?? 0) * 100 + (m.pence ?? 0);

function MoneyBoxes({
  label,
  value,
  pounds,
  disabled,
  onValue,
}: {
  label: string;
  value: Money | null | undefined;
  pounds: boolean;
  disabled: boolean;
  onValue: (next: Money | null) => void;
}) {
  if (!pounds)
    return (
      <span className="flex items-center gap-0.5 type-title">
        <DigitBox label={label} value={inPence(value ?? null)} disabled={disabled} onValue={onValue} />p
      </span>
    );
  const both = typeof value === "number" ? { pence: value } : (value ?? {});
  const change = (part: "pounds" | "pence", n: number | null) => {
    const next = { ...both, [part]: n ?? undefined };
    onValue(next.pounds === undefined && next.pence === undefined ? null : next);
  };
  return (
    <span className="flex items-center gap-0.5 type-title">
      £
      <DigitBox
        label={`${label}, pounds`}
        value={both.pounds}
        disabled={disabled}
        onValue={(n) => change("pounds", n)}
      />
      <DigitBox label={`${label}, pence`} value={both.pence} disabled={disabled} onValue={(n) => change("pence", n)} />p
    </span>
  );
}

function Board({ stimulus: s, value, onChange, onSubmit, verdict, disabled = false, label, className, art }: Props) {
  const [response, set] = useBoardValue<BasketResponse>(value, () => ({}), onChange);
  const [back, setBack] = React.useState<DragReturn | null>(null);
  // The addition as laid out, blanks and all; the answer keeps only the numbers written.
  const [drafts, setDrafts] = React.useState<Record<string, (Money | null)[]>>({});
  const { marked, off } = judged(verdict, disabled);
  const pounds = [
    ...s.items.map((i) => i.p),
    ...s.boxes.map((b) => b.total ?? (b.purse ?? []).reduce((a, c) => a + c, 0)),
  ].some((p) => p >= 100);
  const box = (id: string): BasketBoxValue => response[id] ?? { items: [], terms: [], total: null };
  const put = (id: string, next: BasketBoxValue) => set({ ...response, [id]: next });
  const written = (terms: readonly (Money | null)[]) => terms.filter((x): x is Money => x != null);
  const slots = (id: string): (Money | null)[] => {
    const draft = drafts[id];
    const { terms } = box(id);
    const same = draft && JSON.stringify(written(draft)) === JSON.stringify(terms);
    const shown: (Money | null)[] = same ? draft : [...terms];
    const length = Math.max(2, shown.length, draft?.length ?? 0);
    return Array.from({ length }, (_, i) => shown[i] ?? null);
  };
  const add = (id: string, item: string) => put(id, { ...box(id), items: [...box(id).items, item] });
  const take = (id: string, at: number) => put(id, { ...box(id), items: box(id).items.filter((_, i) => i !== at) });
  // Sources are `new:<item>` in the shop and `in:<box>:<place>:<item>` in a box; ids are escaped, as they may hold ":".
  const enc = encodeURIComponent;
  const dec = decodeURIComponent;
  const drag = usePickPlace({
    locked: off,
    onDrop: (source, target) => {
      const [from, a = "", at, item = ""] = source.split(":").map(dec);
      if (from === "new") add(target, a);
      else if (target !== a) {
        const out = box(a!);
        set({
          ...response,
          [a!]: { ...out, items: out.items.filter((_, i) => i !== Number(at)) },
          [target]: { ...box(target), items: [...box(target).items, item] },
        });
      }
    },
    onMiss: (source, where, from) => {
      const [kind, id, at] = source.split(":").map(dec);
      if (kind === "in") take(id!, Number(at));
      else setBack(dragReturn(source, where, from));
    },
  });
  const item = (id: string) => s.items.find((i) => i.id === id)!;
  const picture = (id: string) => {
    const it = item(id);
    const src = art?.(it.art);
    return (
      <span className="grid justify-items-center">
        {src ? <img src={src} alt="" className="size-10" /> : <span className="type-label">{it.art}</span>}
        <span className="type-caption tabular-nums">{coinText(it.p)}</span>
      </span>
    );
  };
  const tile =
    "press flex min-h-16 min-w-16 cursor-pointer items-center justify-center rounded-control border-2 border-border bg-card p-1 aria-pressed:border-primary aria-pressed:bg-info-subtle";
  return (
    <div
      role="group"
      aria-label={label ?? s.prompt}
      className={cn("flex w-full flex-col items-center gap-4", className)}
    >
      <BoardPrompt text={s.prompt} speaker="none" small />
      <div role="group" aria-label="Things to buy" className="flex flex-wrap justify-center gap-2">
        {s.items.map((it) => {
          const source = drag.source(`new:${enc(it.id)}`);
          return (
            <span key={it.id} onPointerDownCapture={source.onPointerDown} className="flex touch-none">
              <AriaButton
                aria-label={`${it.art}, ${coinText(it.p)}`}
                aria-pressed={drag.held === `new:${enc(it.id)}`}
                isDisabled={off}
                onPress={source.onClick}
                className={tile}
              >
                {picture(it.id)}
              </AriaButton>
            </span>
          );
        })}
      </div>
      {s.boxes.map((b, k) => {
        const mine = box(b.id);
        const target = drag.target(b.id);
        const name = `Box ${k + 1}`;
        return (
          <section
            key={b.id}
            aria-label={name}
            className={cn(
              "grid w-full max-w-xl gap-2 rounded-surface border border-border p-3",
              marked.has(b.id) && MARKED,
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="type-label">{name}</h3>
              {b.total !== undefined ? (
                <p className="type-title tabular-nums">{coinText(b.total)}</p>
              ) : (
                <span role="group" aria-label="Purse" className="flex flex-wrap gap-1">
                  {b.purse?.map((p, i) => (
                    <Coin key={i} p={p} />
                  ))}
                </span>
              )}
            </div>
            <div
              ref={target.ref}
              data-over={target["data-over"]}
              className="flex min-h-20 flex-wrap gap-2 rounded-control border-2 border-dashed border-border p-2 data-[over=true]:border-primary"
            >
              {mine.items.map((id, at) => (
                <span
                  key={at}
                  onPointerDownCapture={drag.source(`in:${enc(b.id)}:${at}:${enc(id)}`).onPointerDown}
                  className="flex touch-none enter-moment"
                >
                  <AriaButton
                    aria-label={`Take ${item(id).art} out of ${name}`}
                    isDisabled={off}
                    onPress={() => !drag.dragged() && take(b.id, at)}
                    className={tile}
                  >
                    {picture(id)}
                  </AriaButton>
                </span>
              ))}
              {drag.held?.startsWith("new:") && (
                <Button
                  variant="outline"
                  onPress={() => {
                    add(b.id, dec(drag.held!.slice(4)));
                    drag.hold(null);
                  }}
                >
                  Put it in {name.toLowerCase()}
                </Button>
              )}
            </div>
            <div role="group" aria-label={`Addition for ${name}`} className="flex flex-wrap items-center gap-1">
              {slots(b.id).map((t, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <span className="type-title">+</span>}
                  <MoneyBoxes
                    label={`${name}, number ${i + 1}`}
                    value={t}
                    pounds={pounds}
                    disabled={off}
                    onValue={(v) => {
                      const next = slots(b.id).map((x, k) => (k === i ? v : x));
                      setDrafts({ ...drafts, [b.id]: next });
                      put(b.id, { ...mine, terms: written(next) });
                    }}
                  />
                </React.Fragment>
              ))}
              <Button
                variant="ghost"
                disabled={off || slots(b.id).length >= 40}
                onPress={() => setDrafts({ ...drafts, [b.id]: [...slots(b.id), null] })}
              >
                Add a number
              </Button>
              <span className="type-title">=</span>
              <MoneyBoxes
                label={`${name}, total`}
                value={mine.total}
                pounds={pounds}
                disabled={off}
                onValue={(total) => put(b.id, { ...mine, total })}
              />
            </div>
          </section>
        );
      })}
      <DragGhost drag={drag.drag} back={back} onReturned={() => setBack(null)}>
        {(id) => picture(dec(id.split(":").at(-1)!))}
      </DragGhost>
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Priced things into boxes, with the addition written for each. */
export function BasketAdditionsBoard(props: Props) {
  return <Board key={JSON.stringify(props.stimulus)} {...props} />;
}
