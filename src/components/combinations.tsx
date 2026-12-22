import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { X } from "lucide-react";
import { cn } from "../lib/utils";
import { isUnjudged } from "../lib/verdict";
import { useSayOnShow } from "../query/clips";
import { Button } from "./button";
import { ChainRows, type ChainRow } from "./combinations-chain";
import { CoinArt, CombinationArt, combinationItemName, type CombinationItem } from "./combinations-art";
import { DragGhost } from "./drag-ghost";
import type { ExerciseVerdict } from "./exercise-board";
import { usePenGuard } from "./gesture";
import { CheckRow, statusClass, useBoardValue } from "./rule-parts";
import { SayAgain } from "./say-again";
import { usePickPlace, type PickPlace } from "./use-pick-place";

// Keep different ways of sharing, picking, paying or splitting, or write take-away chains
// (`strata.maths.combinations@1`, learning-research spec `tables-and-combinations`). Shaped that way because:
// - A thing is dragged into a basket, or tapped and then the basket tapped; tapped or dragged back to the tray. Coins
//   come from a supply that never runs out.
// - "Keep this way" stores it and empties the tray. A way already kept (or printed) is refused with a cue: the same
//   assignment for a share, the same groups either way round for a split, the same values for picks (tiles for
//   dominoes) and coins. Nothing totals what is in a basket and nothing says how many ways there are.
// - The board never judges; after a wrong check only the server's sentence (and a walk through the learner's own
//   chains) is shown.

/** A way to keep: group id to thing ids for a share or split, else the thing ids or coin values. */
export type CombinationWay = Record<string, string[]> | (string | number)[];

/** `strata.maths.combinations@1` stimulus payload. */
export type CombinationsStimulus = {
  kind: "combinations";
  way: "share" | "pick" | "coins" | "split" | "chain";
  prompt: string;
  instruction?: string;
  items?: readonly CombinationItem[];
  groups?: readonly { id: string; label: string }[];
  target?: number;
  coins?: readonly number[];
  allow_impossible?: boolean;
  given?: readonly (Record<string, readonly string[]> | readonly (string | number)[])[];
  direction?: "down" | "up";
  rows?: readonly ChainRow[];
};

/** The response `check()` reads: `chains` for a chain, else `ways` and `impossible`. */
export type CombinationsResponse = { ways?: CombinationWay[]; impossible?: boolean; chains?: string[][] };

/** Props of `CombinationsBoard`. */
export type CombinationsBoardProps = {
  stimulus: CombinationsStimulus;
  value?: CombinationsResponse;
  onChange?: (next: CombinationsResponse) => void;
  onSubmit?: (response: CombinationsResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

// What makes two ways the same, as the server counts them.
function wayKey(s: CombinationsStimulus, way: unknown): string {
  if (s.way === "share" || s.way === "split") {
    const groups = (s.groups ?? []).map((g) => [...((way as Record<string, string[]>)[g.id] ?? [])].sort().join(","));
    return (s.way === "split" ? groups.sort() : groups).join("|");
  }
  const picked = way as (string | number)[];
  if (s.way === "coins" || s.items?.some((i) => i.art === "domino")) return [...picked].sort().join(",");
  return picked
    .map((id) => s.items?.find((i) => i.id === id)?.value ?? id)
    .sort()
    .join(",");
}

const PIECE =
  "flex min-h-(--control-h-touch) min-w-(--control-h-touch) touch-none cursor-grab items-center justify-center rounded-control border-2 border-border bg-card p-1 outline-offset-2 transition-state press disabled:cursor-default disabled:opacity-50 aria-pressed:border-primary aria-pressed:bg-info-subtle";

function Piece({
  id,
  name,
  pp,
  disabled,
  children,
}: {
  id: string;
  name: string;
  pp: PickPlace;
  disabled: boolean;
  children: React.ReactNode;
}) {
  const source = pp.source(id);
  return (
    // A tap on a piece picks it up; it must not also count as a tap on the basket it lies in.
    <span onPointerDownCapture={source.onPointerDown} onClick={(e) => e.stopPropagation()} className="flex touch-none">
      <AriaButton
        onClick={source.onClick}
        aria-label={name}
        aria-pressed={pp.held === id}
        isDisabled={disabled}
        className={cn(PIECE, "enter-moment")}
      >
        {children}
      </AriaButton>
    </span>
  );
}

function Zone({
  id,
  label,
  action,
  pp,
  disabled,
  children,
}: {
  id: string;
  label: string;
  action: string;
  pp: PickPlace;
  disabled: boolean;
  children: React.ReactNode;
}) {
  const t = pp.target(id);
  return (
    <div
      ref={t.ref}
      onClick={t.onClick}
      data-zone={id}
      data-over={t["data-over"]}
      role="group"
      aria-label={label}
      className="grid min-w-36 flex-1 content-start justify-items-center gap-2 rounded-surface border-2 border-dashed border-foreground p-3 data-[over]:ring-4 data-[over]:ring-primary"
    >
      {/* The keyboard's way to put the held thing here; React Aria's button keeps its click from the zone. */}
      <AriaButton
        onClick={(e) => {
          e.stopPropagation();
          t.onClick();
        }}
        aria-label={action}
        isDisabled={disabled}
        className="press min-h-(--control-h) cursor-pointer rounded-control px-3 type-heading"
      >
        {label}
      </AriaButton>
      <div className="flex min-h-14 flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}

// Where the things not yet placed are. Groups are targets under their own prefix, so no group id can be the tray's.
const TRAY = "tray";
const GROUP = "group:";

function Ways({
  stimulus: s,
  value,
  onChange,
  verdict,
  off,
}: {
  stimulus: CombinationsStimulus;
  value: CombinationsResponse;
  onChange: (next: CombinationsResponse) => void;
  verdict: ExerciseVerdict | null;
  off: boolean;
}) {
  const ways = value.ways ?? [];
  const impossible = value.impossible ?? false;
  const items = s.items ?? [];
  const coins = s.way === "coins";
  const groups =
    s.way === "pick" ? [{ id: "way", label: "This way" }] : coins ? [{ id: "way", label: "Purse" }] : (s.groups ?? []);
  const [place, setPlace] = React.useState<Record<string, string>>({});
  const [purse, setPurse] = React.useState<number[]>([]);
  const [again, setAgain] = React.useState<{ at: number; times: number } | null>(null);
  const stopped = off || impossible;
  const pp = usePickPlace({
    locked: stopped,
    onDrop: (source, target) => {
      setAgain(null);
      if (coins) {
        const [from, what] = source.split(":") as [string, string];
        if (from === "coin" && target === `${GROUP}way` && purse.length < 100) setPurse([...purse, Number(what)]);
        if (from === "held" && target === TRAY) setPurse(purse.filter((_, i) => i !== Number(what)));
        return;
      }
      setPlace((p) => {
        const next = { ...p };
        if (target === TRAY) delete next[source];
        else next[source] = target.slice(GROUP.length);
        return next;
      });
    },
  });
  const inGroup = (g: string) => items.filter((i) => place[i.id] === g);
  const loose = items.filter((i) => !place[i.id]);
  const draft: CombinationWay =
    s.way === "share" || s.way === "split"
      ? Object.fromEntries(groups.map((g) => [g.id, inGroup(g.id).map((i) => i.id)]))
      : coins
        ? [...purse]
        : inGroup("way").map((i) => i.id);
  // A share or split places everything; a pick or a payment needs something.
  const ready = s.way === "share" || s.way === "split" ? loose.length === 0 : (draft as unknown[]).length > 0;
  const given = s.given ?? [];
  const keep = () => {
    const key = wayKey(s, draft);
    if (given.some((w) => wayKey(s, w) === key)) return setAgain({ at: -1, times: (again?.times ?? 0) + 1 });
    const at = ways.findIndex((w) => wayKey(s, w) === key);
    if (at >= 0) return setAgain({ at, times: (again?.times ?? 0) + 1 });
    onChange({ ways: [...ways, draft], impossible: false });
    setPlace({});
    setPurse([]);
    setAgain(null);
  };
  const thing = (i: CombinationItem) => (
    <Piece key={i.id} id={i.id} name={combinationItemName(i)} pp={pp} disabled={stopped}>
      <CombinationArt item={i} />
    </Piece>
  );
  const mini = (way: CombinationWay | NonNullable<CombinationsStimulus["given"]>[number]) => {
    const art = (id: string | number, k: number) => {
      const item = items.find((i) => i.id === id);
      return (
        <span
          key={k}
          role="img"
          className="inline-flex"
          aria-label={coins ? `${id}p` : item ? combinationItemName(item) : String(id)}
        >
          {coins ? <CoinArt value={Number(id)} /> : item && <CombinationArt item={item} />}
        </span>
      );
    };
    if (Array.isArray(way)) return <span className="flex flex-wrap gap-1">{way.map(art)}</span>;
    return (
      <span className="flex flex-wrap gap-3">
        {groups.map((g) => (
          <span key={g.id} className="flex items-center gap-1">
            <span className="type-label">{g.label}:</span>
            {(way as Record<string, readonly string[]>)[g.id]?.map(art)}
            {!(way as Record<string, readonly string[]>)[g.id]?.length && <span className="type-label">none</span>}
          </span>
        ))}
      </span>
    );
  };

  return (
    <div className="grid w-full justify-items-center gap-4">
      {given.length > 0 && (
        <div role="group" aria-label="Already done" className="grid justify-items-center gap-1">
          <span className="type-label">Already done</span>
          {given.map((w, i) => (
            <span key={i} className={cn("rounded-surface bg-muted p-2", again?.at === -1 && "shake")}>
              {mini(w)}
            </span>
          ))}
        </div>
      )}
      <Zone id={TRAY} label={coins ? "Coins" : "Things"} action="Put it back" pp={pp} disabled={stopped}>
        {coins
          ? (s.coins ?? []).map((c) => (
              <Piece key={c} id={`coin:${c}`} name={`${c}p coin`} pp={pp} disabled={stopped}>
                <CoinArt value={c} />
              </Piece>
            ))
          : loose.map(thing)}
      </Zone>
      <div className="flex w-full flex-wrap justify-center gap-3">
        {groups.map((g) => (
          <Zone
            key={g.id}
            id={`${GROUP}${g.id}`}
            label={g.label}
            action={`Put it in ${g.label}`}
            pp={pp}
            disabled={stopped}
          >
            {coins
              ? purse.map((c, i) => (
                  <Piece key={i} id={`held:${i}`} name={`${c}p in the purse`} pp={pp} disabled={stopped}>
                    <CoinArt value={c} />
                  </Piece>
                ))
              : inGroup(g.id).map(thing)}
          </Zone>
        ))}
      </div>
      <DragGhost drag={pp.drag}>
        {(id) => {
          const item = items.find((i) => i.id === id);
          const coin = coins ? (id.startsWith("coin:") ? Number(id.slice(5)) : purse[Number(id.slice(5))]!) : null;
          return (
            <span className={cn(PIECE, "border-primary")}>
              {coin !== null ? <CoinArt value={coin} /> : item && <CombinationArt item={item} />}
            </span>
          );
        }}
      </DragGhost>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" size="lg" disabled={stopped || !ready || ways.length >= 60} onPress={keep}>
          Keep this way
        </Button>
        {s.allow_impossible && (
          <Button
            variant="outline"
            size="lg"
            aria-pressed={impossible}
            disabled={off || (!impossible && ways.length > 0)}
            onPress={() => onChange({ ways: [], impossible: !impossible })}
            className={cn(impossible && "border-2 border-primary bg-info-subtle")}
          >
            Cannot be done
          </Button>
        )}
      </div>
      <p role="status" className="type-body min-h-6">
        {again ? "You have that way already." : ""}
      </p>
      <ol aria-label="Kept ways" className="grid gap-2">
        {ways.map((way, i) => (
          <li
            // The key changes when it is pointed at again, so the cue runs again.
            key={`${i}:${again?.at === i ? again.times : 0}`}
            data-status={verdict?.item_statuses?.[i]}
            className={cn(
              "enter-moment flex items-center justify-between gap-3 rounded-surface border border-border p-2",
              statusClass(verdict?.item_statuses?.[i]),
              again?.at === i && "shake border-2 border-primary",
            )}
          >
            {mini(way)}
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove way ${i + 1}`}
              disabled={off}
              onPress={() => {
                setAgain(null);
                onChange({ ways: ways.filter((_, j) => j !== i), impossible: false });
              }}
            >
              <X aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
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
}: CombinationsBoardProps) {
  const chain = s.way === "chain";
  const [response, setResponse] = useBoardValue<CombinationsResponse>(
    value,
    () => (chain ? { chains: (s.rows ?? []).map(() => []) } : { ways: [], impossible: false }),
    onChange,
  );
  const off = disabled || !!verdict;
  const said = s.instruction ?? s.prompt;
  useSayOnShow(said);
  const guard = usePenGuard();
  return (
    <div
      role="group"
      aria-label={label ?? "Find the ways"}
      className={cn("grid min-w-0 justify-items-center gap-4", className)}
      {...guard}
    >
      <div className="flex items-center gap-2">
        <p className="type-heading">{said}</p>
        <SayAgain text={said} />
      </div>
      {chain ? (
        <ChainRows
          rows={s.rows ?? []}
          down={s.direction !== "up"}
          chains={response.chains ?? []}
          onChains={(chains) => setResponse({ chains })}
          disabled={off}
          wrong={!!verdict && !verdict.correct && !isUnjudged(verdict)}
        />
      ) : (
        <Ways stimulus={s} value={response} onChange={setResponse} verdict={verdict} off={off} />
      )}
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Keep different ways of sharing, picking, paying or splitting, or write take-away chains; never judges. */
export function CombinationsBoard(props: CombinationsBoardProps) {
  // Keyed by the question: what is in the baskets must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
