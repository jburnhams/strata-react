import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Field, PartialDateField, type PartialDateValue } from "../src";

const meta = {
  title: "Forms/PartialDateField",
  component: PartialDateField,
  parameters: { layout: "padded" },
} satisfies Meta<typeof PartialDateField>;
export default meta;
type Story = StoryObj<typeof meta>;

function Demo({
  initial,
  allowCirca = true,
  disabled = false,
}: {
  initial: PartialDateValue;
  allowCirca?: boolean;
  disabled?: boolean;
}) {
  const [value, setValue] = React.useState<PartialDateValue>(initial);
  return (
    <div className="max-w-md">
      <Field label="Birth date" hint="Enter a year, month or exact day.">
        <PartialDateField value={value} onChange={setValue} allowCirca={allowCirca} disabled={disabled} />
      </Field>
    </div>
  );
}

export const Empty: Story = {
  args: { value: null, onChange: () => {} },
  render: () => <Demo initial={null} />,
};

export const ApproximateYear: Story = {
  args: { value: { date: "1985", precision: "circa" }, onChange: () => {} },
  render: () => <Demo initial={{ date: "1985", precision: "circa" }} />,
};

export const ExactDay: Story = {
  args: { value: { date: "1985-06-15", precision: "day" }, onChange: () => {} },
  render: () => <Demo initial={{ date: "1985-06-15", precision: "day" }} />,
};

export const Disabled: Story = {
  args: { value: { date: "1994-07", precision: "month" }, onChange: () => {}, disabled: true },
  render: () => <Demo initial={{ date: "1994-07", precision: "month" }} disabled />,
};
