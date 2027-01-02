import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  BranchingArrowsBoard,
  ClassificationBoard,
  FactorListBoard,
  MissingDigitBoard,
  FoldLinesBoard,
  NumberGridBoard,
  PrimeListBoard,
  type BranchingArrowsStimulus,
  type ClassificationStimulus,
  type FactorListStimulus,
  type MissingDigitStimulus,
  type FoldLinesStimulus,
  type NumberGridStimulus,
  type PrimeListStimulus,
} from "../src/components/sorting-boards";
import rounds from "./fixtures/sorting-boards-rounds.json";

// Boards on rounds strata-python built.

const meta = { title: "Data/SortingBoards", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const go = () => {};

export const Arrows: Story = {
  render: () => (
    <BranchingArrowsBoard stimulus={rounds.branching_arrows.stimulus as BranchingArrowsStimulus} onSubmit={go} />
  ),
};
export const Grid: Story = {
  tags: ["visual-phone"],
  render: () => <NumberGridBoard stimulus={rounds.number_grid.stimulus as NumberGridStimulus} onSubmit={go} />,
};
export const Sort: Story = {
  render: () => (
    <ClassificationBoard
      stimulus={rounds.classification.stimulus as ClassificationStimulus}
      value={rounds.classification.answer}
      onSubmit={go}
    />
  ),
};
export const SortingFirst: Story = {
  render: () => (
    <ClassificationBoard
      stimulus={{ kind: "classification", values: [3, 8, 5, 2], matching_label: "odd", complement_label: "even" }}
      value={{ matching: [3], complement: [8] }}
      onSubmit={go}
    />
  ),
};
export const SortingOne: Story = {
  render: () => (
    <ClassificationBoard
      stimulus={{ kind: "classification", values: [3], matching_label: "odd", complement_label: "even" }}
      onSubmit={go}
    />
  ),
};
export const SortingPhone: Story = {
  tags: ["visual-phone"],
  render: () => (
    <ClassificationBoard stimulus={rounds.classification.stimulus as ClassificationStimulus} onSubmit={go} />
  ),
};
export const Primes: Story = {
  render: () => <PrimeListBoard stimulus={rounds.prime_list.stimulus as PrimeListStimulus} onSubmit={go} />,
};
export const Factors: Story = {
  render: () => <FactorListBoard stimulus={rounds.factor_list.stimulus as FactorListStimulus} onSubmit={go} />,
};
export const MissingDigits: Story = {
  tags: ["visual-phone"],
  render: () => <MissingDigitBoard stimulus={rounds.missing_digit.stimulus as MissingDigitStimulus} onSubmit={go} />,
};
export const Folds: Story = {
  tags: ["visual-phone"],
  render: () => (
    <FoldLinesBoard
      stimulus={rounds.fold_lines.stimulus as FoldLinesStimulus}
      value={{ folds: [{ angle: 0, colours: ["red", "blue"] }, { angle: 45, colours: ["red", "blue"] }, null, null] }}
      onSubmit={go}
    />
  ),
};
