import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import {
  Bell,
  Bird,
  BookOpen,
  Briefcase,
  Cat,
  Dog,
  Fish,
  Leaf,
  Snowflake,
  Sun,
  TreePine,
  type LucideIcon,
} from "lucide-react";
import { ChoiceGrid, ChoiceGridSkeleton, type ChoiceState } from "../src";

// A grid of large picture tiles for answering one question with a tap (Flashtap's rounds for
// young children). The app owns the answer and each tile's state; these stories fix the states.
// Flashtap draws emoji in a bundled emoji face; here the pictures are icons, so the screenshots
// need no emoji font (a system one would differ by machine).

type Choice = { id: string; picture: React.ReactNode; word: string; caption?: string };
const animal = (id: string, Icon: LucideIcon): Choice => ({
  id,
  picture: <Icon aria-hidden className="size-16" strokeWidth={1.5} />,
  word: id,
});
const animals: Choice[] = [animal("dog", Dog), animal("cat", Cat), animal("fish", Fish), animal("bird", Bird)];
const numbers: Choice[] = [5, 3, 9, 2, 7, 1].map((n) => ({ id: `n${n}`, picture: String(n), word: String(n) }));
const days: Choice[] = ["Monday", "Wednesday", "Saturday", "May"].map((d) => ({ id: d, picture: d, word: d }));
// A month as a picture of its season with its number and name under it, for a learner who cannot read the name yet.
const months: Choice[] = (
  [
    ["January", 1, Snowflake],
    ["June", 6, Sun],
    ["September", 9, Leaf],
    ["December", 12, TreePine],
  ] as const
).map(([word, n, Icon]) => ({ ...animal(word, Icon), caption: `${n} ${word}` }));
const numberedDays: Choice[] = ["Monday", "Tuesday", "Wednesday", "Thursday"].map((d, i) => ({
  id: d,
  picture: d,
  word: d,
  caption: String(i + 1),
}));
const sums: Choice[] = ["3 + 4 = 7", "3 + 4 = 8", "10 - 6 = 4", "12 + 13 = 25"].map((d) => ({
  id: d,
  picture: d,
  word: d,
}));
// A story's answers, from a word or two to a sentence (fitText): the longest sets the size of every tile.
const answer = (text: string): Choice => ({ id: text, picture: text, word: text });
const storyAnswers: Choice[] = ["a shoebox", "The glue held it", "She put it in a pot", "a bag"].map(answer);
const longestAnswers: Choice[] = [
  "Jo sat on Button's squeaky cheese and it squeaked",
  "She put the little mouse into the shoebox bed",
  "Then Jo went to find a sock to be the blanket",
  "because the rain had been falling all afternoon",
].map(answer);
const marks = { wrong: "Not this one", right: "Right", answer: "This one" };

function Round({
  items = animals,
  states = {},
  size,
  speakers,
  stretch,
  beckon,
  reading,
  fitLine,
  fitText,
}: {
  /** A speaker on each tile. */
  speakers?: boolean;
  fitLine?: boolean;
  fitText?: boolean;
  reading?: string;
  items?: Choice[];
  states?: Record<string, ChoiceState>;
  size?: "md" | "lg";
  stretch?: boolean;
  beckon?: boolean;
}) {
  const [chosen, setChosen] = React.useState(states);
  return (
    <ChoiceGrid
      label="Find the cat"
      items={items}
      itemKey={(c) => c.id}
      itemLabel={(c) => c.word}
      renderPicture={(c) => c.picture}
      state={(c) => chosen[c.id] ?? "open"}
      marks={marks}
      onChoose={(c) => setChosen((s) => ({ ...s, [c.id]: c.id === "cat" || c.id === "n3" ? "right" : "wrong" }))}
      size={size}
      stretch={stretch}
      beckon={beckon}
      renderCaption={items.some((c) => c.caption) ? (c) => c.caption : undefined}
      reading={reading}
      fitLine={fitLine}
      fitText={fitText}
      onHear={speakers ? () => {} : undefined}
    />
  );
}

function PickRound({ states = {} }: { states?: Record<string, ChoiceState> }) {
  const [chosen, setChosen] = React.useState(states);
  return (
    <ChoiceGrid
      label="Which one next?"
      items={animals}
      itemKey={(c) => c.id}
      itemLabel={(c) => c.word}
      renderPicture={(c) => c.picture}
      state={(c) => chosen[c.id] ?? "open"}
      marks={{ picked: "Picked" }}
      onChoose={(c) => setChosen({ [c.id]: "picked" })}
    />
  );
}

const meta = { title: "Data/ChoiceGrid", component: Round, parameters: { layout: "padded" } } satisfies Meta<
  typeof Round
>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A new round: four open tiles, nothing drawn but the pictures. Tap one (the cat is right). */
export const Open: Story = {};

/** A wrong tap: greyed, its word under it, never red; the other tiles stay open. */
export const Wrong: Story = { args: { states: { dog: "wrong" } } };

/** The right tap: the success border and tint with its word; every tile is closed. */
export const Right: Story = { args: { states: { dog: "wrong", cat: "right" } } };

/** The tries ran out: the answer is shown with its own word. */
export const Answer: Story = { args: { states: { bird: "wrong", cat: "answer" } } };

/** A choice with no answer key ("Which one next?"): the tile picked is neutral, with its word, and the grid is closed. */
export const Picked: Story = {
  args: { states: { fish: "picked" } },
  render: (args) => <PickRound {...args} />,
};

/** Numerals for a counting question, at the larger tile size. */
export const Numbers: Story = { args: { items: numbers, size: "lg", states: { n5: "wrong" } } };

/** Words as pictures: each made smaller by its length, so "Wednesday" fits across its tile as "May" does. */
export const Words: Story = { args: { items: days, size: "lg", states: { Monday: "wrong" } } };

/** Words on a phone, where the tiles are smallest. */
export const WordsPhone: Story = { tags: ["visual-phone"], args: { items: days, size: "lg" } };

/** Captions for a learner who cannot read yet: each month a picture of its season with its number and name under it. */
export const Captions: Story = { args: { items: months, size: "lg", states: { June: "wrong" } } };

/** Captions on a phone: "12 December" and "9 September" made smaller to fit across the smallest tiles. */
export const CaptionsPhone: Story = { tags: ["visual-phone"], args: { items: months, size: "lg" } };

/** Reading the tiles aloud (`useReadAloud`): the one being said is lit with the primary border and ring; here day names with their number. */
export const Reading: Story = { args: { items: numberedDays, size: "lg", reading: "Tuesday" } };

/** Stretched to fill a wide screen: four tiles share the row instead of keeping to their minimum on its left. */
export const Stretched: Story = { tags: ["visual-wide"], args: { stretch: true, size: "lg" } };

/** Beckoning: the open tiles swell one at a time in a random order, never a tried one, until the round is answered. */
export const Beckoning: Story = { tags: ["no-visual"], args: { beckon: true, states: { dog: "wrong" } } };

/** While the round loads. */
export const Loading: Story = { render: () => <ChoiceGridSkeleton count={4} /> };

/** On a phone: two tiles a row, each still well over the touch minimum. */
export const Phone: Story = { tags: ["visual-phone"], args: { states: { dog: "wrong" } } };

/** Number sentences kept on one line and scaled to the tile (`fitLine`), the longest smallest. */
export const OneLine: Story = { args: { items: sums, size: "lg", fitLine: true, states: { "3 + 4 = 8": "wrong" } } };

// Issues #533 and #530 (Flashtap's story rounds): covers with a done badge and a strip of captioned panels. Neither is a
// component of its own: a `badge` and a fixed `columns` on ChoiceGrid do both.
const covers = [
  { id: "duck", title: "The duck's bag", done: true },
  { id: "bell", title: "The bell", done: false },
  { id: "fox", title: "The fox and the egg", done: true },
];

function Covers() {
  return (
    <ChoiceGrid
      label="Choose a story"
      items={covers}
      itemKey={(c) => c.id}
      itemLabel={(c) => c.title}
      renderPicture={() => <BookOpen aria-hidden className="size-[1em]" strokeWidth={1.5} />}
      renderCaption={(c) => c.title}
      state={() => "open"}
      marks={{ picked: "Picked" }}
      badge={(c) => (c.done ? "Heard" : null)}
      onChoose={() => {}}
      size="lg"
      columns={3}
    />
  );
}

/** A story picker: covers with their titles, a tick and "Heard" on the ones already heard; a heard story can be chosen again. */
export const StoryCovers: Story = { render: () => <Covers /> };

const panels = [
  { id: "p1", caption: "The duck finds a bag", Icon: Bird },
  { id: "p2", caption: "She puts it on the bench", Icon: Briefcase },
  { id: "p3", caption: "The bell rings", Icon: Bell },
];

/** A strip of panels as display only: three in one row, one lit as it is read, a press to hear one (all open, never closing). */
export const PanelStrip: Story = {
  render: () => (
    <ChoiceGrid
      label="The story in pictures"
      items={panels}
      itemKey={(p) => p.id}
      itemLabel={(p) => p.caption}
      renderPicture={(p) => <p.Icon aria-hidden className="size-[1em]" strokeWidth={1.5} />}
      renderCaption={(p) => p.caption}
      state={() => "open"}
      marks={marks}
      reading="p2"
      onChoose={() => {}}
      size="lg"
      columns={3}
    />
  ),
};

/** A story's answers as words that wrap and scale to the tile (`fitText`), the longest setting every tile's size. */
export const LongAnswers: Story = { args: { items: storyAnswers, size: "lg", fitText: true } };

/** The same on a phone: one column when two answers would not fit at a readable size. */
export const LongAnswersPhone: Story = {
  tags: ["visual-phone"],
  args: { items: storyAnswers, size: "lg", fitText: true },
};

/** Wrapped answers with a speaker on each tile: the words stay clear of it. */
export const LongAnswersWithSpeakersPhone: Story = {
  tags: ["visual-phone"],
  args: { items: longestAnswers, size: "lg", fitText: true, speakers: true },
};

/** The longest realistic answers (about nine words) on a phone: the whole answer shows, tiles growing taller past the smallest size. */
export const LongestAnswersPhone: Story = {
  tags: ["visual-phone"],
  args: { items: longestAnswers, size: "lg", fitText: true, states: { [longestAnswers[1]!.id]: "wrong" } },
};

/** The longest answers on a wide screen. */
export const LongestAnswers: Story = {
  tags: ["visual-wide"],
  args: { items: longestAnswers, size: "lg", fitText: true },
};
