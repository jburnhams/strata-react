import type { Meta, StoryObj } from "@storybook/react-vite";
import { BarModel, ColumnSum, MepMathsBoard } from "../src";

// A written sum in columns, and a bar model for a missing part.

const meta = { title: "Data/WrittenSums", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** 47 + 25 worked, the ten carried. */
export const AdditionWorked: Story = {
  render: () => <ColumnSum top={47} bottom={25} carries={[1, null]} answer={[7, 2]} />,
};

/** The ones are asked first, as the method goes. */
export const AdditionToFill: Story = {
  render: () => <ColumnSum top={47} bottom={25} answer={[null, null]} active={1} />,
};

/** Three columns, a carry into the thousands-free hundreds. */
export const Hundreds: Story = {
  render: () => <ColumnSum top={478} bottom={145} carries={[1, 1, null]} answer={[6, 2, 3]} />,
};

/** A take-away with a borrowed ten. */
export const TakeAway: Story = {
  render: () => (
    <ColumnSum
      top={52}
      bottom={27}
      op="-"
      borrows={[
        { crossed: 5, now: 4 },
        { crossed: 2, now: 12 },
      ]}
      answer={[2, 5]}
    />
  ),
};

/** Seven and what makes ten. */
export const MissingPart: Story = { render: () => <BarModel whole={10} parts={[7, null]} className="max-w-md" /> };

/** The parts known, the whole to find. */
export const MissingWhole: Story = { render: () => <BarModel whole={null} parts={[3, 4, 2]} className="max-w-md" /> };

/** Multi-term column addition with interactive carry and answer slots. */
export const ColumnAdditionMultiTermInteractive: Story = {
  render: () => (
    <ColumnSum
      terms={[34, 28, 19]}
      carries={[2, null]}
      activeCarry={0}
      answer={[8, null]}
      active={1}
      onSelectCarry={() => {}}
      onSelectAnswer={() => {}}
    />
  ),
};

/** A take-away on the maths board: only the answer is entered. */
export const ColumnSubtractionBoard: Story = {
  render: () => (
    <MepMathsBoard stimulus={{ kind: "column_addition", op: "-", terms: [52, 27], width: 2, check_carries: false }} />
  ),
};

/** Column addition feedback showing correct and wrong carries and answer digits. */
export const ColumnAdditionFeedback: Story = {
  render: () => (
    <ColumnSum
      terms={[47, 38]}
      carries={[1, 0]}
      carryStatuses={["correct", "correct"]}
      answer={[7, 5]}
      answerStatuses={["wrong", "correct"]}
      onSelectCarry={() => {}}
      onSelectAnswer={() => {}}
    />
  ),
};

/** Bar model interactive filled states with correct and wrong feedback. */
export const BarModelInteractiveFeedback: Story = {
  render: () => (
    <div className="flex max-w-md flex-col gap-6">
      <BarModel whole={10} parts={[7, null]} value={3} status="correct" onSelectMissing={() => {}} />
      <BarModel whole={null} parts={[3, 4, 2]} value={10} status="wrong" active onSelectMissing={() => {}} />
    </div>
  ),
};
