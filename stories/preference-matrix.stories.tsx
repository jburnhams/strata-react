import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { PreferenceMatrix } from "../src";

const CANDIDATES = [
  { id: "lightroom", label: "Lightroom" },
  { id: "auto5", label: "auto5" },
  { id: "auto1", label: "auto1" },
  { id: "auto3", label: "auto3", retired: true },
  { id: "neutral", label: "Neutral" },
];

const PAIRS = [
  { a: "auto5", b: "auto3", aWins: 21, bWins: 7, ties: 2 },
  { a: "auto5", b: "lightroom", aWins: 14, bWins: 18, ties: 3 },
  { a: "auto5", b: "auto1", aWins: 19, bWins: 11, ties: 4 },
  { a: "auto5", b: "neutral", aWins: 25, bWins: 2, ties: 0 },
  { a: "lightroom", b: "neutral", aWins: 19, bWins: 4, ties: 0 },
  { a: "auto1", b: "lightroom", aWins: 12, bWins: 18, ties: 1 },
  { a: "auto1", b: "auto3", aWins: 13, bWins: 11, ties: 3 },
  { a: "auto1", b: "neutral", aWins: 22, bWins: 3, ties: 0 },
];

function Stage({ variant = "default" as "default" | "sparse" | "empty" }) {
  const [selected, setSelected] = React.useState<readonly [string, string]>(
    variant === "sparse" ? ["auto5", "auto3"] : ["auto5", "lightroom"],
  );

  if (variant === "empty") {
    return (
      <div className="w-full max-w-3xl">
        <PreferenceMatrix
          label="Unstarted preference arena"
          note="No pairwise comparisons recorded yet."
          candidates={CANDIDATES.slice(0, 3)}
          pairs={[]}
        />
      </div>
    );
  }

  if (variant === "sparse") {
    return (
      <div className="w-full max-w-3xl">
        <PreferenceMatrix
          label="Sparse head-to-head sample"
          note="Uncompared pairs are shown as missing (—), never as 0% losses."
          candidates={CANDIDATES.slice(0, 4)}
          pairs={[
            { a: "auto5", b: "auto3", aWins: 21, bWins: 7, ties: 2 },
            { a: "auto5", b: "auto1", aWins: 4, bWins: 4, ties: 3 },
          ]}
          selectedPair={selected}
          onSelectPair={(s) => setSelected([s.rowId, s.colId])}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl">
      <PreferenceMatrix
        label="Blind pairwise arena — head-to-head matrix"
        note="Adaptive sampling from one photographer; row share of decisive votes with exact counts."
        candidates={CANDIDATES}
        pairs={PAIRS}
        selectedPair={selected}
        onSelectPair={(s) => setSelected([s.rowId, s.colId])}
      />
    </div>
  );
}

const meta = { title: "Data/PreferenceMatrix", component: Stage, tags: ["visual-wide"] } satisfies Meta<typeof Stage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Full head-to-head preference matrix with opposing contrast bar and retired variant badge. */
export const Default: Story = {};

/** Sparse matrix demonstrating explicit missing comparisons and tie-heavy cells. */
export const Sparse: Story = { args: { variant: "sparse" } };

/** Empty state before any votes have been cast. */
export const Empty: Story = { args: { variant: "empty" } };
