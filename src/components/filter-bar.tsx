import * as React from "react";
import { SlidersHorizontal } from "lucide-react";
import { useSearchParams } from "react-router";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Field, Input, NativeSelect } from "./field";
import { Popover } from "./popover";
import { Switch } from "./switch";

// A list a person narrows is the same screen again and again: a few choices most people use (a channel,
// an order) in a row, and the rest behind one "More filters" button, so a dozen filters do not make a
// dozen controls. Every choice is in the URL (`?channel=…&sort=…`), because a narrowed list is something
// to link and reload (CLAUDE.md, "Building an app"); the component owns that so a screen does not hand
// write a `URLSearchParams` update per filter. Built from what was already here: `NativeSelect` in a
// `Field` (the platform's picker, best for short lists and touch), `Popover` for the panel, `Switch` for
// an on/off filter that applies at once. React Aria's `Select` was not used: a filter bar is a row of
// short lists where the native picker is the better control on a phone (the stack table's rule).
//
// Found by building it for Tubes' search page (video library: channel, group, order, then source,
// length, uploaded, language, watched, captions, HD). Two things the first version got wrong and this
// one does not: router updates made in one tick do not build on each other (a "Clear" that set each
// param in turn kept only the last), so every change is one update; and a link whose value the options
// do not offer is ignored, but while the options are still loading any value is kept, so the first read
// is already narrowed rather than flashing the whole list.

/** One filter that is a choice from a list. */
export type FilterSelect = {
  /** The search parameter that holds the choice (`?channel=…`). */
  param: string;
  /** The visible label above the select. */
  label: string;
  /** The word for no filter ("Any channel"); choosing it removes the param. */
  any: string;
  /** The choices. An empty list means "not loaded yet": a value in the URL is kept (and sent) until they arrive, so the first read is already narrowed. A list that has loaded and is empty cannot be told apart from that, so an app with no choices leaves the field out. */
  options: { value: string; label: string }[];
  /** Put it in the "More filters" panel instead of the row. */
  more?: boolean;
};

/** A free-text search held in the URL (`?q=…`), in the row before the selects. The URL follows the typing `delay` ms after the last keystroke (or at once on Enter), so a list is not asked for on every key. */
export type FilterSearch = {
  /** The search parameter that holds the text (`?q=…`). */
  param: string;
  /** The visible label above the box. */
  label: string;
  /** Milliseconds after the last keystroke before the URL changes. Default 300. */
  delay?: number;
  /** Placeholder or hint inside the box ("repository, reason or commit"). */
  placeholder?: string;
};

/** One filter that is on or off (`?hd=1`). Always in the panel. */
export type FilterSwitch = { param: string; label: string };

/** Props for `FilterBar`. */
export type FilterBarProps = {
  /** Names the group for screen readers: "Narrow the results". Required. */
  label: string;
  fields: FilterSelect[];
  switches?: FilterSwitch[];
  /** A text search in the row, held in the URL like the choices. */
  search?: FilterSearch;
  /** The panel's name and its button's words. Default "More filters". */
  moreLabel?: string;
  className?: string;
};

/**
 * The choices a URL holds right now, as `{param: value}` (a switch is `"1"`). A value the options do not offer is
 * left out, as if unset; while a field's options are still empty (loading) any value is kept.
 */
export function chosenFilters(
  params: URLSearchParams,
  fields: FilterSelect[],
  switches: FilterSwitch[] = [],
  search?: FilterSearch,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const v = params.get(f.param);
    if (v && (f.options.length === 0 || f.options.some((o) => o.value === v))) out[f.param] = v;
  }
  for (const s of switches) if (params.get(s.param) === "1") out[s.param] = "1";
  const text = search ? params.get(search.param)?.trim() : "";
  if (search && text) out[search.param] = text;
  return out;
}

/** The search box: what is typed stays in the box, and the URL follows `delay` ms after the last keystroke (Enter does not wait). A change of the URL from outside (a link, Back, Clear) is shown in the box. */
function SearchBox({
  search,
  value,
  onCommit,
}: {
  search: FilterSearch;
  value: string;
  onCommit: (text: string) => void;
}) {
  const [typed, setTyped] = React.useState(value);
  // What this box put in the URL, oldest first, until the URL shows it. It may arrive after more was typed, and it is trimmed:
  // taken as a change from outside, it would undo the newer letters, or the space between two words.
  const sent = React.useRef<string[]>([]);
  const commit = React.useRef<(text: string) => void>(onCommit); // the latest one, so a parent that re-renders does not restart the wait
  commit.current = (text) => {
    if (text === value) sent.current = []; // back to what the URL shows: whatever was on its way is called off
    else sent.current.push(text);
    onCommit(text);
  };
  React.useEffect(() => {
    const own = sent.current.indexOf(value);
    // One the URL skipped, overtaken by the next, is forgotten with those before it.
    sent.current = own < 0 ? [] : sent.current.slice(own + 1);
    if (own < 0) setTyped(value);
  }, [value]);
  React.useEffect(() => {
    if (typed.trim() === value) return;
    const t = setTimeout(() => commit.current(typed.trim()), search.delay ?? 300);
    return () => clearTimeout(t);
  }, [typed, value, search.delay]);
  return (
    <Field label={search.label} className="min-w-48">
      <Input
        type="search"
        size="sm"
        value={typed}
        placeholder={search.placeholder}
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            // an IME's Enter picks a candidate: it is not this box's
            e.preventDefault();
            commit.current(typed.trim());
          }
        }}
      />
    </Field>
  );
}

/** A row of filters held in the URL: the main ones as selects, the rest (and every switch) in a "More filters" panel that counts how many are on. */
export function FilterBar({
  label,
  fields,
  switches = [],
  search,
  moreLabel = "More filters",
  className,
}: FilterBarProps) {
  const [params, setParams] = useSearchParams();
  const now = chosenFilters(params, fields, switches, search);
  const change = (changes: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [param, value] of Object.entries(changes)) {
          if (value) next.set(param, value);
          else next.delete(param);
        }
        return next;
      },
      { replace: true },
    );
  const select = (f: FilterSelect, inPanel: boolean) => (
    <Field key={f.param} label={f.label} className={inPanel ? undefined : "min-w-36"}>
      <NativeSelect
        size="sm"
        value={f.options.some((o) => o.value === now[f.param]) ? now[f.param] : ""} // a kept value with no option yet shows "Any", not a blank face
        onChange={(e) => change({ [f.param]: e.target.value || null })}
      >
        <option value="">{f.any}</option>
        {f.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );
  const row = fields.filter((f) => !f.more);
  const panel = fields.filter((f) => f.more);
  const panelParams = [...panel.map((f) => f.param), ...switches.map((s) => s.param)];
  const active = panelParams.filter((p) => now[p]).length;
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap items-end gap-3", className)}>
      {search && (
        <SearchBox
          search={search}
          value={now[search.param] ?? ""}
          onCommit={(text) => change({ [search.param]: text || null })}
        />
      )}
      {row.map((f) => select(f, false))}
      {panelParams.length > 0 && (
        <Popover
          label={moreLabel}
          trigger={
            <Button variant="outline" size="sm">
              <SlidersHorizontal className="size-4" aria-hidden />
              {active ? `${moreLabel} (${active})` : moreLabel}
            </Button>
          }
        >
          <div className="grid gap-3">
            {panel.map((f) => select(f, true))}
            {switches.map((s) => (
              <Switch
                key={s.param}
                label={s.label}
                on={now[s.param] === "1"}
                onChange={(on) => change({ [s.param]: on ? "1" : null })}
              />
            ))}
            {active > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onPress={() => change(Object.fromEntries(panelParams.map((p) => [p, null])))}
              >
                Clear these
              </Button>
            )}
          </div>
        </Popover>
      )}
    </div>
  );
}
