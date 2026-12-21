import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { OperationChain } from "../src";

// Directed arithmetic chain for the `operation-chain` MEP maths family.

const meta = { title: "Data/OperationChain", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Interactive intermediate and end nodes awaiting selection. */
export const Interactive: Story = {
  render: function InteractiveChain() {
    const [active, setActive] = React.useState<number>(1);
    return (
      <OperationChain
        nodes={[8, null, null]}
        operations={[
          ["+", 4],
          ["*", 2],
        ]}
        values={{ 1: 12 }}
        active={active}
        onSelectNode={setActive}
      />
    );
  },
};

/** Worked inverse example where the starting node is solved backwards. */
export const WorkedExample: Story = {
  render: () => (
    <OperationChain
      nodes={[null, 18, 6]}
      operations={[
        ["*", 3],
        ["/", 3],
      ]}
      values={{ 0: 6 }}
      statuses={{ 0: "correct" }}
    />
  ),
};

/** Feedback state mixing correct and wrong intermediate nodes across four operations. */
export const CheckedFeedback: Story = {
  render: () => (
    <OperationChain
      nodes={[10, null, null, null]}
      operations={[
        ["+", 6],
        ["-", 4],
        ["/", 2],
      ]}
      values={{ 1: 16, 2: 11, 3: 6 }}
      statuses={{ 1: "correct", 2: "wrong", 3: "correct" }}
    />
  ),
};

/** Disabled interactive chain for locked or review states. */
export const Disabled: Story = {
  render: () => (
    <OperationChain
      nodes={[12, null, null]}
      operations={[
        ["-", 5],
        ["*", 3],
      ]}
      values={{ 1: 7 }}
      disabled
      onSelectNode={() => {}}
    />
  ),
};
