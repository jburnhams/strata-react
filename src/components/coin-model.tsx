import { BoardPrompt } from "./board-prompt";
import * as React from "react";
import { Button as AriaButton, ToggleButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { isFinal, isUnjudged } from "../lib/verdict";
import { Button } from "./button";
import { CountOn } from "./coin-count-on";
import { DragGhost, dragReturn, type DragReturn } from "./drag-ghost";
import type { ExerciseVerdict } from "./exercise-board";
import { idAt, idsInside, InkGesture, type InkPoint } from "./ink-gesture";
import { Money, moneyWords, type MoneyValue } from "./money";
import { CheckRow, DigitBox, statusClass, useBoardValue, type ItemStatus } from "./rule-parts";
import { usePickPlace, type PickPlace } from "./use-pick-place";

// Group, total, add, move and split coins (`strata.maths.coin_model@1`). Coins are `Money` (not `PictureScene` coins:
// these are moved between named boxes, and each needs its own button for tap and keyboard). Shaped that way because:
// - One gesture for every moving task, `usePickPlace`: tap a coin then "Put in …", or drag it onto a box.
// - No total is ever printed; where the answer is a number it is typed.
// - A pen rings coins into a group and draws a line to join two amounts (`InkGesture`; a toggle lets a finger or mouse
//   do the same). Tap and drag stay, so nothing needs drawing.
// - In `add`, coins are dragged from a supply onto a row, or added with its buttons.
// - After a wrong check the coins that went wrong are counted on from the biggest (`CountOn`).
// - It reports the response shape `check()` reads and never judges; an unused box is reported empty.

/** A coin in a stimulus. */
export type CoinModelCoin = { id: string; p: MoneyValue };

/** `strata.maths.coin_model@1` stimulus payload. */
export type CoinModelStimulus = {
  kind: "coin_model";
  task: "group" | "pair" | "match" | "add" | "move" | "split" | "share" | "left";
  instruction: string;
  coins?: readonly CoinModelCoin[];
  holders?: readonly { id: string; label?: string | null; coins: readonly CoinModelCoin[]; value?: number }[];
  rows?: readonly { id: string; coins: readonly CoinModelCoin[]; target: number }[];
  addable?: readonly MoneyValue[];
  worked?: readonly string[];
  min_groups?: number;
  paid?: number;
  items?: readonly { id: string; p: number; unlimited: boolean }[];
  people?: readonly string[];
};

/** The response `check()` reads; which keys are used depends on the task. */
export type CoinModelResponse = {
  groups?: string[][];
  totals?: Record<string, number | null>;
  pairs?: string[][];
  added?: Record<string, number[]>;
  after?: string[];
  piles?: string[][];
  entered?: (number | null)[];
  shares?: Record<string, string[]>;
  amount?: number | null;
};

/** Props of `CoinModelBoard`. */
export type CoinModelBoardProps = {
  stimulus: CoinModelStimulus;
  value?: CoinModelResponse;
  onChange?: (next: CoinModelResponse) => void;
  onSubmit?: (response: CoinModelResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const MAX_GROUPS = 8;

/** The empty response of a stimulus. */
export function emptyCoinModelResponse(s: CoinModelStimulus): CoinModelResponse {
  switch (s.task) {
    case "group":
      return { groups: Array.from({ length: (s.min_groups ?? 3) + 1 }, () => []) };
    case "match":
      return { groups: Array.from({ length: Math.ceil((s.holders?.length ?? 2) / 2) }, () => []) };
    case "pair":
      return { totals: {}, pairs: [] };
    case "add":
      return { added: Object.fromEntries((s.rows ?? []).map((r) => [r.id, []])) };
    case "move":
      return { after: [] };
    case "split":
      return { piles: [[], []], entered: [null, null] };
    case "share":
      return { shares: Object.fromEntries((s.people ?? []).map((p) => [p, []])) };
    case "left":
      return { amount: null };
  }
}

function Coin({ coin }: { coin: CoinModelCoin }) {
  return (
    <span aria-hidden className="block w-14">
      <Money pence={coin.p} />
    </span>
  );
}

function Piece({
  pp,
  id,
  name,
  disabled,
  children,
  ink = true,
}: {
  pp: PickPlace;
  id: string;
  name: string;
  /** Whether a pen can ring or join it. */
  ink?: boolean;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    // The drag starts on the wrapper: React Aria's Button keeps `pointerdown` to itself.
    <div
      data-ink-id={ink ? id : undefined}
      onPointerDownCapture={disabled ? undefined : pp.source(id).onPointerDown}
      className="touch-none"
    >
      <AriaButton
        onClick={pp.source(id).onClick}
        aria-label={name}
        aria-pressed={pp.held === id}
        isDisabled={disabled}
        className={cn(
          "press flex min-h-(--control-h-touch) min-w-(--control-h-touch) cursor-pointer touch-none items-center justify-center rounded-control border border-transparent p-1 disabled:cursor-default",
          pp.held === id && "border-2 border-primary bg-info-subtle",
        )}
      >
        {children}
      </AriaButton>
    </div>
  );
}

function Box({
  pp,
  id,
  name,
  status,
  disabled,
  children,
}: {
  pp: PickPlace;
  id: string;
  name: string;
  status?: ItemStatus;
  disabled: boolean;
  children: React.ReactNode;
}) {
  const target = pp.target(id);
  return (
    <div
      role="group"
      aria-label={status ? `${name}, ${status}` : name}
      ref={target.ref}
      data-over={target["data-over"]}
      className={cn(
        "flex min-h-24 flex-col items-center gap-2 rounded-surface border-2 border-dashed border-foreground p-2 data-over:bg-info-subtle",
        statusClass(status),
      )}
    >
      <span className="type-label">{name}</span>
      <div className="flex flex-wrap items-center justify-center gap-1">{children}</div>
      {!disabled && pp.held !== null ? (
        <Button variant="outline" className="h-(--control-h-touch)" onPress={target.onClick}>
          Put in {name}
        </Button>
      ) : null}
    </div>
  );
}

function Question({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  verdict = null,
  disabled = false,
  label,
  className,
}: CoinModelBoardProps) {
  const [response, setResponse] = useBoardValue(value, () => emptyCoinModelResponse(s), onChange);
  const off = disabled || isFinal(verdict);
  const statuses = verdict?.item_statuses;
  const { task } = s;
  const coins = s.coins ?? [];
  const byId = new Map(coins.map((c) => [c.id, c]));
  const nameOf = (c: CoinModelCoin, i: number) => `${moneyWords(c.p)} coin ${i + 1}`;
  const names = new Map(coins.map((c, i) => [c.id, nameOf(c, i)]));

  // Sources are coin, holder or item ids; a copy already in a person's box is "person|index".
  const root = React.useRef<HTMLDivElement>(null);
  const [back, setBack] = React.useState<DragReturn | null>(null);
  const [drawing, setDrawing] = React.useState(false);
  const pp = usePickPlace({
    locked: off,
    accepts: (source, to) => (task === "add" ? source.startsWith("supply:") && to.startsWith("row:") : true),
    onHold: () => setBack(null),
    onMiss: (source, at, origin) => setBack(dragReturn(source, at, origin)),
    onDrop: (source, to) => {
      if (task === "add") {
        const id = to.slice(4);
        const mine = response.added?.[id] ?? [];
        if (mine.length < 30) setResponse({ added: { ...response.added, [id]: [...mine, Number(source.slice(7))] } });
      } else if (task === "group" || task === "match") {
        const groups = (response.groups ?? []).map((g) => g.filter((x) => x !== source));
        if (to !== "pool") groups[Number(to)] = [...(groups[Number(to)] ?? []), source];
        setResponse({ ...response, groups });
      } else if (task === "move") {
        const rest = (response.after ?? []).filter((x) => x !== source);
        setResponse({ after: to === "pool" ? rest : [...rest, source] });
      } else if (task === "split") {
        const piles = (response.piles ?? [[], []]).map((g) => g.filter((x) => x !== source));
        if (to !== "pool") piles[Number(to)] = [...piles[Number(to)]!, source];
        setResponse({ ...response, piles });
      } else if (task === "share") {
        const shares = Object.fromEntries(Object.entries(response.shares ?? {}).map(([k, v]) => [k, [...v]]));
        const [from, index] = source.includes("|") ? source.split("|") : [null, null];
        const item = from === null ? source : shares[from!]![Number(index)]!;
        if (from !== null) shares[from!]!.splice(Number(index), 1);
        if (to !== "pool") shares[to] = [...(shares[to] ?? []), item];
        setResponse({ shares });
      } else if (task === "pair" && source !== to) {
        const free = (response.pairs ?? []).filter((p) => !p.includes(source) && !p.includes(to));
        setResponse({ ...response, pairs: [...free, [source, to]] });
      }
    },
  });

  const drawn = (path: readonly InkPoint[], el: HTMLElement) => {
    if (off) return;
    pp.hold(null);
    const groups = (response.groups ?? []).map((g) => [...g]);
    const place = (ids: string[]) => {
      const rest = groups.map((g) => g.filter((x) => !ids.includes(x)));
      const empty = rest.findIndex((g) => !g.length);
      if (empty >= 0) rest[empty] = ids;
      else rest.push(ids);
      setResponse({ ...response, groups: rest });
    };
    if (task === "group") {
      const ids = idsInside(el, path).filter((id) => byId.has(id) && !(s.worked ?? []).includes(id));
      if (ids.length) place(ids);
      return;
    }
    const a = idAt(el, path[0]!);
    const b = idAt(el, path.at(-1)!);
    if (!a || !b || a === b) return;
    if (task === "pair") {
      const free = (response.pairs ?? []).filter((p) => !p.includes(a) && !p.includes(b));
      setResponse({ ...response, pairs: [...free, [a, b]] });
    } else {
      // Everything already joined to either end comes too.
      const joined = groups.filter((g) => g.includes(a) || g.includes(b)).flat();
      place([...new Set([...joined, a, b])]);
    }
  };

  const worth = (ids: readonly string[]) => ids.map((id) => byId.get(id)!.p);
  const sum = (list: readonly number[]) => list.reduce((n, p) => n + p, 0);
  // The coins to count on after a wrong check: the part the verdict marks, else the first that does not come out.
  const countOn = (): { label: string; coins: number[] }[] => {
    if (!verdict || verdict.correct || isUnjudged(verdict)) return [];
    const marked = statuses?.indexOf("wrong") ?? -1;
    const pick = <T,>(list: readonly T[], fails: (x: T) => boolean) => (marked >= 0 ? marked : list.findIndex(fails));
    if (task === "group" || task === "split") {
      const groups = (task === "group" ? response.groups : response.piles) ?? [];
      const i = pick(groups, (g) => g.length > 0);
      return groups[i]?.length
        ? [{ label: `${task === "group" ? "Group" : "Pile"} ${i + 1}`, coins: worth(groups[i]!) }]
        : [];
    }
    if (task === "move") return response.after?.length ? [{ label: "After", coins: worth(response.after) }] : [];
    if (task === "left") return [{ label: "the coins", coins: coins.map((c) => c.p) }];
    if (task === "add") {
      const rows = s.rows ?? [];
      const all = rows.map((r) => [...r.coins.map((c) => c.p), ...(response.added?.[r.id] ?? [])]);
      const i = pick(rows, (r) => sum(all[rows.indexOf(r)]!) !== r.target);
      return i >= 0 && all[i] ? [{ label: `Row ${i + 1}`, coins: all[i]! }] : [];
    }
    const holders = s.holders ?? [];
    const of = (n: number) => ({
      label: `${task === "pair" ? "Purse" : "Amount"} ${n + 1}`,
      coins: holders[n]!.coins.map((c) => c.p),
    });
    if (task === "pair") {
      const i = pick(holders, (h) => h.coins.length > 0 && response.totals?.[h.id] !== sum(h.coins.map((c) => c.p)));
      return i >= 0 && holders[i]?.coins.length ? [of(i)] : [];
    }
    if (task === "match") {
      const groups = response.groups ?? [];
      const g = groups[pick(groups, (g) => g.length > 0)] ?? [];
      return g.flatMap((id) => {
        const n = holders.findIndex((h) => h.id === id);
        return holders[n]?.coins.length ? [of(n)] : [];
      });
    }
    return [];
  };
  const message = verdict && !verdict.correct ? verdict.item_messages?.find((m) => m) : undefined;
  const inks = !off && (task === "group" || task === "pair" || task === "match");

  const coinPiece = (id: string) => (
    <Piece key={id} pp={pp} id={id} name={names.get(id) ?? id} disabled={off}>
      <Coin coin={byId.get(id)!} />
    </Piece>
  );
  const pool = (name: string, ids: readonly string[], render = coinPiece) => (
    <Box pp={pp} id="pool" name={name} disabled={off}>
      {ids.map(render)}
    </Box>
  );
  const plain = (list: readonly CoinModelCoin[]) => (
    <span className="flex flex-wrap justify-center gap-1">
      {list.map((c) => (
        <span key={c.id} className="block w-14">
          <Money pence={c.p} />
        </span>
      ))}
    </span>
  );

  let body: React.ReactNode;
  if (task === "group") {
    const groups = response.groups ?? [];
    const used = new Set(groups.flat());
    const worked = s.worked ?? [];
    body = (
      <>
        {worked.length ? (
          <div role="group" aria-label="Example group" className="flex justify-center rounded-surface bg-muted p-2">
            {plain(worked.map((id) => byId.get(id)!))}
          </div>
        ) : null}
        {pool(
          "Coins",
          coins.map((c) => c.id).filter((id) => !used.has(id) && !worked.includes(id)),
        )}
        <div className="grid grid-cols-2 gap-2">
          {groups.map((g, i) => (
            <Box key={i} pp={pp} id={String(i)} name={`Group ${i + 1}`} status={statuses?.[i]} disabled={off}>
              {g.map(coinPiece)}
            </Box>
          ))}
        </div>
        <Button
          variant="outline"
          className="h-(--control-h-touch) self-center"
          disabled={off || groups.length >= Math.max(MAX_GROUPS, s.min_groups ?? 0)}
          onPress={() => setResponse({ groups: [...groups, []] })}
        >
          Add a group
        </Button>
      </>
    );
  } else if (task === "move") {
    const after = response.after ?? [];
    body = (
      <>
        {pool(
          "Before",
          coins.map((c) => c.id).filter((id) => !after.includes(id)),
        )}
        <Box pp={pp} id="after" name="After" status={statuses?.[0]} disabled={off}>
          {after.map(coinPiece)}
        </Box>
      </>
    );
  } else if (task === "split") {
    const piles = response.piles ?? [[], []];
    const entered = response.entered ?? [null, null];
    body = (
      <>
        {pool(
          "Coins",
          coins.map((c) => c.id).filter((id) => !piles.flat().includes(id)),
        )}
        <div className="grid w-full grid-cols-2 gap-2">
          {[0, 1].map((i) => (
            <div key={i} className="grid content-start gap-2">
              {/* The box fills its half: an empty one must still be a target to drop on. */}
              <Box pp={pp} id={String(i)} name={`Pile ${i + 1}`} status={statuses?.[i]} disabled={off}>
                {(piles[i] ?? []).map(coinPiece)}
              </Box>
              <DigitBox
                className="justify-self-center"
                label={`Pile ${i + 1} is worth, in pence`}
                value={entered[i]}
                disabled={off}
                onValue={(n) => setResponse({ ...response, entered: [0, 1].map((j) => (j === i ? n : entered[j]!)) })}
              />
            </div>
          ))}
        </div>
      </>
    );
  } else if (task === "share") {
    const shares = response.shares ?? {};
    const items = s.items ?? [];
    const price = new Map(items.map((i) => [i.id, i.p]));
    const card = (item: string) => (
      <span aria-hidden className="rounded-control border border-border bg-card px-3 py-2 type-title tabular-nums">
        {price.get(item)}p
      </span>
    );
    const taken = new Set(Object.values(shares).flat());
    body = (
      <>
        <Box pp={pp} id="pool" name="Things" disabled={off}>
          {items
            .filter((item) => item.unlimited || !taken.has(item.id))
            .map((item) => (
              <Piece key={item.id} pp={pp} id={item.id} name={`Thing costing ${item.p}p`} disabled={off}>
                {card(item.id)}
              </Piece>
            ))}
        </Box>
        <div className="grid grid-cols-2 gap-2">
          {(s.people ?? []).map((person, i) => (
            <Box key={person} pp={pp} id={person} name={person} status={statuses?.[i]} disabled={off}>
              {(shares[person] ?? []).map((item, k) => (
                <Piece
                  key={k}
                  pp={pp}
                  id={`${person}|${k}`}
                  name={`${person}'s thing ${k + 1}, ${price.get(item)}p`}
                  disabled={off}
                >
                  {card(item)}
                </Piece>
              ))}
            </Box>
          ))}
        </div>
      </>
    );
  } else if (task === "match") {
    const groups = response.groups ?? [];
    const holders = s.holders ?? [];
    const holderPiece = (id: string) => {
      const n = holders.findIndex((h) => h.id === id);
      const h = holders[n]!;
      return (
        <Piece key={id} pp={pp} id={id} name={h.label ?? `Amount ${n + 1}`} disabled={off}>
          {h.coins.length ? plain(h.coins) : <span className="type-title">{h.label ?? `${h.value}p`}</span>}
        </Piece>
      );
    };
    body = (
      <>
        {pool(
          "Amounts",
          holders.map((h) => h.id).filter((id) => !groups.flat().includes(id)),
          holderPiece,
        )}
        <div className="grid grid-cols-2 gap-2">
          {groups.map((g, i) => (
            <Box key={i} pp={pp} id={String(i)} name={`Match ${i + 1}`} status={statuses?.[i]} disabled={off}>
              {g.map(holderPiece)}
            </Box>
          ))}
        </div>
      </>
    );
  } else if (task === "pair") {
    const totals = response.totals ?? {};
    const pairs = response.pairs ?? [];
    body = (
      <div className="grid grid-cols-2 gap-2">
        {(s.holders ?? []).map((h, i) => {
          const pair = pairs.findIndex((p) => p.includes(h.id));
          const target = pp.target(h.id);
          const name = `Purse ${i + 1}`;
          return (
            <div
              key={h.id}
              ref={target.ref}
              data-ink-id={h.id}
              role="group"
              aria-label={pair >= 0 ? `${name}, in pair ${pair + 1}` : name}
              className={cn(
                "flex flex-col items-center gap-2 rounded-t-control rounded-b-overlay border-2 border-foreground p-2",
                statusClass(statuses?.[i]),
              )}
            >
              <svg
                aria-hidden
                data-purse
                viewBox="0 0 48 12"
                className="w-12 fill-none stroke-foreground"
                strokeWidth={2}
              >
                <path d="M2 10C10 2 38 2 46 10M21 3a3 3 0 1 0 .1 0M27 3a3 3 0 1 0 .1 0" />
              </svg>
              <span className="type-label">
                {name}
                {pair >= 0 ? ` · pair ${pair + 1}` : ""}
              </span>
              {h.coins.length ? plain(h.coins) : <span className="type-title">{h.label ?? `${h.value}p`}</span>}
              <DigitBox
                label={`${name} total in pence`}
                value={totals[h.id]}
                disabled={off}
                onValue={(n) => setResponse({ ...response, totals: { ...totals, [h.id]: n } })}
              />
              <Piece pp={pp} id={h.id} name={`Pick ${name}`} disabled={off} ink={false}>
                <span className="type-label">Join</span>
              </Piece>
              {!off && pp.held !== null && pp.held !== h.id ? (
                <Button variant="outline" className="h-(--control-h-touch)" onPress={target.onClick}>
                  Join with {name}
                </Button>
              ) : null}
              {!off && pair >= 0 ? (
                <Button
                  variant="outline"
                  className="h-(--control-h-touch)"
                  onPress={() => setResponse({ ...response, pairs: pairs.filter((_, j) => j !== pair) })}
                >
                  Unjoin {name}
                </Button>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  } else if (task === "add") {
    const added = response.added ?? {};
    body = (
      <>
        <div role="group" aria-label="Coins to add" className="flex flex-wrap justify-center gap-2">
          {(s.addable ?? []).map((p) => (
            <Piece key={p} pp={pp} id={`supply:${p}`} name={`${moneyWords(p)} coin to add`} disabled={off}>
              <span aria-hidden className="block w-14">
                <Money pence={p} />
              </span>
            </Piece>
          ))}
        </div>
        <ol aria-label="Rows" className="flex flex-col gap-3">
          {(s.rows ?? []).map((row, i) => {
            const mine = added[row.id] ?? [];
            const set = (next: number[]) => setResponse({ added: { ...added, [row.id]: next } });
            return (
              <li
                key={row.id}
                ref={pp.target(`row:${row.id}`).ref}
                data-over={pp.target(`row:${row.id}`)["data-over"]}
                className={cn(
                  "flex flex-col gap-2 rounded-surface p-2 data-over:bg-info-subtle",
                  statusClass(statuses?.[i]),
                )}
              >
                <span className="type-label">
                  Row {i + 1}: make {row.target}p
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {plain(row.coins)}
                  {plain(mine.map((p, k) => ({ id: `${k}`, p: p as MoneyValue })))}
                </div>
                <div className="flex flex-wrap gap-2">
                  {(s.addable ?? []).map((p) => (
                    <Button
                      key={p}
                      variant="outline"
                      className="h-(--control-h-touch)"
                      disabled={off || mine.length >= 30}
                      onPress={() => set([...mine, p])}
                    >
                      Add {moneyWords(p)} to row {i + 1}
                    </Button>
                  ))}
                  <Button
                    variant="outline"
                    className="h-(--control-h-touch)"
                    disabled={off || !mine.length}
                    onPress={() => set(mine.slice(0, -1))}
                  >
                    Take back from row {i + 1}
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      </>
    );
  } else {
    body = (
      <>
        <p className="text-center type-title tabular-nums">You pay {s.paid}p</p>
        {plain(coins)}
        <div className="flex justify-center">
          <DigitBox
            label="Money left, in pence"
            value={response.amount}
            disabled={off}
            status={statuses?.[0]}
            onValue={(n) => setResponse({ amount: n })}
          />
        </div>
      </>
    );
  }

  const ghost = (source: string) => {
    const supply = source.startsWith("supply:") ? Number(source.slice(7)) : null;
    if (supply !== null)
      return (
        <span className="block w-14">
          <Money pence={supply as MoneyValue} />
        </span>
      );
    const coin = byId.get(source);
    if (coin) return <Coin coin={coin} />;
    return <span className="size-8 rounded-pill border-2 border-primary bg-info-subtle" />;
  };

  return (
    <div
      ref={root}
      role="group"
      aria-label={label ?? s.instruction}
      className={cn("flex w-full flex-col gap-3", className)}
    >
      <BoardPrompt text={s.instruction} speaker="none" small />
      {inks ? (
        <ToggleButton
          isSelected={drawing}
          onChange={setDrawing}
          className="type-label h-(--control-h-touch) cursor-pointer self-center rounded-control border border-border bg-card px-4 selected:border-primary selected:bg-info-subtle"
        >
          {task === "group" ? "Ring coins with a finger or mouse" : "Draw joins with a finger or mouse"}
        </ToggleButton>
      ) : null}
      <InkGesture onStroke={drawn} active={drawing} disabled={!inks} className="flex flex-col gap-3">
        {body}
      </InkGesture>
      {message ? <p className="type-body text-center">{message}</p> : null}
      {countOn().map((c) => (
        <CountOn key={c.label} label={c.label} coins={c.coins} />
      ))}
      <DragGhost drag={pp.drag} back={back} onReturned={() => setBack(null)}>
        {ghost}
      </DragGhost>
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Coins to group, total, add, move, split or share; reports a response and never judges it. */
export function CoinModelBoard(props: CoinModelBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
