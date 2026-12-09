import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { Cat, Dog, Fish } from "lucide-react";
import { ChartBuilder, type ChartKind } from "../src";

// A chart built a count at a time, shown four ways for the same survey.

const categories = [
  { id: "cat", label: "Cat" },
  { id: "dog", label: "Dog" },
  { id: "fish", label: "Fish" },
];
const pictures = { cat: Cat, dog: Dog, fish: Fish } as const;

function Survey({ kind }: { kind: ChartKind }) {
  const [counts, setCounts] = React.useState<Record<string, number>>({ cat: 7, dog: 4, fish: 2 });
  return (
    <ChartBuilder
      label="Our favourite pets"
      categories={categories}
      counts={counts}
      onChange={setCounts}
      kind={kind}
      renderPicture={(c) => {
        const Icon = pictures[c.id as keyof typeof pictures];
        return <Icon aria-hidden strokeWidth={1.5} />;
      }}
    />
  );
}

const meta = { title: "Data/ChartBuilder", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Tally marks, gates of five. */
export const Tally: Story = { render: () => <Survey kind="tally" /> };
/** One picture per count. */
export const Pictogram: Story = { render: () => <Survey kind="pictogram" /> };
/** A bar of equal blocks per category. */
export const Blocks: Story = { render: () => <Survey kind="blocks" /> };
/** The counts as numerals in a table. */
export const Table: Story = { render: () => <Survey kind="table" /> };
