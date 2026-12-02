import type { Meta, StoryObj } from "@storybook/react-vite";
import { ConfusionMatrix } from "../src";

function Stage({ variant = "classification" as "classification" | "judge" }) {
  if (variant === "judge") {
    return (
      <div className="w-full max-w-3xl">
        <ConfusionMatrix
          label="Human vs Gemini Flash judge agreement"
          rowAxisLabel="Human"
          colAxisLabel="Model judge"
          rowLabels={["Prefer A", "Tie", "Prefer B"]}
          counts={[
            [24, 3, 2],
            [4, 9, 3],
            [1, 2, 27],
          ]}
          summary={[
            { label: "Exact agreement", value: "80.0%" },
            { label: "Cohen's kappa", value: "0.69" },
            { label: "Swap consistency", value: "91.4%" },
          ]}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl">
      <ConfusionMatrix
        label="Book plate kind classification (Qwen 3.5 VL)"
        rowAxisLabel="True kind"
        colAxisLabel="Predicted"
        rowLabels={["Engraving", "Woodcut", "Coloured plate", "Halftone"]}
        counts={[
          [38, 3, 0, 1],
          [2, 29, 0, 0],
          [0, 1, 18, 0],
          [1, 0, 1, 8],
        ]}
        summary={[
          { label: "Accuracy", value: "91.2%" },
          { label: "Macro F1", value: "0.89" },
        ]}
      />
    </div>
  );
}

const meta = { title: "Data/ConfusionMatrix", component: Stage, tags: ["visual-wide"] } satisfies Meta<typeof Stage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Multi-class classification confusion matrix. */
export const Classification: Story = {};

/** Human vs model judge agreement matrix. */
export const JudgeAgreement: Story = { args: { variant: "judge" } };
