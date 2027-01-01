import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  MeasurementConversionBoard,
  NumberOrderBoard,
  PlaceValueBoard,
  RomanNumeralsBoard,
  ShapePropertiesBoard,
  type MeasurementConversionStimulus,
  type NumberOrderStimulus,
  type PlaceValueStimulus,
  type RomanNumeralsStimulus,
  type ShapePropertiesStimulus,
} from "../src/components/number-boards";
import { userEvent, within } from "storybook/test";
import rounds from "./fixtures/number-boards-rounds.json";

// Number and shape boards on rounds strata-python built.

const meta = { title: "Data/NumberBoards", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const go = () => {};

export const Order: Story = {
  render: () => <NumberOrderBoard stimulus={rounds.number_order.stimulus as NumberOrderStimulus} onSubmit={go} />,
};
export const OrderWrong: Story = {
  render: () => (
    <NumberOrderBoard
      stimulus={rounds.number_order.stimulus as NumberOrderStimulus}
      value={{ values: [8, 23, 15, 34, 37] }}
      verdict={{ correct: false, score: 0.6, item_statuses: ["correct", "wrong", "wrong", "correct", "correct"] }}
      onSubmit={go}
    />
  ),
};
export const PlaceValue: Story = {
  tags: ["visual-phone"],
  render: () => <PlaceValueBoard stimulus={rounds.place_value.stimulus as PlaceValueStimulus} onSubmit={go} />,
};
export const ToRoman: Story = {
  render: () => <RomanNumeralsBoard stimulus={rounds.to_roman.stimulus as RomanNumeralsStimulus} onSubmit={go} />,
};
export const FromRoman: Story = {
  render: () => (
    <RomanNumeralsBoard
      stimulus={rounds.from_roman.stimulus as RomanNumeralsStimulus}
      value={rounds.from_roman.answer}
      onSubmit={go}
    />
  ),
};
export const Conversion: Story = {
  render: () => (
    <MeasurementConversionBoard stimulus={rounds.conversion.stimulus as MeasurementConversionStimulus} onSubmit={go} />
  ),
};
export const Solid: Story = {
  render: () => <ShapePropertiesBoard stimulus={rounds.solid.stimulus as ShapePropertiesStimulus} onSubmit={go} />,
};
export const UnitGrid: Story = {
  render: () => <ShapePropertiesBoard stimulus={rounds.grid.stimulus as ShapePropertiesStimulus} onSubmit={go} />,
};
const count = (name: string, n: number) => async (canvasElement: HTMLElement) => {
  const parts = await within(canvasElement).findAllByRole("button", { name });
  for (const part of parts.slice(0, n)) await userEvent.click(part);
};
export const CountingEdges: Story = {
  render: () => <ShapePropertiesBoard stimulus={rounds.solid.stimulus as ShapePropertiesStimulus} onSubmit={go} />,
  play: ({ canvasElement }) => count("edge", 7)(canvasElement),
};
export const CountingCorners: Story = {
  render: () => (
    <ShapePropertiesBoard
      stimulus={{ kind: "shape_properties", shape: "square-based-pyramid", property: "vertices", rows: [] }}
      onSubmit={go}
    />
  ),
  play: ({ canvasElement }) => count("corner", 5)(canvasElement),
};
export const CountingSquares: Story = {
  render: () => (
    <ShapePropertiesBoard
      stimulus={{ kind: "shape_properties", shape: "unit-grid", property: "area", rows: ["110", "111"] }}
      onSubmit={go}
    />
  ),
  play: ({ canvasElement }) => count("square", 3)(canvasElement),
};
