import type { Meta, StoryObj } from "@storybook/react-vite";
import { waitFor, within } from "storybook/test";
import { HandwritingBox } from "../src";

const meta = {
  title: "Exercises/HandwritingBox",
  component: HandwritingBox,
  args: { kind: "numbers", label: "Write the missing number", onUse: () => {} },
} satisfies Meta<typeof HandwritingBox>;

export default meta;

export const Empty: StoryObj<typeof meta> = {};

/** Prints a "1" on the box as a mouse would, for the states that only exist once something is written. */
async function writeOne(canvasElement: HTMLElement, x: number) {
  const sheet = await waitFor(() => {
    const found = canvasElement.querySelector<HTMLElement>('[role="img"]');
    if (!found?.getBoundingClientRect().width) throw new Error("not laid out");
    return found;
  });
  const box = sheet.getBoundingClientRect();
  const k = box.width / 800;
  const send = (type: string, y: number, buttons: number) =>
    sheet.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: "mouse",
        button: 0,
        buttons,
        clientX: box.left + x * k,
        clientY: box.top + y * k,
      }),
    );
  send("pointerdown", 60, 1);
  for (let y = 64; y <= 260; y += 4) send("pointermove", y, 1);
  send("pointerup", 260, 0);
}

export const Read: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    await writeOne(canvasElement, 400);
    await within(canvasElement).findByText("I read 1.");
  },
};

export const Refused: StoryObj<typeof meta> = {
  args: { accepts: () => false },
  play: async ({ canvasElement }) => {
    await writeOne(canvasElement, 400);
    await within(canvasElement).findByText(/does not go here/);
  },
};

export const Disabled: StoryObj<typeof meta> = { args: { disabled: true } };
