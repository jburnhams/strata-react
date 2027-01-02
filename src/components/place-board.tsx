import * as React from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { Button as AriaButton, ToggleButton } from "react-aria-components";
import { captionInTile, pictureInTile, useBeckon } from "../lib/beckon";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Status } from "./status";
import { usePickPlace } from "./use-pick-place";

// Answering by putting pictures in places: "Put 4 apples in the basket", "Put the numbers in
// order", "Match each capital to its small letter", "Sort the pictures by their first sound".
// Flashtap's placing rounds (give-N, sequence, match pairs, sort), Jonathan 2026-11-22: "add
// components to strata react as needed". `ChoiceGrid` answers one question with one tap and closes;
// here an answer is an arrangement, built up and changed freely until the app checks it.
//
// The gesture itself, held piece, drag, the target under the pointer, is `usePickPlace`'s (it was written here first and taken
// out for the boards that followed; `SceneBoard` shares it): this file keeps what is the board's own, the pile with its
// gaps, the places' room, the copy of the piece under the pointer, a full place sending its piece back, and focus following.
//
// Three gestures, one model (Flashtap's owner, 2026-11-28: drag as well as taps, "picked up" far more of a visual
// clue, one tap for a single basket, and nothing moving round during the round):
// - Two taps: tap a piece to pick it up, tap a place to put it there. Tap the piece again to put it down where it
//   was; a placed piece that is picked up can be put back by tapping the gap it left in the pile ("Put 5 back").
//   The same two presses work by touch, mouse, keyboard (Tab, Enter or Space) and screen reader. A place with a
//   `limit` that is full still takes a piece: the one there goes back to the pile (the owner, 2026-11-28: in an
//   order, "allow an item to be placed on top of an existing one which then automatically puts back the one
//   currently there"), and the place's name says so ("Put 9 in second in place of 4").
// - One tap, when there is only one place (give a number: "Put 4 apples in the basket"): there is nowhere else to
//   put a piece, so picking it up first is a step for nothing. A tap in the pile puts it in the place, a tap on a
//   placed piece takes it out again (a big X over it on hover says so), and each is named for what it does.
// - Drag, by pointer: press a piece and move it, and it follows the finger or mouse until it is let go over a place
//   (or the pile, to put it back). Nothing to learn for a child who drags, nothing in the way of one who taps.
//
// React Aria first, checked rather than assumed: its drag and drop (`useDrag`, `DropZone`, `useDragAndDrop`) is the
// HTML drag events (react-aria `dnd/useDrag.mjs` sets `draggable: 'true'` and starts in `onDragStart`), which a touch
// screen starts only after a long press (iPad Safari, Android Chrome), and a plain tap never enters a "holding" state.
// A child presses and moves at once, so the drag is ours: pointer events from the press, a copy of the piece under
// the pointer (portalled, so no ancestor clips it), and the place under it found from the places' rectangles (no
// `elementFromPoint`, which jsdom lacks). The controls are still React Aria's: each piece a `ToggleButton`
// (`aria-pressed` while held), or a `Button` when one tap places it, each place a `Button`. A drag is the pointer's
// path only; keyboard and screen reader keep the taps. A piece takes `touch-action: none` while it can move, so a
// drag on a touch screen moves the piece, not the page.
//
// Picked up is blue, the info role, so it is neutral (it says nothing about right or wrong): the held piece gets a
// thick info ring and tint and its word, and every place that would take it the same ring, so the eye goes from one
// to the other; the place under a dragged piece is tinted too. Rings, not wider borders, so nothing moves by a pixel.
//
// Nothing moves round while the learner works (the owner, 2026-11-28: "the board should stay constant, just pieces
// move"): the held word sits over the foot of its piece, the Check keeps its room once the board locks, and the pile keeps a slot for every piece in its order: a piece that
// is out of it leaves an empty dashed gap of its size, so the pile's rows, sizes and order are the same from the first
// tap to the check; each place keeps room for as many pieces as it can hold (its `limit`, else every piece) from the
// start, so a place does not grow when it is filled. `beckon` pulses the pile's pieces one at a time while none is held, and
// `stretch` shares the rows out, as on ChoiceGrid (`src/lib/beckon.ts`). A piece's picture is capped at 75% of the
// piece, so an app that grows the picture step on a wide screen cannot push it out.
//
// Places are disabled while nothing is held, so the Tab order is the pieces until one is picked
// up, then the places that can take it; a place's name then says what will happen ("Put apple in
// the basket"). After a move, focus follows the piece to where it went, so a keyboard user carries
// on from there. The board never decides anything: `placement` and `onMove` are the app's (it may
// refuse, swap a full place's piece back to the pile, or count), and so is the check: `check` draws its button,
// big (`Button size="lg"`, a tick either side of the word) and under the places, while the board is not locked (then
// it holds its room, invisible). Where a round has a set number of answers, `check.untilPlaced` greys it out until the
// pile is empty (Flashtap's owner, 2026-11-28: "where a set number of answers are needed ... grey out the check button
// until all are done"); it is the board's, not the app's, because the board already knows where every piece is. After
// one, `placeState` marks a place `right` or `wrong` with its word (`marks`, required, so a state is
// never colour alone); wrong is neutral, never red (Flashtap's spec, §17: a mistake is not
// punished). `locked` ends the round: nothing moves.
//
// Every grid a piece sits in, down to its own wrapper, is `items-start`, never the default stretch (the places' row
// alone stretches, so places side by side keep one height): a piece is a size container (`@container`, for its
// picture's `cqi` cap) and `aspect-square`, and a stretched one is laid out again at its row's height, re-running its
// container query, once more for every grid around it. With three pieces in the basket a layout took over a second in
// Chromium, and every tap and beckon waited behind one (Flashtap's owner, 2026-11-28: "click to put in basket waits a
// good couple of seconds"); now it is a millisecond (`tests/integration/place-board-layout.test.ts`). A piece's height
// is its width either way, so nothing on screen moves.
//
// Sizes are for small fingers, as `ChoiceGrid`: pieces at least 96px square (a place holds several,
// so they are a step smaller than a choice tile but twice the 44px minimum; 72px once placed), places
// at least 160px wide with a 120px target. Pictures use `type-picture`; a word is made smaller by its length to fit.
//
// For a learner who cannot read a piece's word yet (the owner, 2026-11-29), as on ChoiceGrid: `renderCaption` puts a
// line under each piece's picture, `onHover` and `onHoverPlace` let the app say a piece's word or a place's name when
// a mouse comes over it, and `reading` lights the piece being read aloud (`useReadAloud`), with beckoning paused.

// Words as pieces (issue #529, Flashtap's sentence rounds, 2026-12-11): `tile="word"` draws each piece as a tile as wide as
// its word (a row of them wraps, as words do) instead of a square, in `type-heading`, and lays the places out as a row
// of slots, each one as wide as the longest piece so a filled slot never pushes its neighbour. Everything else is the
// same board: two taps, a drag, the one-in-a-place `limit`, Check greyed until all are placed. Nothing in a word tile
// is sized by the tile (there is no picture to fit), so the container-query cap on a picture is not applied. `onPick`
// tells the app a piece was picked up (by a tap or a drag), so it can say the word then, as a child who cannot read it
// yet needs ("a tile's word said when picked up"); `SentenceBuilder` is this board with a sentence's words.

// A basket is drawn round its pieces (`basket`, Flashtap, 2027-01-01): "Put 3 ducks in the basket" showed a picture of a
// basket with the ducks landing on the page under it, in a dashed box, and a reviewer could not tell what "in" was. The
// woven front overlaps the foot of the pieces, so they stand in it; it takes no presses, so a piece behind it is still
// tapped out. It is drawn here, not from a picture, as no picture widens to hold ten things.

const WEAVE_W = 56;
const WEAVE_H = 22;
const BASKET_SIDE = 64; // either side of the pieces, for the handles

/** The woven front of a basket, as wide as its box: a handle at each end, a rim, and rows of strips like bricks. */
function BasketFront() {
  const id = React.useId();
  const handle = "absolute -top-10 size-14 rounded-pill border-8 border-warning";
  return (
    <span aria-hidden data-basket className="relative block w-full">
      <span className={cn(handle, "left-2")} />
      <span className={cn(handle, "right-2")} />
      <span className="relative block h-5 rounded-pill bg-warning" />
      <svg
        className="relative mx-auto -mt-1 block h-24 w-[96%]"
        style={{ clipPath: "polygon(0 0, 100% 0, 94% 100%, 6% 100%)" }}
      >
        <defs>
          <pattern id={id} width={WEAVE_W} height={WEAVE_H * 2} patternUnits="userSpaceOnUse">
            <rect width={WEAVE_W} height={WEAVE_H * 2} className="fill-warning" />
            {/* The second row starts half a strip along, and comes round the edge of the tile. */}
            {[
              [0, 0],
              [-WEAVE_W / 2, 1],
              [WEAVE_W / 2, 1],
            ].map(([x = 0, row = 0]) => (
              <rect
                key={`${x},${row}`}
                x={x + 2}
                y={row * WEAVE_H + 2}
                width={WEAVE_W - 4}
                height={WEAVE_H - 4}
                rx={8}
                className="fill-warning-subtle"
              />
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
    </span>
  );
}

/** A place after the app has checked the arrangement: not checked, or right or wrong. */
export type PlaceState = "open" | "right" | "wrong";

/** Props of `PlaceBoard`. */
export type PlaceBoardProps<P, S> = {
  /** Names the board: the question ("Put the numbers in order"). */
  label: string;
  pieces: P[];
  pieceKey: (piece: P) => string;
  /** What a piece is, for its name ("apple", "5"). Never drawn: the picture is the piece. */
  pieceLabel: (piece: P) => string;
  /** The piece's picture: an emoji, a numeral or an `<img alt="">`. */
  renderPiece: (piece: P) => React.ReactNode;
  places: S[];
  placeKey: (place: S) => string;
  /** The place's name ("the basket", "first", "A"), used in "Put apple in the basket". */
  placeLabel: (place: S) => string;
  /** What the place shows as its target. Default: `placeLabel` as text. */
  renderPlace?: (place: S) => React.ReactNode;
  /** Where each piece is: piece key to place key. A piece with no entry is in the pile. */
  placement: Readonly<Record<string, string | undefined>>;
  /** The learner asked to move a piece to a place, or back to the pile (`null`). The app applies it, or not. */
  onMove: (pieceKey: string, placeKey: string | null) => void;
  /** Names the pile of pieces not yet placed ("Apples", "Numbers"). */
  pileLabel: string;
  /** Each place's state after the app checked the arrangement. Default: every place `open`. */
  placeState?: (place: S) => PlaceState;
  /** Words for the states: `{ held: "Picked up", right: "Right", wrong: "Not yet" }`. */
  marks: { held: string; right: string; wrong: string };
  /** The round is over: no piece can be picked up. */
  locked?: boolean;
  /** Share each row out between the pieces and places there are (as ChoiceGrid's `stretch`), so a few fill a wide screen. */
  stretch?: boolean;
  /** Pulse the pieces in the pile one at a time in a random order, every `beckonMs`, while none is held and the board is not locked. */
  beckon?: boolean;
  /** Time between pulses while `beckon`; default 1600. */
  beckonMs?: number;
  /** How many pieces a place holds at most (an order's slot: 1). A piece put in a full place sends the one there back to the pile, so a learner can put a piece on top of another instead of moving that one out first. Default: no limit. */
  limit?: (place: S) => number;
  /**
   * The app's check, drawn as the board's big button under the places while it is not locked ("Check", with a tick either side); once locked it holds its room, invisible and inert.
   * `untilPlaced`: greyed out and inert until no piece is left in the pile, for a round with a set number of answers (match each to its pair, put all in order), where checking half an answer only teaches that the button does nothing. Leave it off where how many to place is the challenge (give a number, pick out the ones that belong), so the Check is ready from the start.
   */
  check?: { label: string; onCheck: () => void; disabled?: boolean; untilPlaced?: boolean };
  /** The pieces are drawings (a `LengthBar`, a `FillLevel`, a shape), not a picture or a word: each is given the whole tile to fill instead of being sized as text, so a learner can put three bars in order of length or sort things by an attribute. Default off. */
  drawings?: boolean;
  /** A line under a piece's picture, for a learner who cannot read its word yet ("1" under Monday). Fitted to the piece. Default: none. */
  renderCaption?: (piece: P) => React.ReactNode;
  /** The pointer came over a piece (a mouse or pen, never a touch): say its word, so it can be heard before it is moved. */
  onHover?: (piece: P) => void;
  /** The pointer came over a place: say its name ("second"). */
  onHoverPlace?: (place: S) => void;
  /** The key of the piece being read aloud now (`useReadAloud`): drawn lit, and nothing beckons while it is set. */
  reading?: string | null;
  /** The learner picked a piece up (a tap or the start of a drag): say its word. With one place a tap on a piece in the pile puts it down at once, and that is when this is called. */
  onPick?: (piece: P) => void;
  /** Draw the one place as a basket its pieces sit in, in place of a dashed box with `renderPlace` above them. Needs a single place. */
  basket?: boolean;
  /** The shape of a piece: `square` (a picture, the default), `word`, a tile as wide as its word with the places as a row of slots (a sentence's words), or `phrase`, a tile whose text wraps and keeps its size once placed (a story's events, causes). */
  tile?: "square" | "word" | "phrase";
  className?: string;
};

const pieceSide = 96;
const placedSide = 72;
// The one piece of a place that takes one. Not the whole width of a wide place: the room kept for it would then make the
// board so tall that an app fitting it to a screen draws every piece smaller.
const aloneSide = 120;
// The picture step's own override (strata.css), so a placed numeral keeps its face at a size that fits 72px.
const placedPicture = { "--type-picture-size": "2.5rem" } as React.CSSProperties;
const placeSide = 160;
// A phrase's place: two side by side on a phone would break each into a word a line.
const phraseSide = 200;

/** Pictures put into places for an answer that is an arrangement (give a number, order, match, sort): two taps (pick up, put down), one tap when there is one place, or a drag. The app owns where each piece is and checks it; the board only moves what the learner asks, and keeps every piece's slot so nothing shifts. */
export function PlaceBoard<P, S>({
  label,
  pieces,
  pieceKey,
  pieceLabel,
  renderPiece,
  drawings = false,
  places,
  placeKey,
  placeLabel,
  renderPlace,
  placement,
  onMove,
  pileLabel,
  placeState = () => "open",
  marks,
  locked = false,
  stretch = false,
  beckon = false,
  beckonMs = 1600,
  check,
  limit,
  renderCaption,
  onHover,
  onHoverPlace,
  reading = null,
  onPick,
  basket = false,
  tile = "square",
  className,
}: PlaceBoardProps<P, S>) {
  const phrase = tile === "phrase";
  const words = tile === "word" || phrase;
  const woven = basket && places.length === 1;
  const fill = stretch ? "auto-fit" : "auto-fill";
  // The piece to focus once it has moved: its button is a new element in its new area.
  const [follow, setFollow] = React.useState<string | null>(null);
  const buttons = React.useRef(new Map<string, HTMLElement>());
  const picked = React.useRef(onPick);
  picked.current = onPick;
  const placeKeys = new Set(places.map(placeKey));
  const where = (p: P) => {
    const at = placement[pieceKey(p)];
    return at !== undefined && placeKeys.has(at) ? at : null;
  };
  // A phrase wraps at the reading size and keeps it wherever it goes: fitted to a square, "Ben stops at the shop" was too
  // small to read once placed (Flashtap's round review, 2027-01-02).
  const wordText = phrase ? "type-body font-medium text-center text-balance" : "type-heading whitespace-nowrap";
  // One place: a tap moves at once (in or out), with nothing held in between.
  const only = places.length === 1 ? places[0] : undefined;
  // The gesture is `usePickPlace`'s (one held thing, then a place; a drag is the same gesture from the press). A piece may
  // go to any place it is not already in, and back to the pile (`PILE`) from a place.
  const pp = usePickPlace({
    locked,
    accepts: (key, to) => {
      const p = pieces.find((q) => pieceKey(q) === key);
      return p !== undefined && (to === PILE ? where(p) !== null : where(p) !== to);
    },
    onDrop: (key, to) => send(key, to === PILE ? null : to),
    // Picked up (a tap or the start of a drag): tell the app, once per pick-up.
    onHold: (key) => {
      const p = pieces.find((q) => pieceKey(q) === key);
      if (p !== undefined) picked.current?.(p);
    },
  });
  const held = locked ? undefined : pieces.find((p) => pieceKey(p) === pp.held);
  const heldAt = held === undefined ? null : where(held);
  // Only the pile beckons, and only while nothing is in hand: once a piece is picked up, the places are what to press.
  const lit = useBeckon(
    beckon && !locked && held === undefined && reading === null,
    pieces.filter((p) => where(p) === null).map(pieceKey),
    beckonMs,
  );

  React.useEffect(() => {
    if (follow === null) return;
    buttons.current.get(follow)?.focus();
    setFollow(null);
  }, [follow]);

  // What a full place gives back when a piece goes in: the first piece there, back to the pile.
  const bumped = (key: string, to: string): P | undefined => {
    const s = places.find((q) => placeKey(q) === to);
    const max = s === undefined || limit === undefined ? Infinity : limit(s);
    const there = pieces.filter((p) => pieceKey(p) !== key && where(p) === to);
    return there.length >= max ? there[0] : undefined;
  };
  // How many pieces a place keeps room for: its limit, never more than there are pieces.
  const room = (s: S) => Math.min(pieces.length, limit === undefined ? Infinity : limit(s));
  const single = (s: S) => room(s) === 1 && only === undefined;
  const send = (key: string, to: string | null) => {
    const out = to === null ? undefined : bumped(key, to);
    if (out !== undefined) onMove(pieceKey(out), null);
    onMove(key, to);
    setFollow(key);
  };

  const ref = (key: string) => (el: HTMLElement | null) => {
    if (el) buttons.current.set(key, el);
    else buttons.current.delete(key);
  };

  const pieceClass = (key: string) =>
    cn(
      words
        ? "relative flex min-h-16 w-full min-w-0 cursor-pointer items-center justify-center gap-1 rounded-overlay border-2 border-border bg-card px-4 py-2 text-card-foreground select-none outline-offset-2 transition-state press"
        : "@container relative flex aspect-square w-full min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-overlay border-2 border-border bg-card p-1 text-card-foreground select-none outline-offset-2 transition-state press",
      "hover:border-primary disabled:cursor-default disabled:hover:border-border",
      "selected:border-info selected:bg-info-subtle selected:ring-4 selected:ring-info",
      key === lit?.key && cn(lit.className, "border-primary"),
      key === reading && "border-primary ring-4 ring-primary",
    );
  // Words are all drawn at the longest one's size: with each sized to itself, Monday and Friday stood out among the days.
  const texts = pieces.map(renderPiece).filter((d): d is string => typeof d === "string" && /^\p{L}/u.test(d));
  const longest = texts.length === pieces.length ? texts.reduce((a, b) => (b.length > a.length ? b : a), "") : null;
  const picture = (p: P, small: boolean) => {
    const drawn = renderPiece(p);
    if (words)
      return (
        <span aria-hidden data-word className={wordText}>
          {drawn}
        </span>
      );
    if (drawings)
      return (
        <span
          aria-hidden
          data-drawing
          className="flex min-h-0 w-full min-w-0 flex-1 items-center justify-center overflow-hidden [&>svg]:max-h-full [&>svg]:max-w-full"
        >
          {drawn}
        </span>
      );
    return (
      <span
        aria-hidden
        className="type-picture"
        style={{ ...(small && placedPicture), ...pictureInTile(longest ?? drawn) }}
      >
        {drawn}
      </span>
    );
  };
  const caption = (p: P) => {
    if (!renderCaption) return null;
    const text = renderCaption(p);
    return (
      <span aria-hidden data-caption className="type-body max-w-full truncate font-medium" style={captionInTile(text)}>
        {text}
      </span>
    );
  };
  // The pointer's own enter, not React Aria's hover: a place is disabled while nothing is held, and is heard all the same.
  const hover = (say: () => void) => (e: React.PointerEvent) => {
    if (e.pointerType !== "touch") say();
  };

  const piece = (p: P, placed: boolean) => {
    const key = pieceKey(p);
    const isHeld = held !== undefined && pieceKey(held) === key;
    const name = pieceLabel(p);
    // The one piece of a place that takes one is large and in its middle, not a small copy in its corner.
    const at = places.find((s) => placeKey(s) === where(p));
    const alone = at !== undefined && single(at);
    const control =
      only !== undefined ? (
        <AriaButton
          ref={ref(key)}
          isDisabled={locked}
          onClick={() => {
            if (pp.dragged()) return;
            // A lone place puts the piece straight down, so picking it up is told here (a one-word sentence).
            if (!placed) picked.current?.(p);
            send(key, placed ? null : placeKey(only));
          }}
          aria-label={placed ? `Take ${name} out of ${placeLabel(only)}` : `Put ${name} in ${placeLabel(only)}`}
          data-beckon={key === lit?.key || undefined}
          className={cn(pieceClass(key), "group", isHeld && "border-info bg-info-subtle ring-4 ring-info")}
        >
          {picture(p, placed && !alone)}
          {caption(p)}
          {placed && !locked && (
            // The way out, drawn on hover and keyboard focus: the name already says it, so it is hidden from a reader.
            <span
              aria-hidden
              data-remove
              className="absolute inset-0 flex items-center justify-center rounded-overlay bg-background/70 text-foreground opacity-0 transition-state group-hover:opacity-100 group-focus-visible:opacity-100"
            >
              <X className="size-3/4" strokeWidth={3} />
            </span>
          )}
        </AriaButton>
      ) : (
        <ToggleButton
          ref={ref(key)}
          isSelected={isHeld}
          onClick={pp.source(key).onClick}
          isDisabled={locked}
          aria-label={isHeld ? `${name}, ${marks.held.toLowerCase()}` : name}
          data-held={isHeld || undefined}
          data-beckon={key === lit?.key || undefined}
          className={pieceClass(key)}
        >
          {picture(p, placed && !alone)}
          {caption(p)}
          {isHeld && (
            // Over the foot of the piece, not under its picture: a word in the flow made the held piece taller and
            // pushed every place down while it was held.
            <Status tone="info" className="absolute inset-x-1 bottom-1 justify-center truncate">
              {marks.held}
            </Status>
          )}
        </ToggleButton>
      );
    return (
      // The press that may become a drag is caught around the control, in the capture phase: React Aria's press
      // stops its pointer events from bubbling (usePress). The HTML drag of an image inside is refused, so it never starts a drag of its own.
      <div
        key={key}
        data-piece={key}
        onPointerDownCapture={pp.source(key).onPointerDown}
        onPointerEnter={onHover && hover(() => onHover(p))}
        data-reading={key === reading || undefined}
        onDragStart={(e) => e.preventDefault()}
        className={cn(
          "grid min-w-0 items-start",
          phrase && !placed && "max-w-64",
          !locked && "touch-none",
          pp.drag?.id === key && "opacity-30",
        )}
      >
        {control}
      </div>
    );
  };

  // In the pile pieces are 96px or more; in a place, which may hold several (a basket of apples),
  // 72px, still well over the touch minimum, so a full place does not grow taller than the screen.
  const columns = (side: number, fit: string) => ({
    gridTemplateColumns: `repeat(${fit}, minmax(min(${side}px, 100%), 1fr))`,
  });

  // The pile in its first order: a piece that is out of it leaves a gap of its size, which takes it back while it is held.
  const slot = (p: P) => {
    if (where(p) === null) return piece(p, false);
    const key = pieceKey(p);
    const isHeld = held !== undefined && pieceKey(held) === key && only === undefined;
    const gap = words
      ? cn(
          "min-h-16 min-w-0 rounded-overlay border-2 border-dashed border-border px-4 py-2",
          // As the phrase that left it, so the gap is its size and the pile does not reflow.
          phrase && "flex max-w-64 items-center justify-center",
        )
      : "aspect-square min-w-0 rounded-overlay border-2 border-dashed border-border";
    // A word's gap is as wide as the word (its tile, unseen), so the pile does not reflow as words leave it.
    const sized = words ? (
      <span aria-hidden className={cn(wordText, "invisible")}>
        {renderPiece(p)}
      </span>
    ) : null;
    return isHeld ? (
      <AriaButton
        key={key}
        onPress={() => pp.target(PILE).onClick()}
        aria-label={`Put ${pieceLabel(p)} back`}
        className={cn(
          gap,
          "cursor-pointer border-solid border-info ring-4 ring-info outline-offset-2 transition-state press hover:bg-info-subtle",
        )}
      >
        {sized}
      </AriaButton>
    ) : (
      <div key={key} aria-hidden data-gap className={gap}>
        {sized}
      </div>
    );
  };

  const target = (over: boolean) => over && "bg-info-subtle";
  // The longest piece, in characters, for the width of a word slot.
  // (the drawn word where it is a string, else the name).
  const slotWidth = Math.max(
    0,
    ...pieces.map((p) => {
      const drawn = renderPiece(p);
      return typeof drawn === "string" ? drawn.length : pieceLabel(p).length;
    }),
  );
  const swap = (out: P | undefined) => (out === undefined ? "" : ` in place of ${pieceLabel(out)}`);

  return (
    <section aria-label={label} className={cn("grid min-w-0 items-start gap-6", className)}>
      <div
        ref={pp.target(PILE).ref}
        role="group"
        aria-label={pileLabel}
        className={cn(
          words ? "flex min-w-0 flex-wrap items-start gap-2" : "grid min-w-0 items-start gap-2",
          "rounded-overlay transition-state",
          target(pp.drag?.over === PILE && heldAt !== null),
        )}
        style={words ? undefined : columns(pieceSide, fill)}
      >
        {pieces.map(slot)}
      </div>
      {/* A lone place (a basket) takes the whole row, so its room for every piece is a row or two, not a tall column. */}
      <div
        className={words && !phrase ? "flex min-w-0 flex-wrap items-start gap-3" : "grid min-w-0 gap-4"}
        style={(words && !phrase) || only !== undefined ? undefined : columns(phrase ? phraseSide : placeSide, fill)}
      >
        {places.map((s) => {
          const key = placeKey(s);
          const state = placeState(s);
          const name = placeLabel(s);
          const inside = pieces.filter((p) => where(p) === key);
          const takes = held !== undefined && heldAt !== key;
          return (
            <div
              key={key}
              ref={pp.target(key).ref}
              data-place={state}
              // The whole square takes the held piece, not only its name: the empty room under the name is where a
              // person taps (Jonathan, 2027-01-02). The name stays the button, for keyboards and screen readers; a press
              // on it, or on a piece already in the place, is that button's own.
              onClick={(e) => {
                if (takes && only === undefined && !(e.target as Element).closest("button")) pp.target(key).onClick();
              }}
              onPointerEnter={onHoverPlace && hover(() => onHoverPlace(s))}
              // A word slot is as wide as the longest word (+ its padding), so a filled slot never pushes its neighbour.
              // A basket is as wide as everything it may hold in a row, so it looks like one and not like a shelf.
              style={
                phrase
                  ? undefined
                  : words
                    ? { minWidth: `${slotWidth + 4}ch` }
                    : woven
                      ? { width: `min(100%, ${room(s) * (placedSide + 12) + BASKET_SIDE * 2}px)` }
                      : undefined
              }
              className={cn(
                "grid min-w-0 content-start items-start rounded-overlay transition-state",
                woven ? "justify-self-center p-1" : "gap-2 border-2 border-dashed border-input p-2",
                takes && "border-solid border-info ring-4 ring-info",
                takes && only === undefined && "cursor-pointer",
                takes && target(pp.drag?.over === key),
                state === "right" && "border-solid border-success bg-success-subtle ring-2 ring-success",
                state === "wrong" && (woven ? "ring-2 ring-muted-foreground" : "border-solid border-muted-foreground"),
              )}
            >
              <AriaButton
                // One place takes a piece by a tap on the piece, so the place itself is only where a drag lets go.
                isDisabled={!takes || only !== undefined}
                onPress={() => pp.target(key).onClick()}
                // The checked word is part of the name, as on a ChoiceGrid tile ("second, not yet"): the Status inside is overridden by aria-label.
                aria-label={
                  (takes && held !== undefined && only === undefined
                    ? `Put ${pieceLabel(held)} in ${name}` + swap(bumped(pieceKey(held), key))
                    : name) + (state === "open" ? "" : `, ${marks[state].toLowerCase()}`)
                }
                className={cn(
                  // The front comes after the pieces and over their feet, and lets every press through to them.
                  woven
                    ? "pointer-events-none relative z-10 order-last -mt-5"
                    : words
                      ? "min-h-10"
                      : single(s) && !renderPlace
                        ? "min-h-14"
                        : "min-h-30",
                  "flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-surface outline-offset-2 transition-state press hover:bg-muted disabled:cursor-default disabled:hover:bg-transparent",
                )}
              >
                {woven ? (
                  <BasketFront />
                ) : (
                  <span aria-hidden className={words ? "type-label" : renderPlace ? "type-picture" : "type-heading"}>
                    {renderPlace ? renderPlace(s) : name}
                  </span>
                )}
                {state !== "open" && (
                  <Status tone={state === "right" ? "success" : "neutral"} className="max-w-full truncate">
                    {marks[state]}
                  </Status>
                )}
              </AriaButton>
              {/* Room for as many as the place can hold, from the start (its `limit`, else every piece): empty slots of a
                  placed piece's size fill what is not yet used, so a place never grows as it fills (the owner, 2026-11-28:
                  the basket "should always be big enough to store the max number"). Placed pieces keep to their size
                  where a place holds several; where it holds one, that one is large and in the middle. */}
              <div
                role={inside.length > 0 ? "group" : undefined}
                aria-label={inside.length > 0 ? `In ${name}` : undefined}
                className="grid min-w-0 items-start gap-2"
                style={
                  words
                    ? undefined
                    : {
                        ...(single(s)
                          ? { gridTemplateColumns: `minmax(0, ${aloneSide}px)`, justifyContent: "center" }
                          : columns(placedSide, "auto-fill")),
                        ...(woven && { paddingInline: BASKET_SIDE }),
                      }
                }
              >
                {inside.map((p) => piece(p, true))}
                {Array.from({ length: Math.max(0, room(s) - inside.length) }, (_, i) => (
                  <div
                    key={`room${i}`}
                    aria-hidden
                    data-room
                    className={words ? "min-h-16 min-w-0" : "aspect-square min-w-0"}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {check && (
        // Once locked the Check keeps its room, invisible and inert, so nothing under the board moves up when it goes.
        // The wrapper carries it: React Aria's Button passes no `aria-hidden` or `inert` to its element.
        <div
          aria-hidden={locked || undefined}
          inert={locked || undefined}
          className={cn("grid justify-items-center", locked && "invisible")}
        >
          <Button
            variant="default"
            size="lg"
            onClick={check.onCheck}
            disabled={check.disabled || (check.untilPlaced && pieces.some((p) => where(p) === null))}
          >
            <Check aria-hidden strokeWidth={3} />
            {check.label}
            <Check aria-hidden strokeWidth={3} />
          </Button>
        </div>
      )}
      {pp.drag !== null &&
        createPortal(
          (() => {
            const drag = pp.drag;
            const p = pieces.find((q) => pieceKey(q) === drag.id);
            return p === undefined ? null : (
              <div
                aria-hidden
                data-dragging
                className="@container pointer-events-none fixed z-50 flex flex-col items-center justify-center gap-1 rounded-overlay border-2 border-info bg-info-subtle p-1 text-card-foreground shadow-overlay ring-4 ring-info"
                style={{ left: drag.x - drag.w / 2, top: drag.y - drag.h / 2, width: drag.w, height: drag.h }}
              >
                {picture(p, where(p) !== null)}
                {caption(p)}
              </div>
            );
          })(),
          document.body,
        )}
    </section>
  );
}

/** The pile's key among the drop zones: not a string a place key can be. */
const PILE = "\u0000pile";
