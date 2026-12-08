import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { Moon, Square, Star } from "lucide-react";
import { FoldMirror, ShapeFigure, StampGrid, type StampCells } from "../src";

// A grid you stamp onto: a repeating pattern, a symmetric picture with a mirror line, a shape to copy.

const stamps = [
  { id: "star", label: "star", render: <Star aria-hidden className="text-primary" /> },
  { id: "moon", label: "moon", render: <Moon aria-hidden className="text-info" /> },
  { id: "block", label: "block", render: <Square aria-hidden className="fill-foreground" /> },
];
const make = (rows: number, columns: number, fill: (y: number, x: number) => string | null): StampCells =>
  Array.from({ length: rows }, (_, y) => Array.from({ length: columns }, (_, x) => fill(y, x)));

function Playground({
  start,
  mirror,
  target,
}: {
  start: StampCells;
  mirror?: "vertical" | "horizontal";
  target?: StampCells;
}) {
  const [cells, setCells] = React.useState(start);
  return (
    <StampGrid label="Your picture" cells={cells} onChange={setCells} stamps={stamps} mirror={mirror} target={target} />
  );
}

const meta = { title: "Data/StampGrid", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** A repeating pattern begun: star, moon, star, moon. */
export const Pattern: Story = {
  render: () => <Playground start={make(4, 6, (y, x) => (y === 0 ? (x % 2 ? "moon" : "star") : null))} />,
};

/** A mirror down the middle: half is stamped and the other half follows. */
export const Mirror: Story = {
  render: () => (
    <Playground mirror="vertical" start={make(5, 6, (y, x) => (x < 3 && (y + x) % 3 === 0 ? "block" : null))} />
  ),
};

/** Copy the shape: the target beside the empty grid. */
export const Copy: Story = {
  render: () => <Playground start={make(4, 4, () => null)} target={make(4, 4, (y, x) => (y >= x ? "block" : null))} />,
};

/** Fold the butterfly down its line: each cell shows the stamp it lands on, and a miss is marked with a cross as well as colour. */
export const Fold: Story = {
  tags: ["no-visual"],
  render: () => {
    const [folded, setFolded] = React.useState(true);
    const shape: StampCells = [
      ["star", "moon", "moon", "star"],
      [null, "block", "block", null],
      ["moon", "star", "block", "moon"],
    ];
    return <FoldMirror cells={shape} stamps={stamps} axis="vertical" folded={folded} onFold={setFolded} />;
  },
};

/** A figure of pieces, outlined to count them. */
export const FigureOutlined: Story = {
  render: () => (
    <ShapeFigure
      pieces={[
        { shape: "rect", x: 0, y: 1, w: 2, h: 2 },
        { shape: "triangle", x: 0, y: 0, w: 2, h: 1, corner: "bl" },
        { shape: "triangle", x: 2, y: 1, w: 2, h: 2, corner: "tl" },
      ]}
    />
  ),
};

/** The same figure as one silhouette, to find the pieces in it. */
export const FigureMerged: Story = {
  render: () => (
    <ShapeFigure
      look="merged"
      pieces={[
        { shape: "rect", x: 0, y: 1, w: 2, h: 2 },
        { shape: "triangle", x: 0, y: 0, w: 2, h: 1, corner: "bl" },
        { shape: "triangle", x: 2, y: 1, w: 2, h: 2, corner: "tl" },
      ]}
    />
  ),
};
