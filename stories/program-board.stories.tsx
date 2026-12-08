import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { GridWorld, ProgramTray, type TrayStep } from "../src";

// The board a program runs on, and the tray the program is built in.

const meta = { title: "Data/ProgramBoard", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** A robot to take to the flag: walls and a pit in the way. */
export const Board: Story = {
  render: () => (
    <GridWorld
      width={5}
      height={4}
      position={[0, 3]}
      facing="north"
      goal={[4, 0]}
      walls={[
        [1, 1],
        [1, 2],
        [3, 2],
      ]}
      pits={[[2, 0]]}
    />
  ),
};

/** Part way through a run: the trail shows where it has been. */
export const Running: Story = {
  render: () => (
    <GridWorld
      width={5}
      height={4}
      position={[2, 3]}
      facing="east"
      goal={[4, 0]}
      walls={[[1, 1]]}
      path={[
        [0, 3],
        [1, 3],
        [2, 3],
      ]}
    />
  ),
};

/** As a simple map: a key and a compass. */
export const Map: Story = {
  render: () => (
    <GridWorld
      width={6}
      height={4}
      position={[1, 1]}
      facing="south"
      goal={[5, 3]}
      walls={[
        [2, 1],
        [3, 1],
        [3, 2],
      ]}
      pits={[[4, 0]]}
      legend
      compass
    />
  ),
};

/** A program with a repeat block, the second step lit while it runs. */
export const Tray: Story = {
  render: () => {
    const start: TrayStep[] = ["forward", { repeat: 3, body: ["forward", "right"] }, "left"];
    const [steps, setSteps] = React.useState(start);
    const [open, setOpen] = React.useState<number | undefined>(1);
    return (
      <ProgramTray
        label="Your program"
        steps={steps}
        onChange={setSteps}
        palette={["forward", "left", "right", "repeat"]}
        open={open}
        onOpen={setOpen}
        active={[1, 0]}
      />
    );
  },
};

/** An empty tray with a limit of four tiles. */
export const EmptyTray: Story = {
  render: () => {
    const [steps, setSteps] = React.useState<TrayStep[]>([]);
    return <ProgramTray label="Your program" steps={steps} onChange={setSteps} limit={4} />;
  },
};
