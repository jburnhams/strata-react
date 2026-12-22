import type { Meta, StoryObj } from "@storybook/react-vite";
import { PictureScene, PictureSceneBoard } from "../src/components/picture-scene";
import type { SceneData, SceneNode } from "../src/lib/scene";

// Pictures a question relies on, drawn from a typed node list. Every node type appears somewhere here.

const meta = { title: "Data/PictureScene", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const node = (id: string, type: SceneNode["type"], x: number, y: number, rest: Partial<SceneNode> = {}): SceneNode => ({
  id,
  type,
  at: [x, y],
  ...rest,
});

const kinds = [
  "apple",
  "ball",
  "balloon",
  "block",
  "boat",
  "book",
  "box",
  "bucket",
  "candle",
  "car",
  "castle",
  "chair",
  "cup",
  "duck",
  "egg",
  "fish",
  "flower",
  "house",
  "ladybird",
  "leaf",
  "pencil",
  "person",
  "star",
  "sweet",
  "toadstool",
  "tree",
  "mystery",
];

const objects: SceneData = {
  nodes: kinds.map((kind, i) =>
    node(`k${i}`, "object", 80 + (i % 7) * 140, 80 + Math.floor(i / 7) * 160, { size: 100, props: { kind } }),
  ),
};

/** Every object kind, and an unknown one as a named token. */
export const ObjectKinds: Story = { render: () => <PictureScene scene={objects} alt="Many things" /> };

const colours = ["red", "orange", "yellow", "green", "blue", "purple", "pink", "brown", "grey", "black", "white"];
const forms = ["circle", "ellipse", "semicircle", "polygon"];

/** Shapes, outlines, rotation and each colour with its own mark; object states below. */
export const ShapesAndColours: Story = {
  render: () => (
    <PictureScene
      alt="Coloured shapes"
      scene={{
        nodes: [
          ...colours.map((colour, i) =>
            node(`c${i}`, "shape", 80 + (i % 6) * 160, 90 + Math.floor(i / 6) * 150, {
              size: 110,
              props: {
                form: forms[i % 4],
                colour,
                ...(i % 4 === 3
                  ? {
                      points: [
                        [0, 10],
                        [5, 0],
                        [10, 10],
                      ],
                    }
                  : {}),
              },
            }),
          ),
          node("o1", "shape", 120, 430, {
            size: 120,
            rotate: 30,
            props: {
              form: "polygon",
              points: [
                [0, 0],
                [4, 0],
                [4, 2],
                [0, 2],
              ],
              fill: false,
            },
          }),
          node("o2", "shape", 300, 430, { size: 120, rotate: 180, props: { form: "semicircle" } }),
          ...["whole", "broken", "lit", "burnt", "fallen", "upright"].map((state, i) =>
            node(`s${i}`, "object", 100 + i * 160, 600, { size: 100, props: { kind: "candle", state } }),
          ),
        ],
      }}
    />
  ),
};

/** Coins, dice, dominoes, a label, points, lines and a digit grid. */
export const CoinsDiceDiagrams: Story = {
  render: () => (
    <PictureScene
      alt="Coins, dice and a diagram"
      scene={{
        nodes: [
          ...[1, 2, 5, 10, 20, 50, 100, 200].map((pence, i) =>
            node(`m${i}`, "coin", 70 + i * 122, 80, { size: 100, props: { pence } }),
          ),
          ...[1, 2, 3, 4, 5, 6].map((value, i) =>
            node(`d${i}`, "die", 70 + i * 122, 220, { size: 90, props: { value } }),
          ),
          node("dom", "domino", 850, 220, { size: 200, props: { left: 3, right: 5 } }),
          node("a", "point", 80, 380, { size: 24 }),
          node("b", "point", 380, 560, { size: 24 }),
          node("l1", "line", 230, 470, { props: { from: "a", to: "b", arrow: true } }),
          node("l2", "line", 230, 470, { props: { from: [80, 560], to: [380, 380], dashed: true } }),
          node("g", "grid", 620, 500, {
            size: 300,
            props: {
              cols: 4,
              rows: 3,
              cells: [
                ["1", "2", null, "#"],
                [null, "#", "3", null],
                ["4", null, null, "5"],
              ],
            },
          }),
          node("t", "label", 880, 500, { size: 180, props: { text: "Start" } }),
        ],
      }}
    />
  ),
};

/** Ruler over segments, strip, bottle, number line, clock and solids. */
export const Measures: Story = {
  render: () => (
    <PictureScene
      alt="Things to measure"
      scene={{
        unit_cm: 60,
        nodes: [
          node("seg", "line", 250, 80, { props: { from: [100, 80], to: [460, 80] } }),
          node("r", "ruler", 400, 150, { props: { length_cm: 10 } }),
          node("st", "strip", 400, 260, { size: 600, props: { cells: 8, fills: ["yellow", "red", "yellow"] } }),
          node("bo", "bottle", 860, 190, { size: 300, props: { divisions: 10, level: 7 } }),
          node("nl", "numberline", 430, 380, {
            size: 800,
            props: { min: 0, max: 20, step: 1, labelled: [0, 5, 10, 15, 20] },
          }),
          node("cl", "clock", 130, 550, { size: 220, props: { hour: 3, minute: 45 } }),
          node("cu", "cubes", 450, 560, {
            size: 240,
            props: {
              heights: [
                [3, 2, 1],
                [1, 2, 0],
              ],
            },
          }),
        ],
      }}
    />
  ),
};

const balance = (tilt: string): SceneData => {
  const drop = tilt === "left" ? 56 : tilt === "right" ? -56 : 0;
  return {
    nodes: [
      node("bal", "balance", 500, 340, { size: 560, props: { tilt } }),
      node("pl", "container", 321, 368 + drop, { size: 168, in: "bal", props: { shape: "tray" } }),
      node("pr", "container", 679, 368 - drop, { size: 168, in: "bal", props: { shape: "tray" } }),
      ...[0, 1, 2].map((i) =>
        node(`a${i}`, "object", 275 + i * 46, 368 + drop, { size: 44, in: "pl", props: { kind: "apple" } }),
      ),
      node("box", "object", 679, 368 - drop, { size: 56, in: "pr", props: { kind: "box" } }),
    ],
  };
};

/** Left side down. */
export const BalanceLeft: Story = { render: () => <PictureScene scene={balance("left")} alt="A balance" /> };
/** Level. */
export const BalanceLevel: Story = { render: () => <PictureScene scene={balance("level")} alt="A balance" /> };
/** Right side down. */
export const BalanceRight: Story = { render: () => <PictureScene scene={balance("right")} alt="A balance" /> };

/** Every container shape with a label. */
export const Containers: Story = {
  render: () => (
    <PictureScene
      alt="Containers"
      scene={{
        nodes: ["oval", "box", "plate", "pot", "purse", "tray", "shelf", "jar"].map((shape, i) =>
          node(`c${i}`, "container", 130 + (i % 4) * 245, 180 + Math.floor(i / 4) * 320, {
            size: 220,
            props: { shape, label: shape },
          }),
        ),
      }}
    />
  ),
};

/** A year calendar. */
export const Calendar: Story = {
  render: () => (
    <PictureScene
      alt="A calendar"
      scene={{ nodes: [node("cal", "calendar", 500, 350, { size: 860, props: { year: 2018 } })] }}
    />
  ),
};

const sharing: SceneData = {
  nodes: [
    node("box-l", "container", 250, 500, { size: 420, interactive: "drop", props: { shape: "box", label: "Left" } }),
    node("box-r", "container", 750, 500, { size: 420, interactive: "drop", props: { shape: "box", label: "Right" } }),
    ...Array.from({ length: 14 }, (_, i) =>
      node(`c${i}`, "coin", 80 + 130 * (i % 7), 80 + 100 * Math.floor(i / 7), {
        size: 70,
        interactive: "drag",
        props: { pence: 1 },
      }),
    ),
  ],
};

/** Coins to drag into two boxes. */
export const Draggable: Story = { render: () => <PictureScene scene={sharing} alt="Coins and two boxes" /> };

/** Ringed, numbered and marked right or wrong. */
export const Feedback: Story = {
  render: () => (
    <PictureScene
      scene={[{ kind: "boat", items: 6 }]}
      alt="Boats"
      numbered={["g1-boat-1", "g1-boat-2", "g1-boat-3"]}
      highlight={["g1-boat-4"]}
      statuses={{ "g1-boat-5": "correct", "g1-boat-6": "wrong" }}
    />
  ),
};

/** Read-only: nothing moves. */
export const ReadOnly: Story = { render: () => <PictureScene scene={sharing} alt="Coins" disabled /> };

/** A scene-count stimulus with its instruction, at phone width. */
export const Phone: Story = {
  tags: ["visual-phone"],
  render: () => (
    <PictureSceneBoard
      stimulus={{
        instruction: "Count the things.",
        scene: [
          { kind: "boat", items: 12 },
          { kind: "flower", items: 4 },
        ],
      }}
    />
  ),
};
