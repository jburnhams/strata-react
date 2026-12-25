import * as React from "react";
import { flushSync } from "react-dom";
import { Delete, X } from "lucide-react";
import { cn } from "../lib/utils";
import { isUnjudged } from "../lib/verdict";
import { Chip } from "./answer-chips";
import { Button } from "./button";
import { Input } from "./field";
import { LatticeFigure, type LatticeFigureData } from "./grid-lattice";
import { MARKED, type ListBoardProps } from "./list-parts";
import { PictureScene, type PictureSceneStimulus } from "./picture-scene";
import { statusClass, useBoardValue, type ItemStatus } from "./rule-parts";
import { SayAgain } from "./say-again";
import { WriteNumber } from "./write-number";

// Typed answers marked whole and exactly (`strata.maths.value_entry@1`, MEP value-entry spec). Shaped that way because
// nothing on screen may say what the answer is:
// - No preset denominator, every unit of the dimension offered, every box the same width, and lists that start empty
//   and grow: a row count, a lone unit or a box cut to length would give the answer away.
// - Strings are sent as typed; reading them is the server's job. A list refuses a repeat by its text alone, and ticks
//   nothing before Check.
// - Numbers have their own keys (a tablet's numeric keyboard has no minus, fraction line or space); words, units and
//   letters use the device keyboard. One set of keys serves the box last used.
// - A wrong verdict does not lock the board: there may be another try.
// - The boxes are native `Input`s, as in the other number boards: React Aria's NumberField formats and clamps.

/** How a box of figures is written: one box, stacked boxes, or stacked boxes with a whole number. */
export type ValueEntryInput = "text" | "fraction" | "mixed";

/** A field's drawing: a scene, a lattice figure, or a picture the app knows by reference. */
export type ValueEntryArt = {
  figure?: LatticeFigureData;
  scene?: PictureSceneStimulus["scene"];
  picture?: string;
  alt: string;
};

/** One answer field, as `strata.maths.value_entry@1` sends it. */
export type ValueEntryField = {
  id: string;
  label?: string;
  art?: ValueEntryArt;
} & (
  | { kind: "number"; input: ValueEntryInput; none_key?: boolean }
  | { kind: "quantity"; input: ValueEntryInput; unit_entry: "choose"; units: readonly string[] }
  | { kind: "quantity"; input: ValueEntryInput; unit_entry: "type" }
  | { kind: "quantity"; input: ValueEntryInput; unit_entry: "fixed"; unit: string }
  | { kind: "set"; input: "list" | "groups"; element: "number" | "digits" | "sequence" | "group" }
  | { kind: "chain"; input: "chain"; rows: number; columns: readonly { input: ValueEntryInput }[] }
  | { kind: "unit" | "text" | "number_words" | "roman" | "step" | "expression"; input: "text" }
);

/** `strata.maths.value_entry@1` stimulus payload. */
export type ValueEntryStimulus = {
  kind: "value_entry";
  prompt: string;
  instruction?: string;
  items: readonly ValueEntryField[];
  art?: ValueEntryArt;
  open_list?: { input: "numbers" | "pairs"; label?: string };
};

/** A chain's cell: typed text, or stacked boxes. */
export type ValueEntryTerm = string | { whole: string | null; num: string | null; den: string | null };

/** What was entered in one field; which keys are present depends on the field's kind and input. */
export type ValueEntryItem = {
  id: string;
  text?: string;
  value?: string;
  unit?: string;
  whole?: string | null;
  num?: string | null;
  den?: string | null;
  members?: (string | string[])[];
  none?: boolean;
  rows?: ValueEntryTerm[][];
};

/** The response `check()` reads. Untouched fields are left out. */
export type ValueEntryResponse = { items: ValueEntryItem[]; extra?: (string | string[])[] };

/** Props of `ValueEntryBoard`. */
export type ValueEntryBoardProps = ListBoardProps<ValueEntryStimulus, ValueEntryResponse> & {
  /** The address of a drawing sent by reference (`art.picture`). */
  art?: (id: string) => string | undefined;
};

type Key = { put: string; face?: string; name?: string };
const DIGITS: Key[] = [..."1234567890"].map((d) => ({ put: d }));
const POINT: Key = { put: ".", name: "point" };
const MINUS: Key = { put: "-", face: "−", name: "minus" };
const SLASH: Key = { put: "/", name: "fraction line" };
const SPACE: Key = { put: " ", face: "space", name: "space" };
const PERCENT: Key = { put: "%", name: "percent" };
const SIGNS: Key[] = [{ put: "+", name: "plus" }, MINUS, { put: "×", name: "times" }, { put: "÷", name: "divided by" }];
const NUMBER_KEYS = [...DIGITS, POINT, MINUS, SLASH, SPACE, PERCENT];
const BOX_KEYS = [...DIGITS, MINUS];

type Typed = {
  name: string;
  value: string;
  set: (next: string) => void;
  /** The keys drawn for this box. */
  keys?: readonly Key[];
  /** The device keyboard stays away: the keys above write everything this box takes. */
  padOnly?: boolean;
  status?: ItemStatus;
  wide?: boolean;
  /** Room for a sentence: a number in words. */
  long?: boolean;
  onEnter?: () => void;
};

const filled = (e: ValueEntryItem) =>
  Boolean(
    e.text ||
    e.value ||
    e.unit ||
    e.whole ||
    e.num ||
    e.den ||
    e.none ||
    e.members?.length ||
    e.rows?.some((r) => r.some((c) => (typeof c === "string" ? c : c.whole || c.num || c.den))),
  );

// A term written as one string ("2 1/4", "1/5"), as a restored or server-built response may hold it, split for the boxes.
const split = (term: string) => {
  const [, whole = null, num = null, den = null] = /^(?:(-?\d+) )?(-?\d+)\/(\d+)$/.exec(term.trim()) ?? [];
  return num === null && /^-?\d+$/.test(term.trim()) ? { whole: term.trim(), num, den } : { whole, num, den };
};

const fold = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
const labels = (text: string) => text.split(/[\s,]+/).filter(Boolean);
const groupKey = (g: readonly string[]) => g.map(fold).sort().join(" ");

function Board({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label,
  className,
  art,
}: ValueEntryBoardProps) {
  const [response, set] = useBoardValue<ValueEntryResponse>(value, () => ({ items: [] }), onChange);
  // What is being typed into a list, before it is added.
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [refused, setRefused] = React.useState<{ key: string; why: string } | null>(null);
  const [active, setActive] = React.useState<string | null>(null);
  const elements = React.useRef(new Map<string, HTMLInputElement>());
  const off = disabled || !!verdict?.correct || isUnjudged(verdict);
  const judged = verdict && !isUnjudged(verdict) ? verdict : null;
  const marked = new Set(judged?.highlight ?? []);
  const statusOf = (id: string, at: number): ItemStatus =>
    judged?.item_statuses?.[at] ?? (marked.has(id) ? "wrong" : undefined);
  // Every box of this render, so the keys and the pen write into the one last used.
  const boxes = new Map<string, Typed>();

  const entry = (id: string): ValueEntryItem => response.items.find((e) => e.id === id) ?? { id };
  const withEntry = (from: ValueEntryResponse, next: ValueEntryItem): ValueEntryResponse => {
    const items = s.items.flatMap((f) => {
      const e = f.id === next.id ? next : from.items.find((x) => x.id === f.id);
      return e && filled(e) ? [e] : [];
    });
    return { ...from, items };
  };
  const put = (next: ValueEntryItem) => set(withEntry(response, next));
  const withExtra = (from: ValueEntryResponse, extra: (string | string[])[]): ValueEntryResponse =>
    extra.length ? { ...from, extra } : { items: from.items };

  const draft = (key: string) => drafts[key] ?? "";
  const setDraft = (key: string, text: string) => {
    setRefused(null);
    setDrafts((d) => ({ ...d, [key]: text }));
  };

  // Adds what is typed in a list's box to the response; null when there is nothing, or it is refused.
  const added = (from: ValueEntryResponse, f: ValueEntryField): ValueEntryResponse | string | null => {
    if (f.kind !== "set") return null;
    const text = draft(f.id);
    if (!text.trim()) return null;
    const now = from.items.find((e) => e.id === f.id);
    const members = now?.members ?? [];
    let member: string | string[] = text;
    if (f.element === "group") {
      member = labels(text);
      if (!member.length) return null;
      if (new Set(member.map(fold)).size !== member.length) return "A letter is in that group twice.";
      const key = groupKey(member);
      if (members.some((m) => Array.isArray(m) && groupKey(m) === key)) return "That group is already in the list.";
    } else if (members.some((m) => typeof m === "string" && fold(m) === fold(text))) {
      return "That one is already in the list.";
    }
    return withEntry(from, { id: f.id, members: [...members, member], none: false });
  };

  const PAIR = ["open_list.0", "open_list.1"] as const;
  const addedExtra = (from: ValueEntryResponse): ValueEntryResponse | string | null => {
    const extra = from.extra ?? [];
    if (s.open_list?.input === "numbers") {
      const text = draft("open_list");
      return text.trim() ? withExtra(from, [...extra, text]) : null;
    }
    const pair = PAIR.map(draft);
    if (!pair.some((t) => t.trim())) return null;
    if (pair.some((t) => !t.trim())) return "Fill in both boxes of the pair.";
    const key = groupKey(pair);
    if (extra.some((p) => Array.isArray(p) && groupKey(p) === key)) return "That pair is already in the list.";
    return withExtra(from, [...extra, pair]);
  };

  const add = (key: string, result: ValueEntryResponse | string | null, used: readonly string[]) => {
    if (typeof result === "string") return setRefused({ key, why: result });
    if (!result) return;
    setRefused(null);
    setDrafts((d) => ({ ...d, ...Object.fromEntries(used.map((u) => [u, ""])) }));
    set(result);
  };

  // Something typed into a list but not added still counts: it is added on Check.
  const submit = () => {
    let out = response;
    const used: string[] = [];
    for (const f of s.items) {
      const next = added(out, f);
      if (typeof next === "string") return setRefused({ key: f.id, why: next });
      if (next) {
        out = next;
        used.push(f.id);
      }
    }
    if (s.open_list) {
      const next = addedExtra(out);
      if (typeof next === "string") return setRefused({ key: "open_list", why: next });
      if (next) {
        out = next;
        used.push("open_list", ...PAIR);
      }
    }
    if (used.length) {
      setDrafts((d) => ({ ...d, ...Object.fromEntries(used.map((u) => [u, ""])) }));
      set(out);
    }
    onSubmit!(out);
  };

  const box = (key: string, b: Typed) => {
    boxes.set(key, b);
    return (
      <Input
        key={key}
        ref={(el: HTMLInputElement | null) => {
          if (el) elements.current.set(key, el);
          else elements.current.delete(key);
        }}
        type="text"
        inputMode={b.padOnly ? "none" : "text"}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={60}
        aria-label={b.status ? `${b.name}, ${b.status === "correct" ? "right" : "not right"}` : b.name}
        aria-invalid={b.status === "wrong" || undefined}
        disabled={off}
        value={b.value}
        onFocus={() => setActive(key)}
        onChange={(e) => b.set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && b.onEnter) b.onEnter();
        }}
        className={cn(
          "h-(--control-h-touch) text-center type-title tabular-nums",
          b.long ? "w-96 max-w-full" : b.wide ? "w-56" : "w-24",
          statusClass(b.status),
        )}
      />
    );
  };

  const stacked = (
    key: string,
    name: string,
    input: ValueEntryInput,
    held: string | { whole?: string | null; num?: string | null; den?: string | null },
    onPart: (next: { whole: string | null; num: string | null; den: string | null }) => void,
    status: ItemStatus,
  ) => {
    const v = typeof held === "string" ? split(held) : held;
    const part = (which: "whole" | "num" | "den", called: string) =>
      box(`${key}.${which}`, {
        name: `${name}, ${called}`,
        value: v[which] ?? "",
        status,
        keys: BOX_KEYS,
        padOnly: true,
        set: (text) =>
          onPart({ whole: v.whole ?? null, num: v.num ?? null, den: v.den ?? null, [which]: text || null }),
      });
    return (
      <span className="inline-flex items-center gap-2">
        {input === "mixed" && part("whole", "whole number")}
        <span className="inline-grid justify-items-center gap-1">
          {part("num", "top number")}
          <span aria-hidden className="h-0.5 w-full bg-foreground" />
          {part("den", "bottom number")}
        </span>
      </span>
    );
  };

  const drawing = (a: ValueEntryArt) => {
    if (a.figure) return <LatticeFigure figure={a.figure} alt={a.alt} />;
    if (a.scene)
      return (
        <PictureScene
          scene={a.scene}
          alt={a.alt}
          disabled
          className="w-full max-w-md"
          // An object node may name the app's own picture (`props.art`).
          art={(node) => (typeof node.props?.art === "string" ? art?.(node.props.art) : undefined)}
        />
      );
    const src = a.picture ? art?.(a.picture) : undefined;
    return src ? (
      <img src={src} alt={a.alt} className="max-h-64 max-w-full object-contain" />
    ) : (
      <p className="rounded-control border-2 border-dashed border-border p-3 type-body-sm">{a.alt}</p>
    );
  };

  const note = (key: string) =>
    refused?.key === key && (
      <p role="alert" className="type-body-sm text-danger">
        {refused.why}
      </p>
    );

  const chips = (name: string, list: readonly (string | string[])[], remove: (at: number) => void, joiner = " ") =>
    list.length > 0 && (
      <ul aria-label={`${name}, your list`} className="flex flex-wrap justify-center gap-2">
        {list.map((m, i) => {
          const text = Array.isArray(m) ? m.join(joiner) : m;
          return (
            <li
              key={i}
              className="flex items-center gap-1 rounded-control border border-border bg-card pl-3 type-title tabular-nums enter-moment"
            >
              {text}
              <Button variant="ghost" aria-label={`Remove ${text}`} disabled={off} onPress={() => remove(i)}>
                <X aria-hidden />
              </Button>
            </li>
          );
        })}
      </ul>
    );
  const openName = s.open_list?.label ?? (s.open_list?.input === "pairs" ? "More pairs" : "More numbers");

  const field = (f: ValueEntryField, at: number) => {
    const e = entry(f.id);
    const name = f.label ?? (s.items.length > 1 ? `Answer ${at + 1}` : "Answer");
    const status = statusOf(f.id, at);
    const typed = (key: "text" | "value", extra: Partial<Typed> = {}) =>
      box(f.id, {
        name,
        value: e[key] ?? "",
        status,
        // Typing replaces "no number" and, for a quantity written whole, keeps nothing else.
        set: (text) => put({ id: f.id, [key]: text, ...(e.unit ? { unit: e.unit } : {}) }),
        ...extra,
      });
    const figures = { keys: NUMBER_KEYS, padOnly: true };
    let control: React.ReactNode;
    switch (f.kind) {
      case "number":
        control = (
          <>
            {f.input === "text"
              ? typed("text", figures)
              : stacked(f.id, name, f.input, e.text ?? e, (v) => put({ id: f.id, ...v }), status)}
            {f.none_key && (
              <Chip
                on={!!e.none}
                disabled={off}
                label={`${name}, no number`}
                onPress={() => put({ id: f.id, none: !e.none })}
              >
                – no number
              </Chip>
            )}
          </>
        );
        break;
      case "quantity": {
        if (f.unit_entry === "type") {
          control = typed("text", { wide: true });
          break;
        }
        const written =
          f.input === "text"
            ? typed("value", figures)
            : stacked(
                f.id,
                name,
                f.input,
                e,
                (v) => put({ id: f.id, ...v, ...(e.unit ? { unit: e.unit } : {}) }),
                status,
              );
        const pounds = f.unit_entry === "fixed" && f.unit === "£";
        control = (
          <>
            {pounds && <span className="type-title">£</span>}
            {written}
            {f.unit_entry === "fixed" && !pounds && <span className="type-title">{f.unit}</span>}
            {f.unit_entry === "choose" && (
              <span role="group" aria-label={`${name}, unit`} className="flex flex-wrap justify-center gap-1">
                {f.units.map((u) => (
                  <Chip
                    key={u}
                    on={e.unit === u}
                    disabled={off}
                    label={`${name}, unit ${u}`}
                    onPress={() => put({ ...e, unit: e.unit === u ? undefined : u })}
                  >
                    {u}
                  </Chip>
                ))}
              </span>
            )}
          </>
        );
        break;
      }
      case "set": {
        const members = e.members ?? [];
        const groups = f.element === "group";
        const addThis = () => add(f.id, added(response, f), [f.id]);
        control = (
          <div className={cn("grid justify-items-center gap-2 rounded-control p-2", statusClass(status))}>
            {chips(name, members, (i) => put({ id: f.id, members: members.filter((_, k) => k !== i), none: false }))}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {box(f.id, {
                name: groups ? `${name}, one group` : `${name}, one to add`,
                value: draft(f.id),
                set: (text) => setDraft(f.id, text),
                onEnter: addThis,
                wide: groups || f.element === "sequence",
                ...(f.element === "number"
                  ? figures
                  : f.element === "digits"
                    ? { keys: [...DIGITS, SPACE], padOnly: true }
                    : {}),
              })}
              <Button
                variant="outline"
                aria-label={`Add to ${name}`}
                disabled={off || !draft(f.id).trim()}
                onPress={addThis}
              >
                Add
              </Button>
              <Chip
                on={!!e.none}
                disabled={off}
                label={`${name}, there are none`}
                onPress={() => {
                  setDraft(f.id, "");
                  put({ id: f.id, members: [], none: !e.none });
                }}
              >
                There are none
              </Chip>
            </div>
            {groups && <p className="type-caption">One group at a time, with a space between letters.</p>}
            {note(f.id)}
          </div>
        );
        break;
      }
      case "chain": {
        const blank = (input: ValueEntryInput): ValueEntryTerm =>
          input === "text" ? "" : { whole: null, num: null, den: null };
        const rows = Array.from({ length: f.rows }, (_, r) =>
          f.columns.map((c, k) => e.rows?.[r]?.[k] ?? blank(c.input)),
        );
        const putCell = (r: number, k: number, term: ValueEntryTerm) =>
          put({ id: f.id, rows: rows.map((row, i) => row.map((old, j) => (i === r && j === k ? term : old))) });
        control = (
          <div className={cn("grid gap-3 rounded-control p-2", statusClass(status))}>
            {rows.map((row, r) => (
              <div
                key={r}
                role="group"
                aria-label={`${name}, row ${r + 1}`}
                className="flex flex-wrap items-center justify-center gap-2"
              >
                {f.columns.map((c, k) => {
                  const cell = `${name}, row ${r + 1}, column ${k + 1}`;
                  const term = row[k]!;
                  return (
                    <React.Fragment key={k}>
                      {k > 0 && <span className="type-title">=</span>}
                      {c.input === "text"
                        ? box(`${f.id}.${r}.${k}`, {
                            name: cell,
                            value: typeof term === "string" ? term : "",
                            set: (text) => putCell(r, k, text),
                            ...figures,
                          })
                        : stacked(`${f.id}.${r}.${k}`, cell, c.input, term, (v) => putCell(r, k, v), undefined)}
                    </React.Fragment>
                  );
                })}
              </div>
            ))}
          </div>
        );
        break;
      }
      case "step":
        control = typed("text", { keys: [...SIGNS, ...DIGITS, POINT, SLASH], padOnly: true });
        break;
      case "expression":
        control = typed("text", { keys: SIGNS.slice(0, 3), wide: true });
        break;
      case "text":
        control = typed("text", { keys: SIGNS, wide: true });
        break;
      case "number_words":
        control = typed("text", { long: true });
        break;
      default:
        control = typed("text", { wide: true });
    }
    return (
      <div
        key={f.id}
        role="group"
        aria-label={name}
        data-item={f.id}
        className={cn("flex max-w-full flex-col items-center gap-2 rounded-surface p-1", marked.has(f.id) && MARKED)}
      >
        {f.art && drawing(f.art)}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {f.label && <span className="type-title">{f.label}</span>}
          {control}
        </div>
      </div>
    );
  };

  const open = () => {
    const extra = response.extra ?? [];
    const pairs = s.open_list!.input === "pairs";
    const used = pairs ? PAIR : (["open_list"] as const);
    const addThis = () => add("open_list", addedExtra(response), used);
    const status = statusOf("open_list", s.items.length);
    return (
      <div
        role="group"
        aria-label={openName}
        className={cn(
          "grid justify-items-center gap-2 rounded-surface p-2",
          statusClass(status),
          marked.has("open_list") && MARKED,
        )}
      >
        <p className="type-label">{openName}</p>
        {chips(
          openName,
          extra,
          (i) =>
            set(
              withExtra(
                response,
                extra.filter((_, k) => k !== i),
              ),
            ),
          " and ",
        )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {used.map((key, i) => (
            <React.Fragment key={key}>
              {i > 0 && <span className="type-title">and</span>}
              {box(key, {
                name: pairs ? `${openName}, ${i ? "second" : "first"} of the pair` : `${openName}, one to add`,
                value: draft(key),
                set: (text) => setDraft(key, text),
                onEnter: addThis,
                ...(pairs ? {} : { keys: NUMBER_KEYS, padOnly: true }),
              })}
            </React.Fragment>
          ))}
          <Button
            variant="outline"
            aria-label={`Add to ${openName}`}
            disabled={off || !used.some((k) => draft(k).trim())}
            onPress={addThis}
          >
            Add
          </Button>
        </div>
        {note("open_list")}
      </div>
    );
  };

  const fields = s.items.map(field);
  const list = s.open_list && open();
  const current = active !== null && boxes.has(active) ? active : [...boxes].find(([, b]) => b.keys)?.[0];
  const target = current === undefined ? undefined : boxes.get(current);

  // At the caret of the box, which keeps the caret after what was written.
  const type = (text: string | null) => {
    const el = elements.current.get(current!);
    const now = target!.value;
    const from = el?.selectionStart ?? now.length;
    const to = el?.selectionEnd ?? now.length;
    const start = text === null && from === to ? Math.max(0, from - 1) : from;
    const next = (now.slice(0, start) + (text ?? "") + now.slice(to)).slice(0, 60);
    flushSync(() => {
      setActive(current!);
      target!.set(next);
    });
    el?.setSelectionRange(start + (text?.length ?? 0), start + (text?.length ?? 0));
  };

  return (
    <div
      role="group"
      aria-label={label ?? s.prompt}
      className={cn("mx-auto flex w-full max-w-3xl flex-col items-center gap-4", className)}
    >
      <div className="flex items-center gap-2">
        <SayAgain text={s.prompt} />
        <p className="type-heading">{s.prompt}</p>
      </div>
      {s.art && drawing(s.art)}
      <div className="flex w-full flex-wrap items-end justify-center gap-4">{fields}</div>
      {list}
      {!off && target?.keys && (
        <>
          <div
            role="group"
            aria-label={`Keys for ${target.name}`}
            className="flex max-w-lg flex-wrap justify-center gap-1"
          >
            {target.keys.map((k) => (
              <Button
                key={k.put}
                variant="outline"
                aria-label={k.name ?? k.put}
                className="h-(--control-h-touch) min-w-12 type-title"
                onPress={() => type(k.put)}
              >
                {k.face ?? k.put}
              </Button>
            ))}
            <Button
              variant="outline"
              aria-label="delete"
              className="h-(--control-h-touch) min-w-12"
              onPress={() => type(null)}
            >
              <Delete aria-hidden />
            </Button>
          </div>
          {target.padOnly && target.keys.includes(DIGITS[0]!) && (
            <WriteNumber into={target.name} disabled={off} onUse={(d) => type(d)} />
          )}
        </>
      )}
      {onSubmit && (
        <Button variant="default" size="lg" disabled={off} onPress={submit}>
          Check
        </Button>
      )}
    </div>
  );
}

/** Typed answers: numbers, stacked fractions, quantities with units, lists of any length, chains and words. */
export function ValueEntryBoard(props: ValueEntryBoardProps) {
  return <Board key={JSON.stringify(props.stimulus)} {...props} />;
}
