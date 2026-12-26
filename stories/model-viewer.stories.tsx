import type { Meta, StoryObj } from "@storybook/react-vite";
import { ModelViewer } from "../src/model";
import { delay, http } from "msw";
import hopping from "./fixtures/models/hopping-box.glb?url";
import burger from "./fixtures/models/burger.glb?url";
import wheelbarrow from "./fixtures/models/play-wheelbarrow.glb?url";
import still from "./fixtures/models/burger.png?url";

// One GLB, turned round. The burger is from KayKit's Restaurant Bits by Kay Lousberg (CC0,
// https://github.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0), packed into one file. The resting stories are
// baselines drawn by three.js in Chromium.

const meta = { title: "Data/ModelViewer", component: ModelViewer, parameters: { layout: "padded" } } satisfies Meta<
  typeof ModelViewer
>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Drag to turn, Ctrl or Cmd and the wheel (or a pinch) to zoom, right drag or Shift to pan; arrows, `+`, `-` and `0` from the keyboard. */
export const Loaded: Story = { args: { src: burger, label: "Burger", still, className: "max-w-sm" } };

/** Another opening view, in a wide box. */
export const FromTheSide: Story = {
  args: { src: burger, label: "Burger", camera: { yaw: 90, pitch: 0 }, aspect: "16/9", className: "max-w-xl" },
};

/** Lit like a photograph, with its shadow on the ground. */
export const Realistic: Story = { args: { src: burger, label: "Burger", look: "realistic", className: "max-w-sm" } };

/** Flat tones and an ink outline. */
export const Toon: Story = { args: { src: burger, label: "Burger", look: "toon", className: "max-w-sm" } };

/** No light and no perspective: a drawing, side on. */
export const Flat: Story = { args: { src: burger, label: "Burger", look: "flat", className: "max-w-sm" } };

/** Painted by hand in a dark room: a warm lamp up on the left, moonlight down the right side. */
export const LamplitLook: Story = { args: { src: burger, label: "Burger", look: "lamplit", className: "max-w-sm" } };

/** The same lamp hangs there from every side, so things painted apart fit one picture. */
export const LamplitWheelbarrow: Story = {
  args: { src: wheelbarrow, label: "Wheelbarrow", look: "lamplit", camera: { yaw: 230 }, className: "max-w-sm" },
};

/** A file with movements offers them in a list, and opens still. */
export const WithMovements: Story = { args: { src: hopping, label: "Box", className: "max-w-sm" } };

/** One playing, with Pause. */
export const Moving: Story = {
  args: { src: hopping, label: "Box", clip: "Hop", className: "max-w-sm" },
  tags: ["no-visual"],
};

/** The still stands in until the model can be drawn. */
export const Loading: Story = {
  args: { src: "/models/slow.glb", label: "Burger", still, className: "max-w-sm" },
  beforeEach: ({ msw }) => msw.use(http.get("/models/slow.glb", () => delay("infinite"))),
};

/** Without a still, a skeleton. */
export const LoadingWithNoStill: Story = {
  args: { src: "/models/slow.glb", label: "Burger", className: "max-w-sm" },
  beforeEach: Loading.beforeEach,
};

/** The file is missing: the still stays, with the reason and a way to try again. */
export const Failed: Story = {
  args: { src: "/models/gone.glb", label: "Burger", still, className: "max-w-sm" },
  beforeEach: ({ msw }) => msw.use(http.get("/models/gone.glb", () => new Response(null, { status: 404 }))),
};

/** A movement with a sound: it plays as the movement comes round, and Sound silences it. */
export const MovingWithSound: Story = {
  args: {
    src: hopping,
    label: "Box",
    clip: "Hop",
    sounds: [{ clip: "Hop", src: "/sounds/hop.wav" }],
    className: "max-w-sm",
  },
  tags: ["no-visual"],
};
