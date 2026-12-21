import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Brush, Eraser, Pencil } from "lucide-react";
import {
  BRUSHES,
  SketchPad,
  SizePicker,
  SwatchPicker,
  TilePicker,
  emptyDrawing,
  useDrawing,
  type Stroke,
} from "../src";

// Drawing with a pen, finger or mouse: the sheet with its ink painted on canvas, and the big
// choosers a child uses. The strokes are fixed data so the screenshots are the same every run.

const meta = {
  title: "Data/Sketch pad",
  parameters: { layout: "padded" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const wave = (y: number, amp = 20): [number, number, number][] =>
  Array.from({ length: 24 }, (_, i) => {
    const t = i / 23;
    return [60 + 480 * t, y + Math.sin(t * Math.PI * 2) * amp, 0.3 + 0.7 * Math.sin(t * Math.PI)];
  });

const star = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="96" height="96"><path fill="#f5b301" d="m12 2 3 6.5 7 .8-5.2 4.8 1.5 7-6.3-3.6-6.3 3.6 1.5-7L2 9.300l7-.8z"/></svg>',
)}`;

const sample: Stroke[] = [
  { id: "pen", brush: { ...BRUSHES.pen, width: 8 }, points: wave(50) },
  { id: "crayon", brush: { ...BRUSHES.pencil, colour: "#d92d20", width: 26, opacity: 1 }, points: wave(130) },
  { id: "marker", brush: { ...BRUSHES.marker, colour: "#1f9d55", width: 18, opacity: 0.6 }, points: wave(200, 40) },
  { id: "rainbow", brush: { ...BRUSHES.marker, width: 16, opacity: 1, rainbow: true }, points: wave(285) },
  { id: "star", brush: { ...BRUSHES.marker, width: 64 }, points: [[540, 345]], stamp: star },
];

function Pad({ strokes = [] }: { strokes?: Stroke[] }) {
  const state = useDrawing({ initial: { ...emptyDrawing(600, 400), strokes } });
  return (
    <div className="h-96 max-w-3xl">
      <SketchPad state={state} brush={{ ...BRUSHES.marker, opacity: 1 }} label="My picture" fixedSize />
    </div>
  );
}

/** A blank sheet: draw on it. */
export const Empty: Story = { render: () => <Pad /> };
/** A pen line with pressure, a crayon's grain, a see-through marker, a rainbow and a stamp. */
export const Drawn: Story = { render: () => <Pad strokes={sample} /> };

function Choosers() {
  const [colour, setColour] = React.useState("#2563eb");
  const [size, setSize] = React.useState("m");
  const [tool, setTool] = React.useState("crayon");
  return (
    <div className="grid gap-4">
      <TilePicker
        label="Tool"
        words
        value={tool}
        onChange={setTool}
        tiles={[
          { value: "pen", label: "Pen", picture: <Pencil /> },
          { value: "crayon", label: "Crayon", picture: <Brush /> },
          { value: "rubber", label: "Rubber", picture: <Eraser /> },
        ]}
      />
      <SwatchPicker
        label="Colour"
        value={colour}
        onChange={setColour}
        colours={[
          { value: "#1b1b1f", label: "Black" },
          { value: "#d92d20", label: "Red" },
          { value: "#f5b301", label: "Yellow" },
          { value: "#1f9d55", label: "Green" },
          { value: "#2563eb", label: "Blue" },
          { value: "#7c3aed", label: "Purple" },
        ]}
      />
      <SizePicker
        label="Brush size"
        value={size}
        onChange={setSize}
        sizes={[
          { value: "s", label: "Small", dot: 8 },
          { value: "m", label: "Medium", dot: 18 },
          { value: "l", label: "Big", dot: 30 },
        ]}
      />
    </div>
  );
}

/** The painting choosers: picture tiles with words, colour swatches and brush sizes. */
export const Pickers: Story = { render: () => <Choosers /> };
