import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { MeasuringJug, ScaleDial, Thermometer } from "../src";

// A thermometer, a measuring jug and a scale's dial: read between the marks, or set to a target.

const meta = { title: "Data/MeasureDials", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** 23 degrees, a number on every tenth mark: read between 20 and 30. */
export const Temperature: Story = {
  render: () => <Thermometer value={23} min={0} max={40} step={1} labelEvery={10} className="w-28" />,
};

/** Below freezing. */
export const Freezing: Story = {
  render: () => <Thermometer value={-4} min={-10} max={20} step={2} labelEvery={5} className="w-28" />,
};

/** 350 millilitres, between the 300 and 400 marks. */
export const Jug: Story = {
  render: () => <MeasuringJug value={350} min={0} max={1000} step={50} labelEvery={2} className="w-36" />,
};

/** 2.5 kilograms on a five-kilogram dial. */
export const Dial: Story = { render: () => <ScaleDial value={2.5} min={0} max={5} step={0.5} labelEvery={2} /> };

/** Set the reading to a target. */
export const Settable: Story = {
  tags: ["no-visual"],
  render: () => {
    const [v, setV] = React.useState(200);
    return <MeasuringJug value={v} min={0} max={1000} step={50} labelEvery={2} onChange={setV} className="w-36" />;
  },
};

/** A scale that starts below zero and reads in halves: the marks and the liquid line up with the thumb's reach. */
export const SettableFreezing: Story = {
  tags: ["no-visual"],
  render: () => {
    const [v, setV] = React.useState(-2);
    return <Thermometer value={v} min={-10} max={20} step={2} labelEvery={5} onChange={setV} className="w-28" />;
  },
};

/** A dial in quarter kilograms, a number on every mark. */
export const FineDial: Story = { render: () => <ScaleDial value={0.75} min={0} max={2} step={0.25} labelEvery={1} /> };

/** A jug read at its top mark, full to the brim. */
export const FullJug: Story = {
  render: () => <MeasuringJug value={1000} min={0} max={1000} step={100} labelEvery={5} className="w-36" />,
};
