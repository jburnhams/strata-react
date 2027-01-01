import { Delete } from "lucide-react";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { BalancedRow } from "./balanced-row";

// Keys on the screen for any board that has boxes to type in, so an exercise can be done with a mouse alone (Flashtap's
// owner, 2027-01-01: "all rounds should be able to be done fully by mouse - display a number line (or keyboard for
// harder rounds) for any typing input needed"). About twenty boards have such boxes, each with its own draft, so this
// wraps a board and writes into whichever box was last used, as a keyboard does, rather than giving each board keys of
// its own. A press never takes the focus from the box.
// - Whole numbers while the question's are small: a number line to 20, one press for an answer. It never shows how big
//   the answer is: its length comes from the question, and a pad for bigger numbers is always one press away.
// - Bigger numbers: a pad of digits. Words: letters as on a keyboard.
// - The first empty box is ready at once, so one gap takes one press. A board with keys of its own is left to them: its
//   boxes have `inputmode="none"` or `data-own-keys`.

/** The largest number the line goes to; a question with a bigger one gets the pad. */
const LINE = 20;
const BOXES = "input, textarea";
const TYPED = new Set(["text", "number", "search", "tel", "textarea"]);
const DRAWN = new Set(["scene", "figure", "art", "viewBox"]); // sizes and places, not the question's numbers
const LETTERS = ["1234567890", "qwertyuiop", "asdfghjkl'", "zxcvbnm,.-"];
const KEY =
  "press grid min-h-(--control-h-touch) min-w-(--control-h-touch) cursor-pointer place-items-center rounded-control border border-border bg-card px-2 type-title tabular-nums";

type Box = HTMLInputElement | HTMLTextAreaElement;

/** The largest whole number a question shows, for `TypingPad`'s `largest`. */
export function largestNumber(of: unknown): number {
  if (typeof of === "number") return Math.abs(of);
  if (typeof of === "string") return /^\s*[-−]?\d+(\.\d+)?\s*$/.test(of) ? Math.abs(Number(of.replace("−", "-"))) : 0;
  if (Array.isArray(of)) return Math.max(0, ...of.map(largestNumber));
  if (of && typeof of === "object")
    return Math.max(0, ...Object.entries(of).map(([key, value]) => (DRAWN.has(key) ? 0 : largestNumber(value))));
  return 0;
}

const isFree = (el: Box) =>
  TYPED.has(el.type) && !el.disabled && !el.readOnly && el.inputMode !== "none" && el.dataset.ownKeys === undefined;

/** Types as a keyboard does: React hears of a value only through the element's own setter and an `input` event. */
function write(el: Box, text: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, text);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function Key({
  onPress,
  label,
  wide,
  children,
}: {
  onPress: () => void;
  label?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <AriaButton preventFocusOnPress aria-label={label} onPress={onPress} className={cn(KEY, wide && "px-4 type-label")}>
      {children}
    </AriaButton>
  );
}

/** Props of `TypingPad`. */
export type TypingPadProps = {
  /** The board, or anything else with boxes to type in. */
  children: React.ReactNode;
  /** The largest number in the question (`largestNumber`): to 20 there is a number line, over it a pad of digits. */
  largest?: number;
  className?: string;
};

/** Puts a number line, digits or letters under whatever in it has to be typed in, so a mouse is enough. */
export function TypingPad({ children, largest = Infinity, className }: TypingPadProps) {
  const root = React.useRef<HTMLDivElement>(null);
  const [box, setBox] = React.useState<Box | null>(null);
  const current = React.useRef<Box | null>(null);
  const half = React.useRef(""); // "3." in a number box, which holds only whole numbers and gives back ""
  const [pad, setPad] = React.useState(largest > LINE);
  const [capitals, setCapitals] = React.useState(false);

  const use = React.useCallback((next: Box | null) => {
    if (current.current === next) return;
    half.current = "";
    if (current.current) delete current.current.dataset.typingInto;
    if (next) next.dataset.typingInto = "";
    current.current = next;
    setBox(next);
  }, []);
  const boxes = React.useCallback(() => [...(root.current?.querySelectorAll<Box>(BOXES) ?? [])].filter(isFree), []);
  const settle = React.useCallback(() => {
    const free = boxes();
    if (current.current && free.includes(current.current)) return;
    use(free.find((b) => b.value === "") ?? free[0] ?? null);
  }, [boxes, use]);

  // Boxes come and go as a board is answered and marked, which no render of this component tells it.
  React.useLayoutEffect(() => {
    settle();
    const watch = new MutationObserver(settle);
    watch.observe(root.current!, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    return () => watch.disconnect();
  }, [settle]);

  const put = (text: string) => {
    if (!box) return;
    const most = box.maxLength > 0 ? box.maxLength : Infinity;
    const next = text.slice(0, most);
    half.current = box.type === "number" && /[.-]$/.test(next) ? next : "";
    if (!half.current) write(box, next);
  };
  const now = () => half.current || box?.value || "";
  const nextBox = () => {
    const free = boxes();
    const at = free.indexOf(box!);
    const after = [...free.slice(at + 1), ...free.slice(0, at)];
    return after.find((b) => b.value === "") ?? null;
  };
  const onwards = () => {
    const next = nextBox();
    if (next) use(next);
  };
  const choose = (n: number) => {
    put(String(n));
    onwards();
  };
  // A box for one figure (a column sum's) takes a new one in place of the old and, once full, hands on to the next.
  const digit = (d: string) => {
    put(box?.maxLength === 1 ? d : now() + d);
    if (box?.maxLength === 1) onwards();
  };
  // A question with nothing over 5 stays on a shorter, easier line.
  const end = Math.min(largest <= 5 ? 10 : LINE, box?.maxLength === 1 ? 9 : LINE);

  const numbers = box && (box.type === "number" || box.inputMode === "numeric" || box.inputMode === "decimal");
  const erase = (
    <Key label="Delete" onPress={() => put(now().slice(0, -1))}>
      <Delete aria-hidden className="size-5" />
    </Key>
  );
  const onward = boxes().length > 1 && (
    <Key wide onPress={() => use(nextBox() ?? boxes()[(boxes().indexOf(box!) + 1) % boxes().length]!)}>
      Next box
    </Key>
  );

  return (
    <div
      ref={root}
      onFocus={(e) => {
        const el = e.target as unknown as Box;
        if (el.matches(BOXES) && isFree(el)) use(el);
      }}
      className={cn("grid min-w-0 gap-4 [&_[data-typing-into]]:ring-4 [&_[data-typing-into]]:ring-primary", className)}
    >
      {children}
      {box && numbers && !pad && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <BalancedRow label="Number line" gap="gap-y-2">
            {Array.from({ length: end + 1 }, (_, n) => (
              <AriaButton
                key={n}
                preventFocusOnPress
                onPress={() => choose(n)}
                className="press grid min-h-(--control-h-touch) min-w-(--control-h-touch) cursor-pointer justify-items-center border-t-4 border-foreground type-title tabular-nums hover:bg-info-subtle"
              >
                <span aria-hidden className="h-3 w-1 bg-foreground" />
                {n}
              </AriaButton>
            ))}
          </BalancedRow>
          <Key wide onPress={() => setPad(true)}>
            Bigger numbers
          </Key>
        </div>
      )}
      {box && numbers && pad && (
        <div role="group" aria-label="Number pad" className="flex flex-wrap justify-center gap-1">
          {[..."1234567890"].map((d) => (
            <Key key={d} onPress={() => digit(d)}>
              {d}
            </Key>
          ))}
          {(box.type === "number" || box.inputMode === "decimal") && (
            <Key label="point" onPress={() => put(`${now()}.`)}>
              .
            </Key>
          )}
          <Key label="minus" onPress={() => put(now().startsWith("-") ? now().slice(1) : `-${now()}`)}>
            −
          </Key>
          {erase}
          {onward}
        </div>
      )}
      {box && !numbers && (
        <div role="group" aria-label="Keyboard" className="grid justify-items-center gap-1">
          {LETTERS.map((row) => (
            <div key={row} className="flex flex-wrap justify-center gap-1">
              {[...row].map((c) => {
                const key = capitals ? c.toUpperCase() : c;
                return (
                  <Key key={c} label={NAMES[c]} onPress={() => put(now() + key)}>
                    {key}
                  </Key>
                );
              })}
            </div>
          ))}
          <div className="flex flex-wrap justify-center gap-1">
            <Key wide onPress={() => setCapitals(!capitals)}>
              {capitals ? "Small letters" : "Capitals"}
            </Key>
            <Key wide onPress={() => put(`${now()} `)}>
              Space
            </Key>
            {erase}
            {onward}
          </div>
        </div>
      )}
    </div>
  );
}

const NAMES: Readonly<Record<string, string>> = { "'": "apostrophe", ",": "comma", ".": "full stop", "-": "dash" };
