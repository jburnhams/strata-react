import type { Meta, StoryObj } from "@storybook/react-vite";
import { AnimationPlayer } from "../src";
import { bounce, swing, thud } from "./fixtures/animations";

const meta = {
  title: "Media/AnimationPlayer",
  component: AnimationPlayer,
  parameters: { layout: "padded" },
  args: {
    label: "Ball bouncing",
    svg: bounce,
    duration: 3,
    impacts: [
      { t: 0.75, speed: 4 },
      { t: 1.75, speed: 2 },
      { t: 2.4, speed: 1 },
    ],
    className: "max-w-lg",
  },
} satisfies Meta<typeof AnimationPlayer>;
export default meta;

export const Bouncing: StoryObj<typeof meta> = {};

/** One take of a hit, played quieter and duller for the softer ones. */
export const WithSound: StoryObj<typeof meta> = { args: { sound: thud(), loop: true } };

export const Swinging: StoryObj<typeof meta> = {
  args: { label: "Swing", svg: swing, duration: 2, impacts: [], loop: true, className: "max-w-xs" },
};
