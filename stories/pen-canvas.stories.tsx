import type { Meta, StoryObj } from "@storybook/react-vite";
import { PenCanvas, type PenCanvasStimulus } from "../src/components/pen-canvas";
import type { CanvasEvent, CanvasResponse } from "../src/lib/canvas-events";

// The MEP pen canvas: a printed scene to colour, stamp, ring and trace. Fixed events, so the
// screenshots are the same every run.

const meta = {
  title: "Exercises/Pen canvas",
  component: PenCanvas,
  parameters: { layout: "padded" },
} satisfies Meta<typeof PenCanvas>;
export default meta;
type Story = StoryObj<typeof meta>;

const square = (cx: number, cy: number, r = 70): [number, number][] => [
  [cx - r, cy - r],
  [cx + r, cy - r],
  [cx + r, cy + r],
  [cx - r, cy + r],
];
const triangle = (cx: number, cy: number): [number, number][] => [
  [cx, cy - 80],
  [cx + 76, cy + 60],
  [cx - 76, cy + 60],
];

const colouring: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: [140, 380, 620, 860].map((x, i) => ({ id: `o${i}`, kind: "triangle", shape: triangle(x, 250) })),
    regions: [],
  },
  tools: ["fill", "pen", "eraser"],
  inks: ["red", "blue", "green"],
  instruction: "Colour two of the triangles red.",
  tasks: [{ id: "t1", type: "colour" }],
};

const placing: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: [{ id: "plate", kind: "decor", shape: square(500, 350, 260) }],
    regions: [{ id: "box", polygon: square(500, 350, 260) }],
  },
  tools: ["stamp", "eraser"],
  inks: ["black"],
  instruction: "Put three circles in the box.",
  tasks: [{ id: "t1", type: "place" }],
  stamp: { kind: "circle" },
};

const tracing: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: [
      {
        id: "g",
        kind: "guide",
        line: true,
        shape: [
          [388, 230],
          [430, 150],
          [560, 130],
          [640, 200],
          [380, 560],
          [660, 560],
        ],
      },
    ],
    regions: [{ id: "t1-copy1", polygon: square(850, 560, 100) }],
  },
  tools: ["pen", "eraser"],
  inks: ["black"],
  instruction: "Trace over the grey number two.",
  tasks: [{ id: "t1", type: "trace" }],
};

const saved = (events: CanvasEvent[]): CanvasResponse => ({ kind: "canvas", version: 1, submittedAt: 0, events });
const filled = (ink: string, ...objects: string[]) =>
  saved(objects.map((object, i) => ({ seq: i + 1, t: i, type: "fill", object, ink })));
const line = (seq: number, points: [number, number][]): CanvasEvent => ({
  seq,
  t: seq,
  type: "stroke",
  pointer: "pen",
  ink: "black",
  points: points.map(([x, y], i) => [x, y, i * 20, 0.5]),
});

const submit = () => {};

export const Empty: Story = { args: { stimulus: colouring, onSubmit: submit } };
export const Coloured: Story = {
  args: { stimulus: colouring, onSubmit: submit, defaultValue: filled("red", "o0", "o2") },
};
export const Right: Story = {
  args: { ...Coloured.args, verdict: { correct: true, score: 1 }, feedback: { message: "Well done." } },
};
export const Wrong: Story = {
  args: {
    stimulus: colouring,
    onSubmit: submit,
    defaultValue: filled("red", "o0", "o1", "o2"),
    verdict: { correct: false, score: 0, reason: "wrong_count" },
    feedback: { message: "Count the red ones again.", highlight: ["o0", "o1", "o2"] },
  },
};
export const ReadOnly: Story = { args: { ...Coloured.args, disabled: true } };
export const Stamped: Story = {
  args: {
    stimulus: placing,
    onSubmit: submit,
    defaultValue: saved(
      [360, 500, 640].map((x, i) => ({
        seq: i + 1,
        t: i,
        type: "stamp",
        id: `s${i}`,
        kind: "circle",
        at: [x, 350],
        ink: "black",
      })),
    ),
  },
};
export const Traced: Story = {
  args: {
    stimulus: tracing,
    onSubmit: submit,
    defaultValue: saved([
      line(1, [
        [390, 228],
        [440, 150],
        [555, 135],
        [635, 205],
        [500, 390],
        [385, 555],
        [655, 562],
      ]),
      line(2, [
        [810, 520],
        [850, 500],
        [880, 530],
        [815, 610],
        [890, 610],
      ]),
    ]),
  },
};
/** Six inks, four tools and many small objects. */
export const Crowded: Story = {
  args: {
    stimulus: {
      ...colouring,
      scene: {
        size: [1000, 700],
        objects: Array.from({ length: 24 }, (_, i) => ({
          id: `c${i}`,
          kind: "square",
          shape: square(100 + 160 * (i % 6), 100 + 165 * Math.floor(i / 6), 55),
        })),
        regions: [],
      },
      tools: ["pen", "fill", "stamp", "eraser"],
      inks: ["red", "blue", "green", "yellow", "brown", "black", "pink", "violet"],
      stamp: { kind: "circle" },
    },
    onSubmit: submit,
  },
};
export const Phone: Story = {
  tags: ["visual-phone"],
  args: { ...Wrong.args },
};

const house: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: [
      { id: "wall", kind: "shape", shape: square(500, 450, 170) },
      {
        id: "roof",
        kind: "shape",
        shape: [
          [500, 80],
          [720, 280],
          [280, 280],
        ],
      },
    ],
    regions: [],
  },
  tools: ["pen", "eraser"],
  inks: ["red", "blue", "yellow"],
  instruction: "Colour in the house. Stay inside the lines.",
  tasks: [{ id: "t1", type: "colour" }],
  line_width: 44,
};

/** A wide crayon: the printed outlines still show through what is coloured over them. */
export const Crayon: Story = {
  args: {
    stimulus: house,
    defaultValue: {
      kind: "canvas",
      version: 1,
      submittedAt: 0,
      events: [380, 430, 480, 530, 580].map((y, i) => ({
        seq: i + 1,
        t: i,
        type: "stroke",
        pointer: "pen",
        ink: "red",
        points: [
          [350, y, 0, 0.5],
          [650, y + 20, 10, 0.5],
        ],
      })),
    },
  },
};

const sums: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: ["7 + 5", "8 + 3", "4 + 6"].map((label, i) => ({
      id: `b${i}`,
      kind: "square",
      shape: square(200 + i * 300, 300, 110),
      label,
    })),
    regions: [],
  },
  tools: ["fill", "eraser"],
  inks: ["red", "blue", "green"],
  instruction: "Colour the sums that make 12 red, 11 blue and 10 green.",
  tasks: [{ id: "t1", type: "colour" }],
};

/** Sums printed on the things to colour. */
export const Labelled: Story = { args: { stimulus: sums } };

/** Nothing to colour can be the answer: Done asks once, then hands the blank sheet in. */
export const MayBeBlank: Story = { args: { stimulus: { ...sums, allow_blank: true }, onSubmit: () => {} } };

const card = (id: string, label: string, cx: number, cy: number) => ({
  id,
  kind: "card",
  label,
  shape: square(cx, cy, 90),
});

const shorter: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: [card("a", "3 cm", 180, 180), card("b", "5 cm", 500, 520), card("c", "8 cm", 820, 180)],
    regions: [],
  },
  tools: ["pen"],
  inks: ["black"],
  instruction: "Draw the missing “shorter than” arrows.",
  tasks: [{ id: "t1", type: "join", directed: true, given: [["a", "b"]] }],
};

/** Arrows between cards, one printed already. A line is drawn, or made by tapping one card then the other. */
export const Arrows: Story = {
  args: {
    stimulus: shorter,
    defaultValue: saved([
      line(1, [
        [590, 520],
        [820, 270],
      ]),
    ]),
  },
};

/** One card of each kind makes a choice; each choice kept is listed. */
export const Choices: Story = {
  args: {
    stimulus: {
      ...shorter,
      scene: {
        size: [1000, 700],
        objects: [
          card("fish", "fish", 250, 180),
          card("pie", "pie", 750, 180),
          card("peas", "peas", 250, 500),
          card("chips", "chips", 750, 500),
        ],
        regions: [],
      },
      instruction: "Choose a meal in two different ways.",
      tasks: [
        {
          id: "t1",
          type: "join",
          slots: [
            ["fish", "pie"],
            ["peas", "chips"],
          ],
        },
      ],
    },
    defaultValue: saved([{ seq: 1, t: 0, type: "combo", ids: ["fish", "chips"] }]),
  },
};

/** Numbers on the shapes so that every line adds to the total. */
export const LineSums: Story = {
  args: {
    stimulus: {
      ...shorter,
      scene: {
        size: [1000, 700],
        objects: [
          { id: "a", kind: "square", shape: square(200, 200, 80) },
          { id: "b", kind: "triangle", shape: triangle(500, 500) },
          { id: "c", kind: "square", shape: square(800, 200, 80) },
        ],
        regions: [],
      },
      instruction: "Make every line add up to 8.",
      tasks: [
        {
          id: "t1",
          type: "linesum",
          nodes: [{ id: "a" }, { id: "b", given: 3 }, { id: "c" }],
          lines: [
            ["a", "b"],
            ["b", "c"],
          ],
          total: 8,
        },
      ],
    },
    defaultValue: saved([{ seq: 1, t: 0, type: "value", node: "a", value: 5 }]),
  },
};

const area = (x: number, y: number, w: number, h: number): [number, number][] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

// Flags to colour in patterns, with sentences long enough to wrap.
const flags: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: [
      ...["orange", "white", "stripes", "spots", "triangles"].map((ink, i) => ({
        id: ink,
        kind: "flag",
        shape: area(30 + i * 192, 60, 170, 120),
      })),
      {
        id: "story",
        kind: "card",
        shape: area(40, 240, 330, 200),
        label: "Tom has six flags and gives two of them to Sam. How many flags does Tom have now?",
      },
      { id: "word", kind: "word", shape: area(440, 300, 200, 60), label: "elephant", hidden: true },
      {
        id: "side",
        kind: "side",
        shape: [
          [700, 260],
          [930, 420],
        ],
        line: true,
        hidden: true,
        priority: 1,
      },
    ],
    regions: [{ id: "place", polygon: area(700, 480, 250, 180), hidden: true }],
  },
  tools: ["pen", "fill"],
  inks: ["black", "orange", "white", "stripes", "spots", "triangles"],
  instruction: "Colour each flag.",
  tasks: [{ id: "t1", type: "colour" }],
};

const patterned = ["orange", "white", "stripes", "spots", "triangles", "stripes"].map((ink, i) => ({
  seq: i + 1,
  t: i,
  type: "fill" as const,
  object: i === 5 ? "side" : ink,
  ink,
}));

export const Textures: Story = {
  args: {
    stimulus: flags,
    defaultValue: {
      kind: "canvas",
      version: 1,
      submittedAt: 0,
      events: [
        ...patterned,
        ...["white", "stripes", "spots", "triangles"].map((ink, i) => ({
          seq: 7 + i,
          t: 7 + i,
          type: "stroke" as const,
          pointer: "pen" as const,
          ink,
          points: [[60, 500 + i * 45, 0, 0.5] as const, [600, 520 + i * 45, 100, 0.5] as const],
        })),
      ],
    },
  },
};

export const NoneAndSign: Story = {
  args: {
    stimulus: {
      kind: "pen_canvas",
      scene: {
        size: [1000, 700],
        objects: flags.scene.objects.slice(0, 1),
        regions: [{ id: "r", polygon: area(250, 240, 500, 360) }],
      },
      tools: ["pen"],
      inks: ["black"],
      instruction: "6 kg is balanced by how many 5 kg balls?",
      tasks: [{ id: "t1", type: "place", region: "r", none: true, sign: true }],
    },
    onSubmit: () => {},
    defaultValue: {
      kind: "canvas",
      version: 1,
      submittedAt: 0,
      events: [
        { seq: 1, t: 0, type: "none", task: "t1" },
        { seq: 2, t: 1, type: "sign", task: "t1", value: ">" },
      ],
    },
  },
};
