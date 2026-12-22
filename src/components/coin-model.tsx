import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { Money, moneyWords, type MoneyValue } from "./money";
import { CheckRow, DigitBox, statusClass, useBoardValue, type ItemStatus } from "./rule-parts";
import { usePickPlace, type PickPlace } from "./use-pick-place";

// Group, total, add, move and split coins (`strata.maths.coin_model@1`). Coins are `Money` (not `PictureScene` coins:
// these are moved between named boxes, and each needs its own button for tap and keyboard). Shaped that way because:
// - One gesture for every moving task, `usePickPlace`: tap a coin then "Put in …", or drag it onto a box.
// - No total is ever printed; where the answer is a number it is typed.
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
}: {
  pp: PickPlace;
  id: string;
  name: string;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <AriaButton
      {...pp.source(id)}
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
  const off = disabled || !!verdict;
  const statuses = verdict?.item_statuses;
  const { task } = s;
  const coins = s.coins ?? [];
  const byId = new Map(coins.map((c) => [c.id, c]));
  const nameOf = (c: CoinModelCoin, i: number) => `${moneyWords(c.p)} coin ${i + 1}`;
  const names = new Map(coins.map((c, i) => [c.id, nameOf(c, i)]));

  // Sources are coin, holder or item ids; a copy already in a person's box is "person|index".
  const pp = usePickPlace({
    locked: off,
    onDrop: (source, to) => {
      if (task === "group" || task === "match") {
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
              role="group"
              aria-label={pair >= 0 ? `${name}, in pair ${pair + 1}` : name}
              className={cn(
                "flex flex-col items-center gap-2 rounded-surface border border-border p-2",
                statusClass(statuses?.[i]),
              )}
            >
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
              <Piece pp={pp} id={h.id} name={`Pick ${name}`} disabled={off}>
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
      <ol aria-label="Rows" className="flex flex-col gap-3">
        {(s.rows ?? []).map((row, i) => {
          const mine = added[row.id] ?? [];
          const set = (next: number[]) => setResponse({ added: { ...added, [row.id]: next } });
          return (
            <li key={row.id} className={cn("flex flex-col gap-2 rounded-surface p-2", statusClass(statuses?.[i]))}>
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
    );
  } else {
    body = (
      <>
        <p className="text-center type-title tabular-nums">Paid {s.paid}p</p>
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

  return (
    <div role="group" aria-label={label ?? s.instruction} className={cn("flex w-full flex-col gap-3", className)}>
      <p className="type-body">{s.instruction}</p>
      {body}
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Coins to group, total, add, move, split or share; reports a response and never judges it. */
export function CoinModelBoard(props: CoinModelBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
