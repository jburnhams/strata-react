import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { Button, TileStrip, TileStripChoice, TileStripTrack, type TileTemplatePart } from "../src";

const ICONS = { Up: ArrowUp, Right: ArrowRight, Down: ArrowDown, Left: ArrowLeft } as const;
type Dir = keyof typeof ICONS;

function SequenceDemo({
  initial = [],
  initialPicked = null,
  max = 8,
  fixedSlots,
  currentIndex,
  locked = false,
  dropToRemove = false,
}: {
  initial?: Dir[];
  initialPicked?: number | null;
  max?: number;
  fixedSlots?: number;
  currentIndex?: number;
  locked?: boolean;
  dropToRemove?: boolean;
}) {
  const [items, setItems] = React.useState<Dir[]>(initial);
  const [picked, setPicked] = React.useState<number | null>(initialPicked);
  return (
    <section className="grid gap-3 rounded-surface border border-border bg-card p-3">
      <TileStrip
        items={items}
        max={max}
        fixedSlots={fixedSlots}
        picked={picked}
        onPick={setPicked}
        locked={locked}
        dropToRemove={dropToRemove}
        onChange={(next, nextPicked) => {
          setItems(next);
          setPicked(nextPicked);
        }}
        renderGhost={(dir) => {
          const Icon = ICONS[dir];
          return (
            <span className="inline-flex size-14 rotate-6 items-center justify-center rounded-control border-2 border-primary bg-background shadow-overlay">
              <Icon aria-hidden className="size-6" />
            </span>
          );
        }}
      >
        <TileStripTrack<Dir>
          label="Cards in order"
          currentIndex={currentIndex}
          itemLabel={(dir, i) => `Card ${i + 1}, ${dir}`}
          itemClassName={() => "size-14 p-0"}
          emptyClassName="size-14 p-0"
          nextLabel="Next card"
          emptyLabel="Empty square"
          binLabel="Take off"
          renderItem={(dir) => {
            const Icon = ICONS[dir];
            return <Icon aria-hidden className="size-6" />;
          }}
        />
        {!locked && (
          <div role="group" aria-label="Add a card" className="flex flex-wrap gap-2">
            {(Object.keys(ICONS) as Dir[]).map((dir) => {
              const Icon = ICONS[dir];
              return (
                <TileStripChoice key={dir} value={dir} className="flex-1">
                  {({ disabled, onClick }) => (
                    <Button variant="outline" disabled={disabled} onClick={onClick} className="min-w-fit flex-1">
                      <Icon aria-hidden />
                      <span>{dir}</span>
                    </Button>
                  )}
                </TileStripChoice>
              );
            })}
          </div>
        )}
      </TileStrip>
    </section>
  );
}

const TEMPLATE_TWO_BLANKS: TileTemplatePart<string>[] = [
  { kind: "fixed", key: "the", value: "the" },
  { kind: "fixed", key: "duck", value: "duck" },
  { kind: "fixed", key: "wears", value: "wears" },
  { kind: "fixed", key: "a", value: "a" },
  { kind: "blank", index: 0 },
  { kind: "blank", index: 1 },
];

const TEMPLATE_ONE_BLANK: TileTemplatePart<string>[] = [
  { kind: "fixed", key: "the", value: "the" },
  { kind: "fixed", key: "bear", value: "bear" },
  { kind: "fixed", key: "is", value: "is" },
  { kind: "blank", index: 0 },
];

function BlanksDemo({
  template,
  initial,
  initialPicked = 0,
  deck,
}: {
  template: TileTemplatePart<string>[];
  initial: (string | null)[];
  initialPicked?: number | null;
  deck: string[];
}) {
  const [slots, setSlots] = React.useState<(string | null)[]>(initial);
  const [picked, setPicked] = React.useState<number | null>(initialPicked);
  return (
    <section className="grid gap-3 rounded-surface border border-border bg-card p-3">
      <TileStrip
        slots={slots}
        template={template}
        picked={picked}
        onPick={setPicked}
        onChange={(next, nextPicked) => {
          setSlots(next);
          setPicked(nextPicked);
        }}
      >
        <TileStripTrack<string, string>
          label="Words in order"
          itemLabel={(word, i) => `Blank ${i + 1}, ${word}`}
          renderItem={(word) => word}
          blankClassName="min-h-12 min-w-16"
          itemClassName={() => "min-h-12"}
          fixedClassName="min-h-12"
        />
        <div role="group" aria-label="Add a word" className="flex flex-wrap gap-2">
          {deck.map((word) => (
            <TileStripChoice key={word} value={word}>
              {({ disabled, onClick }) => (
                <Button variant="outline" disabled={disabled} onClick={onClick}>
                  {word}
                </Button>
              )}
            </TileStripChoice>
          ))}
        </div>
      </TileStrip>
    </section>
  );
}

const meta = { title: "Data/TileStrip", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { render: () => <SequenceDemo /> };
export const Filled: Story = { render: () => <SequenceDemo initial={["Right", "Up", "Right"]} /> };
export const Highlighted: Story = {
  render: () => <SequenceDemo initial={["Right", "Up", "Right"]} initialPicked={1} />,
};
export const FixedSlots: Story = { render: () => <SequenceDemo initial={["Right", "Up"]} fixedSlots={5} /> };
export const ActiveStep: Story = { render: () => <SequenceDemo initial={["Right", "Up", "Right"]} currentIndex={1} /> };
export const Locked: Story = { render: () => <SequenceDemo initial={["Right", "Up", "Right", "Down"]} locked /> };
export const BlanksEmpty: Story = {
  render: () => (
    <BlanksDemo template={TEMPLATE_ONE_BLANK} initial={[null]} deck={["happy", "sad", "angry", "surprised"]} />
  ),
};
export const BlanksFilled: Story = {
  render: () => (
    <BlanksDemo
      template={TEMPLATE_TWO_BLANKS}
      initial={["blue", "hat"]}
      initialPicked={0}
      deck={["red", "blue", "hat", "crown"]}
    />
  ),
};
export const Phone: Story = {
  tags: ["visual-phone"],
  render: () => (
    <BlanksDemo
      template={TEMPLATE_TWO_BLANKS}
      initial={["blue", "hat"]}
      initialPicked={0}
      deck={["red", "blue", "hat", "crown"]}
    />
  ),
};
export const DropToRemove: Story = {
  render: () => <SequenceDemo initial={["Right", "Up", "Right"]} max={8} dropToRemove />,
};
export const DropToRemoveFull: Story = {
  render: () => <SequenceDemo initial={["Right", "Up", "Right"]} max={3} dropToRemove />,
};
export const PhoneLandscape: Story = {
  tags: ["visual-phone-landscape"],
  render: () => <SequenceDemo initial={["Right", "Up", "Right"]} max={8} dropToRemove />,
};
