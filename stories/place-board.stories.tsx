import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { Apple, Bell, Bird, Briefcase, Cat, Dog, Fish, ShoppingBasket, type LucideIcon } from "lucide-react";
import { LengthBar, PlaceBoard, type PlaceState } from "../src";

// Pictures put into places with two taps, one tap where there is one place, or a drag (Flashtap's give-N, order,
// match and sort rounds). The app
// owns where each piece is and checks it; these stories keep the placement in state and fix the
// checked states. Icons and numerals rather than emoji, so the screenshots need no emoji font.

type Piece = { id: string; picture: React.ReactNode; word: string; caption?: string };
type Place = { id: string; name: string; picture?: React.ReactNode };
const icon = (Icon: LucideIcon) => <Icon aria-hidden className="size-12" strokeWidth={1.5} />;
const numbers: Piece[] = [5, 2, 9, 4].map((n) => ({ id: `n${n}`, picture: String(n), word: String(n) }));
const order: Place[] = ["first", "second", "third", "fourth"].map((name) => ({ id: name, name }));
const apples: Piece[] = Array.from({ length: 6 }, (_, i) => ({ id: `apple${i}`, picture: icon(Apple), word: "apple" }));
const basket: Place[] = [{ id: "basket", name: "the basket", picture: icon(ShoppingBasket) }];
const pets: Piece[] = [
  { id: "dog", picture: icon(Dog), word: "dog" },
  { id: "cat", picture: icon(Cat), word: "cat" },
  { id: "fish", picture: icon(Fish), word: "fish" },
  { id: "bird", picture: icon(Bird), word: "bird" },
];
const sounds: Place[] = [
  { id: "d", name: "d", picture: "d" },
  { id: "f", name: "f", picture: "f" },
];
const days: Piece[] = ["Thursday", "Sunday", "Wednesday", "Monday"].map((d) => ({ id: d, picture: d, word: d }));
const numberedDays: Piece[] = [
  ["Wednesday", 3],
  ["Monday", 1],
  ["Thursday", 4],
  ["Tuesday", 2],
].map(([d, n]) => ({ id: String(d), picture: d, word: String(d), caption: String(n) }));
const events: Piece[] = ["Pip found a red boot", "The boot fell in the pond", "Nan fished it out with a stick"].map(
  (t, i) => ({ id: `e${i}`, picture: t, word: t }),
);
const marks = { held: "Picked up", right: "Right", wrong: "Not yet" };

const ribbons: Piece[] = [6, 2, 9].map((n) => ({
  id: `r${n}`,
  picture: <LengthBar length={n} max={10} />,
  word: `ribbon of ${n}`,
}));
const shortest: Place[] = ["shortest", "middle", "longest"].map((name) => ({ id: name, name }));

function Board({
  label = "Put the numbers in order",
  pieces = numbers,
  places = order,
  pileLabel = "Numbers",
  initial = {},
  states = {},
  locked,
  beckon,
  check = true,
  reading,
  drawings,
  tile,
}: {
  tile?: "phrase";
  drawings?: boolean;
  reading?: string;
  check?: boolean;
  beckon?: boolean;
  label?: string;
  pieces?: Piece[];
  places?: Place[];
  pileLabel?: string;
  initial?: Record<string, string>;
  states?: Record<string, PlaceState>;
  locked?: boolean;
}) {
  const [placement, setPlacement] = React.useState<Record<string, string | undefined>>(initial);
  return (
    <PlaceBoard
      label={label}
      pieces={pieces}
      pieceKey={(p) => p.id}
      pieceLabel={(p) => p.word}
      renderPiece={(p) => p.picture}
      places={places}
      placeKey={(s) => s.id}
      placeLabel={(s) => s.name}
      basket={places === basket}
      renderPlace={places.some((s) => s.picture) ? (s) => s.picture : undefined}
      placement={placement}
      onMove={(piece, place) => setPlacement((m) => ({ ...m, [piece]: place ?? undefined }))}
      pileLabel={pileLabel}
      placeState={(s) => states[s.id] ?? "open"}
      marks={marks}
      locked={locked}
      beckon={beckon}
      renderCaption={pieces.some((p) => p.caption) ? (p) => p.caption : undefined}
      reading={reading}
      drawings={drawings}
      tile={tile}
      // An order's slot holds one: a number put on another sends that one back to the pile.
      limit={places === order || places === shortest || places === panelSlots ? () => 1 : undefined}
      check={
        // An order has a set number of answers, so its Check waits for every number; a basket's count is the
        // challenge, so its Check is ready from the start.
        check
          ? {
              label: "Check",
              onCheck: () => {},
              untilPlaced: places === order || places === shortest || places === panelSlots,
            }
          : undefined
      }
    />
  );
}

const meta = { title: "Data/PlaceBoard", component: Board, parameters: { layout: "padded" } } satisfies Meta<
  typeof Board
>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A new round: the pieces in the pile, the places waiting (named by their words), the big Check under them. Tap a number, then a place, or drag it there. */
export const Order: Story = {};

/** Words as pieces: each made smaller by its length, so a day's name fits its tile, in the pile and placed. */
export const Words: Story = {
  args: { label: "Put the days in order", pileLabel: "Days", pieces: days, initial: { Monday: "first" } },
};

/** Words on a phone. */
export const WordsPhone: Story = {
  tags: ["visual-phone"],
  args: { label: "Put the days in order", pileLabel: "Days", pieces: days },
};

const eventArgs = {
  label: "Put what happened in order",
  pileLabel: "Events",
  pieces: events,
  tile: "phrase" as const,
  initial: { e1: "second" },
};

/** Phrases as pieces (a story's events): the text wraps and keeps its size once placed. */
export const Phrases: Story = { args: eventArgs };

/** Phrases on a phone. */
export const PhrasesPhone: Story = { tags: ["visual-phone"], args: eventArgs };

/** Captions and reading aloud: each day with its number under it, Monday placed (its caption shrinks with it), and Tuesday lit while it is being said. */
export const Reading: Story = {
  args: {
    label: "Put the days in order",
    pileLabel: "Days",
    pieces: numberedDays,
    initial: { Monday: "first" },
    reading: "Tuesday",
  },
};

/** Partway: two numbers placed, each leaving a gap in the pile; one picked up (blue ring, tint and its word), and the places that take it ringed in the same blue. */
export const Holding: Story = {
  args: { initial: { n2: "first", n4: "second" } },
  play: async ({ canvasElement }) => {
    const nine = [...canvasElement.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "9");
    nine?.click();
  },
};

/** Checked: right places get the success border and word, wrong ones a neutral outline and "Not yet", never red. */
export const Checked: Story = {
  args: {
    initial: { n2: "first", n4: "second", n9: "third", n5: "fourth" },
    states: { first: "right", second: "right", third: "wrong", fourth: "wrong" },
  },
};

/** Give a number: one basket, a pile of the same picture; a tap puts an apple in, a tap on one in the basket takes it out (a big X on hover), and each apple taken leaves its gap. The app counts what is in it. */
export const GiveN: Story = {
  args: {
    label: "Put 4 apples in the basket",
    pieces: apples,
    places: basket,
    pileLabel: "Apples",
    initial: { apple0: "basket", apple3: "basket" },
  },
};

/** The same with the right number in it: the round is over and its mark is on the basket. */
export const GiveNRight: Story = {
  args: {
    label: "Put 4 apples in the basket",
    pieces: apples,
    places: basket,
    pileLabel: "Apples",
    initial: { apple0: "basket", apple1: "basket", apple2: "basket", apple3: "basket" },
    states: { basket: "right" },
    locked: true,
  },
};

/** Sort: places drawn as letters, pictures sorted by their first sound; done and locked. */
export const Sort: Story = {
  args: {
    label: "Sort by the first sound",
    pieces: pets,
    places: sounds,
    pileLabel: "Pictures",
    initial: { dog: "d", fish: "f" },
    states: { d: "right", f: "right" },
    locked: true,
  },
};

/** Holding a placed piece: its gap in the pile is ringed too, and a tap there puts it back. */
export const HoldingPlaced: Story = {
  args: { initial: { n2: "first", n4: "second" } },
  play: async ({ canvasElement }) => {
    const two = [...canvasElement.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "2");
    two?.click();
  },
};

/** Beckoning: the pieces in the pile swell one at a time in a random order until one is picked up. */
export const Beckoning: Story = { tags: ["no-visual"], args: { beckon: true } };

/** On a phone: places stack, pieces three to a row. */
export const Phone: Story = { tags: ["visual-phone"], args: { initial: { n2: "first" } } };

/** Drawings as pieces (`drawings`): three ribbons to put shortest first, so a learner orders by length, size or mass. */
export const Drawings: Story = {
  args: {
    drawings: true,
    pieces: ribbons,
    places: shortest,
    pileLabel: "Ribbons",
    label: "Put the ribbons shortest first",
  },
};

// Issue #530 (Flashtap's story rounds): captioned panels to put in order are this board, not a component of its own; its
// `renderCaption` is the caption, `reading` the lit panel and `limit` the one-panel slots. The same panels as display only
// are a `ChoiceGrid` (see its `PanelStrip` story).
const panelPieces: Piece[] = [
  { id: "p3", picture: icon(Bell), word: "the bell rings", caption: "The bell rings" },
  { id: "p1", picture: icon(Bird), word: "the duck finds a bag", caption: "The duck finds a bag" },
  { id: "p2", picture: icon(Briefcase), word: "she puts it on the bench", caption: "She puts it on the bench" },
];
const panelSlots: Place[] = ["first", "second", "third"].map((name) => ({ id: name, name }));

/** Put the panels in order: each with its caption, one lit as it is read, a slot for each. */
export const PanelOrder: Story = {
  render: () => (
    <Board label="Put the story in order" pieces={panelPieces} places={panelSlots} pileLabel="Panels" reading="p1" />
  ),
};
