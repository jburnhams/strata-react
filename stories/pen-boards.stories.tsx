import type { Meta, StoryObj } from "@storybook/react-vite";
import { GridWorkBoard, type GridWorkStimulus } from "../src/components/grid-work";
import { MirrorFoldBoard, type MirrorFoldStimulus } from "../src/components/mirror-fold";
import { PenCanvas, type PenCanvasStimulus } from "../src/components/pen-canvas";
import { ShapeAttributesBoard, type ShapeAttributesStimulus } from "../src/components/shape-attributes";
import type { CanvasResponse } from "../src/lib/canvas-events";

// The MEP grid, mirror and handwriting boards. Fixed values, so the screenshots are the same every run.

const meta = { title: "Exercises/Pen boards", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const grid = (s: Partial<GridWorkStimulus> & Pick<GridWorkStimulus, "task" | "prompt">): GridWorkStimulus => ({
  kind: "grid_work",
  instruction: s.prompt,
  ...s,
});
const find = grid({
  task: "find",
  prompt: "Find each shape where its numbers add up to 12.",
  grid: ["3315", "3425", "3431", "2243"],
  templates: [
    {
      id: "row",
      cells: [
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 0],
      ],
      colour: "blue",
    },
    {
      id: "block",
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ],
      colour: "red",
    },
  ],
  total: 12,
  need: 2,
});

export const FindShapes: Story = {
  render: () => <GridWorkBoard stimulus={find} value={{ placements: [{ template: "row", at: [0, 0] }] }} />,
};

/** One pair to find: the numbers themselves are pressed. */
export const PressThePair: Story = {
  render: () => (
    <GridWorkBoard
      stimulus={grid({
        task: "find",
        prompt: "Which two make 5?",
        grid: ["31", "24"],
        templates: [
          {
            id: "pair",
            cells: [
              [0, 0],
              [0, 1],
            ],
          },
        ],
        total: 5,
        need: 1,
      })}
      value={{ placements: [{ template: "pair", at: [0, 0] }] }}
    />
  ),
};

export const WriteInShapes: Story = {
  render: () => (
    <GridWorkBoard
      stimulus={{ ...find, write: true }}
      value={{ placements: [{ template: "block", at: [1, 1], written: [4, 2, null, null] }] }}
    />
  ),
};

export const FollowArrows: Story = {
  tags: ["visual-phone"],
  render: () => (
    <GridWorkBoard
      stimulus={grid({
        task: "path",
        prompt: "Start at the dot and follow the arrows.",
        cols: 7,
        rows: 6,
        start: [1, 4],
        steps: ["N", "NE", "E", "SE", "S"],
      })}
      value={{
        points: [
          [1, 4],
          [1, 3],
          [2, 2],
          [3, 2],
        ],
      }}
    />
  ),
};

const piece = (path: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="${path}" fill="#1f5fbf"/></svg>`)}`;
const ART: Record<string, string> = {
  a: piece("M0 0H10V10z"),
  b: piece("M0 10L5 0L10 10z"),
  c: piece("M0 0H5V10H0z"),
};

export const PlacePieces: Story = {
  render: () => (
    <GridWorkBoard
      stimulus={grid({
        task: "pieces",
        prompt: "Where does each piece belong?",
        cols: 4,
        rows: 3,
        pieces: ["a", "b", "c"].map((id) => ({ id, art: id })),
      })}
      value={{ pieces: { b: "B2" } }}
      art={(id) => ART[id]}
    />
  ),
};

const fold = (s: Partial<MirrorFoldStimulus> & Pick<MirrorFoldStimulus, "task" | "prompt">): MirrorFoldStimulus => ({
  kind: "mirror_fold",
  instruction: s.prompt,
  ...s,
});
const axis = [
  [500, 150],
  [500, 550],
] as const;
const house = fold({
  task: "half",
  prompt: "Draw the other half.",
  items: [
    {
      id: "a",
      axis,
      given: [
        [
          [500, 180],
          [340, 300],
          [340, 520],
          [500, 520],
        ],
      ],
    },
  ],
});
/** A pen line through the points, a sample every eighth of each side. */
const drawn = (...lines: [number, number][][]): CanvasResponse => ({
  kind: "canvas",
  version: 1,
  submittedAt: 0,
  events: lines.map((line, i) => ({
    seq: i + 1,
    t: i,
    type: "stroke",
    pointer: "pen",
    ink: "black",
    points: line.slice(1).flatMap((b, k) => {
      const a = line[k]!;
      return Array.from(
        { length: 9 },
        (_, j) => [a[0] + ((b[0] - a[0]) * j) / 8, a[1] + ((b[1] - a[1]) * j) / 8, j * 10, 0.5] as const,
      );
    }),
  })),
});

export const OtherHalf: Story = { render: () => <MirrorFoldBoard stimulus={house} /> };

export const FoldedOverWhenRight: Story = {
  render: () => (
    <MirrorFoldBoard
      stimulus={house}
      value={drawn([
        [500, 180],
        [660, 300],
        [660, 520],
        [500, 520],
      ])}
      verdict={{ correct: true, score: 1 }}
    />
  ),
};

export const MatchingDots: Story = {
  render: () => (
    <MirrorFoldBoard
      stimulus={fold({
        task: "dots",
        prompt: "Draw the dots on the other side so that both sides match.",
        items: [
          {
            id: "a",
            axis,
            dots: [
              [590, 250],
              [670, 420],
            ],
          },
        ],
      })}
    />
  ),
};

export const FinishTheRibbon: Story = {
  render: () => (
    <MirrorFoldBoard
      stimulus={fold({
        task: "strip",
        prompt: "Finish the ribbon so that it is 20 cm long.",
        strip: {
          fixed: [
            [100, 250],
            [420, 250],
          ],
          open: [
            [100, 320],
            [340, 320],
          ],
        },
        mode: "extend",
        units_per_cm: 40,
      })}
    />
  ),
};

const box = (x: number, y: number, w: number, h: number): [number, number][] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];
const writing: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: [],
    regions: [
      { id: "a", polygon: box(100, 80, 160, 160) },
      { id: "b", polygon: box(280, 80, 160, 160) },
      { id: "s", polygon: box(540, 60, 380, 300) },
      { id: "w", polygon: box(80, 440, 840, 180) },
    ],
  },
  tools: ["pen", "eraser"],
  inks: ["black"],
  instruction: "Copy the signs, draw a triangle and write ten and four.",
  tasks: [
    {
      id: "c",
      type: "copyrow",
      cells: [
        {
          id: "c1",
          region: "a",
          token: "plus",
          traced: true,
          paths: [
            [
              [180, 96],
              [180, 224],
            ],
            [
              [116, 160],
              [244, 160],
            ],
          ],
        },
        { id: "c2", region: "b", token: "plus", traced: false },
      ],
    },
    { id: "s", type: "shapes", region: "s" },
    { id: "w", type: "write", region: "w", reads: "numbers" },
  ],
};

export const Handwriting: Story = { render: () => <PenCanvas stimulus={writing} /> };

const shape = (
  s: Partial<ShapeAttributesStimulus> & Pick<ShapeAttributesStimulus, "prompt">,
): ShapeAttributesStimulus => ({
  kind: "shape_attributes",
  task: "construct",
  instruction: s.prompt,
  shapes: [],
  ask: [],
  colours: [],
  names: [],
  pairs: [],
  constraint: "triangle",
  grid: [6, 6],
  positions: 1,
  copies: {},
  scene: null,
  options: [],
  outlines: {},
  ...s,
});

export const TriangleFigures: Story = {
  render: () => (
    <ShapeAttributesBoard
      stimulus={shape({
        prompt: "Shade small triangles to make a bigger triangle, in four places.",
        figure: "triangle",
        side: 3,
        positions: 4,
      })}
      value={{
        triangles: [
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [1, 2],
          ],
        ],
      }}
    />
  ),
};

export const CopiesBesideTheGrid: Story = {
  render: () => (
    <ShapeAttributesBoard
      stimulus={shape({
        prompt: "Copy each shape on the grid, in the same colour.",
        constraint: "copies",
        reference: "outside",
        grid: [6, 4],
        copies: {
          red: [
            [0, 0],
            [1, 0],
            [1, 1],
          ],
          blue: [
            [0, 0],
            [0, 1],
          ],
        },
      })}
    />
  ),
};
