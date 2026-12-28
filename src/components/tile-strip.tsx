import * as React from "react";
import { createPortal } from "react-dom";
import { Trash2, X } from "lucide-react";
import { Button as AriaButton, ToggleButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { usePickPlace } from "./use-pick-place";

// Shared highlight-to-replace, press-again-to-clear/remove, and drag-to-place/reorder tile strip extracted from
// Post Island (`strata-game`) and The Silly Theatre (`strata-game`). Shaped that way because:
// - Both screens share the same child-friendly mental model: tap a placed tile to highlight it (with a danger X
//   badge on hover/focus/touch), tap any choice to replace that highlighted tile in place, or tap the highlighted
//   tile again to take it off (sequence mode) or clear the blank back to empty (blanks mode).
// - Dragging uses `usePickPlace` pointer events rather than React Aria's HTML drag and drop (`useDrag`/`DropZone`),
//   for the same reason `PlaceBoard` documents: HTML drag waits for a long press on touch screens, whereas a child's
//   finger must pick up and move a tile at once. `onPointerDownCapture` sits on the wrapping `<li>` / `<div>` so
//   drag starts before React Aria's `usePress` swallows `pointerdown`.
// - Controls are still React Aria's (`ToggleButton` and `Button`), styled with theme tokens and `selected:`.
//   `@react-aria/utils`'s `filterDOMProps` omits `aria-description` (and `ToggleButton` does not forward
//   `aria-current`), so `SlotToggle` sets both attributes in `useLayoutEffect` just as `Button` sets `aria-busy`.
// - Source and target ids are prefixed (`slot:` / `choice:`) so numeric items or string digits never collide with
//   slot indices inside `usePickPlace`.

/** Moves the item at `from` to `to` (clamped to the array bounds) without mutating `items`. */
export function moveTile<T>(items: readonly T[], from: number, to: number): T[] {
  if (items.length === 0) return [];
  const src = Math.max(0, Math.min(items.length - 1, from));
  const dest = Math.max(0, Math.min(items.length - 1, to));
  if (src === dest) return [...items];
  const next = [...items];
  const [moved] = next.splice(src, 1);
  next.splice(dest, 0, moved!);
  return next;
}

/** One entry in a fixed-template blank strip: either a non-editable tile or an editable blank slot index. */
export type TileTemplatePart<F = string> =
  | { readonly kind: "fixed"; readonly key: string; readonly value: F }
  | { readonly kind: "blank"; readonly key?: string; readonly index: number };

/** Shared props accepted by both sequence and blanks modes of `TileStrip`. */
export type TileStripCommonProps<T> = {
  /** Controlled highlighted slot index (or `null` when appending to the end in sequence mode). */
  picked?: number | null;
  /** Called whenever the highlighted slot index changes by user interaction. */
  onPick?: (index: number | null) => void;
  /** Read-only mode: disables dragging, editing, removal badges, and choices. */
  locked?: boolean;
  /** Distance in px a missed pointer drop may snap to the nearest editable slot centre; default 56. */
  snap?: number;
  /** Stable key for a choice value so pointer drags match choices without colliding with slot indices; default `String`. */
  valueKey?: (value: T) => string;
  /** Floating copy rendered under the pointer while dragging. */
  renderGhost?: (value: T) => React.ReactNode;
  /** Optional `data-testid` placed on the floating drag ghost container. */
  ghostTestId?: string;
  children: React.ReactNode;
};

/** Sequence-mode props for `TileStrip`: a variable-length list with optional `max` and `fixedSlots`. */
export type TileStripSequenceProps<T> = TileStripCommonProps<T> & {
  /** Placed items in order. */
  items: readonly T[];
  slots?: never;
  template?: never;
  /** Maximum number of items that can be placed; hides trailing empty slot and disables appending when full. */
  max?: number;
  /** Fixed number of visible slots (for puzzles such as "only 5 squares"). */
  fixedSlots?: number;
  /** Turns the trailing slot into a click-or-drop removal bin when items exist (and keeps it even when full). */
  dropToRemove?: boolean;
  /** Called with the updated item list and the next highlighted slot index. */
  onChange: (items: T[], picked: number | null) => void;
};

/** Blanks-mode props for `TileStrip`: fixed-length editable blank slots, optionally interleaved with fixed tiles. */
export type TileStripBlanksProps<T, F = T> = TileStripCommonProps<T> & {
  items?: never;
  /** Value in each editable blank slot, or `null` when empty. */
  slots: readonly (T | null)[];
  /** Optional interleaved layout of fixed tiles and blank indices; defaults to one blank slot per entry in `slots`. */
  template?: readonly TileTemplatePart<F>[];
  /** Called with the updated blank slots and the next highlighted blank index. */
  onChange: (slots: (T | null)[], picked: number | null) => void;
};

/** Props of `TileStrip`, discriminated between sequence mode (`items`) and blanks mode (`slots`). */
export type TileStripProps<T, F = T> = TileStripSequenceProps<T> | TileStripBlanksProps<T, F>;

/** Context state returned by `useTileStrip`. */
export type TileStripState<T> = {
  /** Currently highlighted editable slot index, or `null` when none is selected. */
  readonly picked: number | null;
  /** Highlight an editable slot index, or clear selection with `null`. */
  readonly pick: (index: number | null) => void;
  /** Place a choice: replaces the highlighted slot, fills a blank, or appends in sequence mode. */
  readonly choose: (value: T) => void;
  /** Removes the given (or picked, or last) item in sequence mode, or clears the given (or picked, or last filled) blank. */
  readonly remove: (index?: number) => void;
  /** Removes all placed items (sequence mode) or clears every blank back to `null` (blanks mode). */
  readonly clear: () => void;
  /** Whether sequence mode has reached `max` (always `false` in blanks mode). */
  readonly full: boolean;
  /** Whether editing and dragging are disabled. */
  readonly locked: boolean;
};

/** Props of `TileStripTrack`. */
export type TileStripTrackProps<T, F = T> = {
  /** Accessible name of the ordered strip (`<ol aria-label>`). */
  label: string;
  /** Layout classes merged onto the `<ol>`. */
  className?: string;
  /** Marks the ordered list inert (for example during a guided tutorial). */
  inert?: boolean;
  /** Slot index currently being performed or stepped through (`aria-current="step"`). */
  currentIndex?: number;
  /** Optional extra classes merged onto each editable/trailing slot's `<li>`. */
  slotClassName?: (index: number) => string;
  /** Optional extra HTML/data attributes (such as `data-teach`) spread onto each editable/trailing slot's `<li>`. */
  slotProps?: (
    index: number,
  ) => React.LiHTMLAttributes<HTMLLIElement> & { [key: `data-${string}`]: string | number | boolean | undefined };
  /** Accessible name for the trailing bin slot when `dropToRemove` is enabled; default `"Remove item"`. */
  binLabel?: string;
  /** Content inside the trailing bin slot when `dropToRemove` is enabled; defaults to a trash icon. */
  renderBin?: () => React.ReactNode;
  /** Optional extra classes for the trailing bin button when `dropToRemove` is enabled. */
  binClassName?: string;
  /** Renders the content inside a filled editable tile. */
  renderItem: (item: T, index: number) => React.ReactNode;
  /** Accessible name for a filled editable tile. */
  itemLabel: (item: T, index: number) => string;
  /** Optional `data-say` attribute for a filled editable tile. */
  itemSay?: (item: T, index: number) => string;
  /** Optional extra classes for a filled editable tile button (or locked `<span>`). */
  itemClassName?: (item: T, index: number) => string;
  /** Accessible description announced on a highlighted filled tile. */
  removeDescription?: string;
  /** Accessible name for the first trailing empty slot in sequence mode; default `"Next item"`. */
  nextLabel?: string;
  /** Accessible name for extra trailing empty slots when `fixedSlots` is set; default `"Empty slot"`. */
  emptyLabel?: string;
  /** Optional `data-say` attribute on trailing empty slots in sequence mode. */
  emptySay?: string;
  /** Optional extra classes for trailing empty slot buttons in sequence mode. */
  emptyClassName?: string;
  /** Optional content inside the first trailing empty slot in sequence mode. */
  renderNext?: (isEmpty: boolean) => React.ReactNode;
  /** Accessible name for an empty blank slot; default `"Blank N"`. */
  blankLabel?: (blankIndex: number) => string;
  /** Content inside an empty blank slot; default `"?"`. */
  renderBlank?: (blankIndex: number) => React.ReactNode;
  /** Optional extra classes for empty blank slot buttons. */
  blankClassName?: string;
  /** Renders a fixed template tile in blanks mode. */
  renderFixed?: (value: F, position: number) => React.ReactNode;
  /** Optional `data-say` attribute on a fixed template tile. */
  fixedSay?: (value: F, position: number) => string;
  /** Optional extra classes for a fixed template tile. */
  fixedClassName?: string;
  /** Optional press handler for a fixed template tile; when supplied (or with `fixedSay`), renders a button. */
  onFixedPress?: (value: F, position: number) => void;
};

/** Render props passed to a `TileStripChoice` child control. */
export type TileStripChoiceRenderProps = {
  /** Whether the choice cannot be tapped right now (locked, explicitly disabled, or sequence full without a highlight). */
  readonly disabled: boolean;
  /** Click handler that skips the synthetic click following a pointer drag and calls `choose(value)`. */
  readonly onClick: () => void;
};

/** Props of `TileStripChoice`. */
export type TileStripChoiceProps<T> = {
  /** Value placed or substituted when the choice is tapped or dragged onto a slot. */
  value: T;
  /** Disables both tapping and dragging this choice. */
  disabled?: boolean;
  /** Layout classes merged onto the pointer-drag wrapper. */
  className?: string;
  /** Optional extra HTML/data attributes (such as `data-teach`) spread onto the pointer-drag wrapper `<div>`. */
  wrapperProps?: React.HTMLAttributes<HTMLDivElement> & {
    [key: `data-${string}`]: string | number | boolean | undefined;
  };
  /** Renders the choice button with `disabled` and `onClick`. */
  children: (props: TileStripChoiceRenderProps) => React.ReactNode;
};

type InternalContext<T, F> = TileStripState<T> & {
  readonly mode: "sequence" | "blanks";
  readonly items: readonly T[];
  readonly slots: readonly (T | null)[];
  readonly template: readonly TileTemplatePart<F>[] | undefined;
  readonly max: number | undefined;
  readonly fixedSlots: number | undefined;
  readonly spaces: number;
  readonly showBinOnly: boolean;
  readonly isTrailingBin: boolean;
  readonly dropToRemove: boolean;
  readonly valueKey: (value: T) => string;
  readonly registerChoice: (key: string, value: T) => () => void;
  readonly registerSlotRef: (key: string, el: HTMLButtonElement | null) => void;
  readonly captureDragSource: (index: number, value: T) => void;
  readonly pp: ReturnType<typeof usePickPlace>;
};

const TileStripContext = React.createContext<InternalContext<unknown, unknown> | null>(null);

function useInternalTileStrip<T, F>(): InternalContext<T, F> {
  const ctx = React.useContext(TileStripContext);
  if (!ctx) throw new Error("TileStrip components and useTileStrip must be used inside <TileStrip>.");
  return ctx as InternalContext<T, F>;
}

/** Reads the enclosing `TileStrip` state and actions (`picked`, `pick`, `choose`, `remove`, `clear`, `full`, `locked`). */
export function useTileStrip<T = unknown>(): TileStripState<T> {
  const { picked, pick, choose, remove, clear, full, locked } = useInternalTileStrip<T, unknown>();
  return React.useMemo(
    () => ({ picked, pick, choose, remove, clear, full, locked }),
    [picked, pick, choose, remove, clear, full, locked],
  );
}

const SLOT_LI = "rounded-control data-over:ring-4 data-over:ring-primary";
const BASE_TILE =
  "group relative inline-flex cursor-grab touch-none items-center justify-center rounded-control border-2 border-border bg-background px-3 py-1.5 type-label outline-offset-2 transition-state selected:border-primary aria-[current=step]:ring-4 aria-[current=step]:ring-info data-dragging:opacity-30";
const BASE_EMPTY =
  "inline-flex cursor-pointer items-center justify-center rounded-control border-2 border-dashed border-border bg-background px-3 py-1.5 type-label text-muted-foreground outline-offset-2 transition-state selected:border-primary selected:bg-info-subtle selected:text-primary";
const BASE_FIXED =
  "inline-flex items-center justify-center rounded-control border-2 border-transparent bg-muted px-3 py-1.5 type-label text-foreground";
const DEFAULT_GHOST =
  "inline-flex min-h-12 rotate-3 items-center rounded-control border-2 border-primary bg-background px-3 py-1.5 type-label shadow-overlay";

function SlotToggle({
  isSelected,
  ariaLabel,
  ariaCurrent,
  ariaDescription,
  dataSay,
  dataDragging,
  slotRefKey,
  registerSlotRef,
  className,
  onClick,
  children,
}: {
  isSelected: boolean;
  ariaLabel: string;
  ariaCurrent?: "step";
  ariaDescription?: string;
  dataSay?: string;
  dataDragging?: true;
  slotRefKey?: string;
  registerSlotRef?: (key: string, el: HTMLButtonElement | null) => void;
  className: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLButtonElement>(null);
  const setRefs = React.useCallback(
    (el: HTMLButtonElement | null) => {
      ref.current = el;
      if (slotRefKey !== undefined) registerSlotRef?.(slotRefKey, el);
    },
    [slotRefKey, registerSlotRef],
  );
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (ariaCurrent !== undefined) el.setAttribute("aria-current", ariaCurrent);
    else el.removeAttribute("aria-current");
    if (ariaDescription !== undefined) el.setAttribute("aria-description", ariaDescription);
    else el.removeAttribute("aria-description");
  }, [ariaCurrent, ariaDescription]);

  return (
    <ToggleButton
      ref={setRefs}
      isSelected={isSelected}
      aria-label={ariaLabel}
      data-say={dataSay}
      data-dragging={dataDragging}
      onClick={onClick}
      className={className}
    >
      {children}
    </ToggleButton>
  );
}

/** Provider owning highlight-to-replace, press-again-to-clear/remove, and drag-to-place/reorder state for a tile strip and its choices. */
export function TileStrip<T, F = T>(props: TileStripProps<T, F>) {
  const isBlanks = props.slots !== undefined;
  const mode: "sequence" | "blanks" = isBlanks ? "blanks" : "sequence";
  const items = isBlanks ? ([] as readonly T[]) : props.items;
  const slots = isBlanks ? props.slots : ([] as readonly (T | null)[]);
  const template = isBlanks ? props.template : undefined;
  const max = isBlanks ? undefined : props.max;
  const fixedSlots = isBlanks ? undefined : props.fixedSlots;
  const dropToRemove = isBlanks ? false : Boolean(props.dropToRemove);
  const {
    picked: controlledPicked,
    onPick,
    locked = false,
    snap = 56,
    valueKey = String as (value: T) => string,
    renderGhost,
    ghostTestId,
    children,
  } = props;

  const [internalPicked, setInternalPicked] = React.useState<number | null>(() => {
    if (!isBlanks) return null;
    const firstEmpty = slots.findIndex((s) => s === null);
    return firstEmpty >= 0 ? firstEmpty : slots.length > 0 ? 0 : null;
  });
  const rawPicked = controlledPicked !== undefined ? controlledPicked : internalPicked;
  const length = isBlanks ? slots.length : items.length;
  const picked =
    rawPicked !== null && rawPicked >= 0 && rawPicked < length
      ? rawPicked
      : isBlanks && length > 0
        ? Math.max(
            0,
            slots.findIndex((s) => s === null),
          )
        : null;
  React.useEffect(() => {
    if (controlledPicked === undefined && internalPicked !== picked) {
      setInternalPicked(picked);
      onPick?.(picked);
    }
  }, [controlledPicked, internalPicked, picked, onPick]);
  const full = !isBlanks && max !== undefined && items.length >= max;
  const spaces = isBlanks
    ? 0
    : locked || full
      ? 0
      : fixedSlots !== undefined
        ? Math.max(0, fixedSlots - items.length)
        : 1;
  const showBinOnly = Boolean(!isBlanks && dropToRemove && !locked && spaces === 0 && items.length > 0);
  const isTrailingBin = Boolean(
    !isBlanks && dropToRemove && !locked && items.length > 0 && (picked === null || showBinOnly),
  );

  const choicesRef = React.useRef(new Map<string, { value: T; count: number }>());
  const registerChoice = React.useCallback((key: string, value: T) => {
    const existing = choicesRef.current.get(key);
    if (existing && !Object.is(existing.value, value)) {
      throw new Error(`TileStripChoice key "${key}" is shared by distinct values; pass a unique valueKey.`);
    }
    choicesRef.current.set(key, { value, count: (existing?.count ?? 0) + 1 });
    return () => {
      const current = choicesRef.current.get(key);
      if (!current) return;
      if (current.count <= 1) choicesRef.current.delete(key);
      else choicesRef.current.set(key, { value: current.value, count: current.count - 1 });
    };
  }, []);

  const slotRefs = React.useRef(new Map<string, HTMLButtonElement | null>());
  const pendingFocusRef = React.useRef<number | "next" | null>(null);
  const registerSlotRef = React.useCallback((key: string, el: HTMLButtonElement | null) => {
    if (el) slotRefs.current.set(key, el);
    else slotRefs.current.delete(key);
  }, []);

  const dragSourceRef = React.useRef<{ index: number; value: T } | null>(null);
  const captureDragSource = React.useCallback((index: number, value: T) => {
    dragSourceRef.current = { index, value };
  }, []);

  React.useEffect(() => {
    const target = pendingFocusRef.current;
    if (target === null) return;
    pendingFocusRef.current = null;
    const key = target === "next" ? "next" : `slot:${target}`;
    slotRefs.current.get(key)?.focus();
  }, [items.length]);

  const pick = React.useCallback(
    (next: number | null) => {
      if (controlledPicked === undefined) setInternalPicked(next);
      onPick?.(next);
    },
    [controlledPicked, onPick],
  );

  const commitSequence = (nextItems: T[], nextPicked: number | null) => {
    if (controlledPicked === undefined) {
      setInternalPicked(nextPicked);
      if (nextPicked !== picked) onPick?.(nextPicked);
    }
    (props as TileStripSequenceProps<T>).onChange(nextItems, nextPicked);
  };

  const commitBlanks = (nextSlots: (T | null)[], nextPicked: number | null) => {
    if (controlledPicked === undefined) {
      setInternalPicked(nextPicked);
      if (nextPicked !== picked) onPick?.(nextPicked);
    }
    (props as TileStripBlanksProps<T, F>).onChange(nextSlots, nextPicked);
  };

  const choose = (value: T) => {
    if (locked) return;
    if (isBlanks) {
      if (slots.length === 0) return;
      const firstEmpty = slots.findIndex((s) => s === null);
      const target = picked !== null ? picked : firstEmpty >= 0 ? firstEmpty : slots.length - 1;
      const next = slots.with(target, value);
      const nextEmpty = next.findIndex((s) => s === null);
      commitBlanks(next, nextEmpty >= 0 ? nextEmpty : target);
      return;
    }
    if (picked === null && full) return;
    if (picked === null) commitSequence([...items, value], null);
    else commitSequence(items.with(picked, value), picked);
  };

  const remove = (index?: number) => {
    if (locked) return;
    if (isBlanks) {
      const at =
        index !== undefined
          ? index
          : picked !== null && slots[picked] !== null
            ? picked
            : slots.findLastIndex((s) => s !== null);
      if (at < 0 || at >= slots.length || slots[at] === null) return;
      commitBlanks(slots.with(at, null), at);
      return;
    }
    if (items.length === 0) return;
    const at = index ?? picked ?? items.length - 1;
    if (at < 0 || at >= items.length) return;
    const nextLength = items.length - 1;
    pendingFocusRef.current = nextLength > 0 ? Math.min(at, nextLength - 1) : "next";
    commitSequence(items.toSpliced(at, 1), null);
  };

  const clear = () => {
    if (locked) return;
    if (isBlanks)
      commitBlanks(
        slots.map(() => null),
        slots.length > 0 ? 0 : null,
      );
    else commitSequence([], null);
  };

  const pp = usePickPlace({
    locked,
    snap: () => snap,
    onDrop: (sourceId, targetId) => {
      if (locked || !targetId.startsWith("slot:")) return;
      const to = Number(targetId.slice(5));
      if (!Number.isInteger(to)) return;

      if (sourceId.startsWith("choice:")) {
        const entry = choicesRef.current.get(sourceId.slice(7));
        if (!entry) return;
        if (isBlanks) {
          if (to < 0 || to >= slots.length) return;
          const next = slots.with(to, entry.value);
          const nextEmpty = next.findIndex((s) => s === null);
          commitBlanks(next, nextEmpty >= 0 ? nextEmpty : to);
        } else {
          if (to >= items.length && full) return;
          commitSequence(items.toSpliced(to, 1, entry.value), null);
        }
        return;
      }

      if (!sourceId.startsWith("slot:")) return;
      const from = Number(sourceId.slice(5));
      if (!Number.isInteger(from)) return;
      const captured = dragSourceRef.current;
      dragSourceRef.current = null;

      if (isBlanks) {
        if (from === to || from < 0 || from >= slots.length || to < 0 || to >= slots.length) return;
        if (captured && (captured.index !== from || !Object.is(slots[from], captured.value))) return;
        const next = [...slots];
        const tmp = next[from]!;
        next[from] = next[to]!;
        next[to] = tmp;
        const nextEmpty = next.findIndex((s) => s === null);
        commitBlanks(next, nextEmpty >= 0 ? nextEmpty : to);
      } else {
        if (isTrailingBin && to === items.length) {
          if (from >= 0 && from < items.length) {
            if (captured && (captured.index !== from || !Object.is(items[from], captured.value))) return;
            remove(from);
          }
          return;
        }
        const dest = Math.min(to, items.length - 1);
        if (from !== dest && from >= 0 && from < items.length) {
          if (captured && (captured.index !== from || !Object.is(items[from], captured.value))) return;
          commitSequence(moveTile(items, from, dest), null);
        }
      }
    },
  });

  const heldValue = (() => {
    const id = pp.drag?.id;
    if (!id) return undefined;
    if (id.startsWith("choice:")) return choicesRef.current.get(id.slice(7))?.value;
    if (id.startsWith("slot:")) {
      const idx = Number(id.slice(5));
      return isBlanks ? (slots[idx] ?? undefined) : items[idx];
    }
    return undefined;
  })();

  const contextValue = {
    mode,
    items,
    slots,
    template,
    max,
    fixedSlots,
    spaces,
    showBinOnly,
    isTrailingBin,
    dropToRemove,
    valueKey,
    registerChoice,
    registerSlotRef,
    captureDragSource,
    pp,
    picked,
    pick,
    choose,
    remove,
    clear,
    full,
    locked,
  } as InternalContext<unknown, unknown>;

  return (
    <TileStripContext.Provider value={contextValue}>
      {children}
      {heldValue !== undefined &&
        pp.drag !== null &&
        typeof document !== "undefined" &&
        createPortal(
          <span
            aria-hidden
            data-testid={ghostTestId}
            className="pointer-events-none fixed layer-overlay -translate-1/2"
            style={{ left: pp.drag.x, top: pp.drag.y }}
          >
            {renderGhost ? renderGhost(heldValue) : <span className={DEFAULT_GHOST}>{String(heldValue)}</span>}
          </span>,
          document.body,
        )}
    </TileStripContext.Provider>
  );
}

/** Ordered list rendering placed tiles, fixed template words, empty blanks, and trailing empty slots. */
export function TileStripTrack<T, F = T>({
  label,
  className,
  inert,
  currentIndex,
  slotClassName,
  slotProps,
  renderItem,
  itemLabel,
  itemSay,
  itemClassName,
  removeDescription,
  nextLabel = "Next item",
  emptyLabel = "Empty slot",
  emptySay,
  emptyClassName,
  renderNext,
  binLabel = "Remove item",
  renderBin,
  binClassName,
  blankLabel = (i) => `Blank ${i + 1}`,
  renderBlank = () => "?",
  blankClassName,
  renderFixed,
  fixedSay,
  fixedClassName,
  onFixedPress,
}: TileStripTrackProps<T, F>) {
  const {
    mode,
    items,
    slots,
    template,
    spaces,
    showBinOnly,
    isTrailingBin,
    locked,
    picked,
    pick,
    remove,
    registerSlotRef,
    captureDragSource,
    pp,
  } = useInternalTileStrip<T, F>();
  const defaultRemoveDesc = mode === "blanks" ? "Press again to clear" : "Press again to take it off";

  const slotLi = (index: number) => {
    const { className: extraClass, ...rest } = slotProps?.(index) ?? {};
    return { rest, className: cn(SLOT_LI, extraClass, slotClassName?.(index)) };
  };

  const badge = (
    <span
      aria-hidden
      data-remove=""
      className="absolute -end-2.5 -top-2.5 grid size-6 place-items-center rounded-pill bg-danger text-background transition-state group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [&>svg]:size-4"
    >
      <X aria-hidden />
    </span>
  );

  const renderEditableTile = (item: T, index: number, reactKey: string, onClickTile: () => void) => {
    const slotId = `slot:${index}`;
    const target = pp.target(slotId);
    const source = pp.source(slotId);
    const name = itemLabel(item, index);
    const now = currentIndex === index ? "step" : undefined;
    const isPicked = !locked && picked === index;
    const extraClass = itemClassName?.(item, index);

    const li = slotLi(index);
    if (locked) {
      return (
        <li key={reactKey} {...li.rest} className={li.className}>
          <span role="img" aria-label={name} aria-current={now} className={cn(BASE_TILE, "cursor-default", extraClass)}>
            {renderItem(item, index)}
          </span>
        </li>
      );
    }

    return (
      <li
        key={reactKey}
        {...li.rest}
        ref={inert ? undefined : target.ref}
        data-over={inert ? undefined : target["data-over"]}
        onPointerDownCapture={
          inert
            ? undefined
            : (e) => {
                captureDragSource(index, item);
                source.onPointerDown(e);
              }
        }
        onDragStart={(e) => e.preventDefault()}
        className={li.className}
      >
        <SlotToggle
          slotRefKey={slotId}
          registerSlotRef={registerSlotRef}
          isSelected={isPicked}
          ariaLabel={name}
          ariaCurrent={now}
          ariaDescription={isPicked ? (removeDescription ?? defaultRemoveDesc) : undefined}
          dataSay={itemSay?.(item, index)}
          dataDragging={pp.drag?.id === slotId || undefined}
          onClick={() => {
            if (!pp.dragged()) onClickTile();
          }}
          className={cn(BASE_TILE, extraClass)}
        >
          {renderItem(item, index)}
          {isPicked && badge}
        </SlotToggle>
      </li>
    );
  };

  if (mode === "blanks") {
    const parts: readonly TileTemplatePart<F>[] =
      template ?? slots.map((_, index) => ({ kind: "blank" as const, key: `blank-${index}`, index }));
    return (
      <ol aria-label={label} inert={inert} className={cn("flex min-h-14 flex-wrap items-center gap-2", className)}>
        {parts.map((part, position) => {
          if (part.kind === "fixed") {
            const say = fixedSay?.(part.value, position);
            const content = renderFixed ? renderFixed(part.value, position) : String(part.value);
            const isInteractive = fixedSay !== undefined || onFixedPress !== undefined;
            return (
              <li key={part.key}>
                {isInteractive ? (
                  <AriaButton
                    data-say={say}
                    onPress={onFixedPress ? () => onFixedPress(part.value, position) : undefined}
                    className={cn(BASE_FIXED, "cursor-pointer", fixedClassName)}
                  >
                    {content}
                  </AriaButton>
                ) : (
                  <span className={cn(BASE_FIXED, fixedClassName)}>{content}</span>
                )}
              </li>
            );
          }

          const k = part.index;
          const reactKey = part.key ?? `blank-${k}`;
          const value = slots[k] ?? null;
          if (value !== null) {
            return renderEditableTile(value, k, reactKey, () => {
              if (picked === k) remove(k);
              else pick(k);
            });
          }

          const slotId = `slot:${k}`;
          const target = pp.target(slotId);
          const li = slotLi(k);
          return (
            <li
              key={reactKey}
              {...li.rest}
              ref={inert ? undefined : target.ref}
              data-over={inert ? undefined : target["data-over"]}
              className={li.className}
            >
              {locked ? (
                <span
                  role="img"
                  aria-label={blankLabel(k)}
                  className={cn(BASE_EMPTY, "cursor-default", blankClassName)}
                >
                  {renderBlank(k)}
                </span>
              ) : (
                <SlotToggle
                  isSelected={picked === k}
                  ariaLabel={blankLabel(k)}
                  dataSay=""
                  onClick={() => pick(k)}
                  className={cn(BASE_EMPTY, blankClassName)}
                >
                  {renderBlank(k)}
                </SlotToggle>
              )}
            </li>
          );
        })}
      </ol>
    );
  }

  const slotCount = showBinOnly ? 1 : spaces;

  return (
    <ol aria-label={label} inert={inert} className={cn("flex min-h-14 flex-wrap items-center gap-2", className)}>
      {items.map((item, index) =>
        renderEditableTile(item, index, `${index}-${String(item)}`, () => {
          if (picked === index) remove(index);
          else pick(index);
        }),
      )}
      {Array.from({ length: slotCount }, (_, space) => {
        const slotIndex = items.length + space;
        const target = pp.target(`slot:${slotIndex}`);
        const li = slotLi(slotIndex);
        const isBin = space === 0 && isTrailingBin;
        return (
          <li
            key={`space-${slotIndex}`}
            {...li.rest}
            ref={inert ? undefined : target.ref}
            data-over={inert ? undefined : target["data-over"]}
            className={li.className}
          >
            {isBin ? (
              <AriaButton
                ref={(el) => registerSlotRef("next", el)}
                aria-label={binLabel}
                data-say={emptySay}
                onPress={() => remove()}
                className={cn(BASE_EMPTY, binClassName ?? emptyClassName)}
              >
                {renderBin ? renderBin() : <Trash2 aria-hidden />}
              </AriaButton>
            ) : space === 0 ? (
              <SlotToggle
                slotRefKey="next"
                registerSlotRef={registerSlotRef}
                isSelected={picked === null}
                ariaLabel={nextLabel}
                dataSay={emptySay}
                onClick={() => pick(null)}
                className={cn(BASE_EMPTY, emptyClassName)}
              >
                {renderNext?.(items.length === 0)}
              </SlotToggle>
            ) : (
              <AriaButton
                aria-label={emptyLabel}
                data-say={emptySay}
                onPress={() => pick(null)}
                className={cn(BASE_EMPTY, emptyClassName)}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Wraps a deck choice button so it can be tapped or dragged onto any editable slot in the enclosing `TileStrip`. */
export function TileStripChoice<T>({
  value,
  disabled = false,
  className,
  wrapperProps,
  children,
}: TileStripChoiceProps<T>) {
  const { mode, full, locked, picked, choose, valueKey, registerChoice, pp } = useInternalTileStrip<T, unknown>();
  const key = valueKey(value);
  React.useEffect(() => registerChoice(key, value), [registerChoice, key, value]);
  const source = pp.source(`choice:${key}`);
  const isDisabled = Boolean(disabled || locked || (mode === "sequence" && full && picked === null));
  const canDrag = !disabled && !locked;
  const { className: extraClass, ...restWrapper } = wrapperProps ?? {};
  return (
    <div
      role="presentation"
      {...restWrapper}
      className={cn("flex touch-none", extraClass, className)}
      onPointerDownCapture={canDrag ? source.onPointerDown : undefined}
      onDragStart={(e) => e.preventDefault()}
    >
      {children({
        disabled: isDisabled,
        onClick: () => {
          if (!pp.dragged()) choose(value);
        },
      })}
    </div>
  );
}
