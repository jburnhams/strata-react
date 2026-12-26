import type { Meta, StoryObj } from "@storybook/react-vite";
import { LivePlay } from "../src/play";
import { playable, thud } from "./fixtures/animations";

const meta = {
  title: "Media/LivePlay",
  component: LivePlay,
  parameters: { layout: "padded" },
  args: {
    label: "Beach ball",
    svg: playable,
    scene: { width: 600, height: 400, floor: 350, pixelsPerMetre: 250, x: 0.6, y: 0.8, vx: 0.6 },
    body: { radius: 0.16, mass: 0.1, restitution: 0.75, squash: { perMetrePerSecond: 0.085, max: 0.3, seconds: 0.13 } },
    className: "max-w-lg",
  },
} satisfies Meta<typeof LivePlay>;
export default meta;

export const Ready: StoryObj<typeof meta> = {};

/** Every hit plays one take, as hard as the hit. */
export const WithSound: StoryObj<typeof meta> = { args: { sound: thud() } };
