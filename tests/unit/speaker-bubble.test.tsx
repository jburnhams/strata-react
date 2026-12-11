import { describe, expect, it, vi } from "vite-plus/test";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SpeakerBubble } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Who said it (issue #532): a bubble over two to four characters.

type Who = { id: string; name: string; face: string };
const cast: Who[] = [
  { id: "duck", name: "the duck", face: "🦆" },
  { id: "cat", name: "the cat", face: "🐱" },
  { id: "dog", name: "the dog", face: "🐶" },
];
const props = {
  label: "Who said it?",
  speakers: cast,
  speakerKey: (w: Who) => w.id,
  speakerLabel: (w: Who) => w.name,
  renderSpeaker: (w: Who) => w.face,
  text: "Give it to me",
};

describe("SpeakerBubble", () => {
  it("shows the words and points its tail at the speaker, in that character's column", () => {
    const { container } = renderWithStrata(<SpeakerBubble {...props} from="cat" />);
    expect(screen.getByText("Give it to me")).toBeVisible();
    const tail = container.querySelector("[data-tail]") as HTMLElement;
    expect(tail).toHaveAttribute("data-tail", "cat");
    // the middle of the second of three columns: half the row, whatever the 1rem gaps take (jsdom simplifies the calc)
    expect(tail.style.left).toMatch(/50%/);
  });

  it("draws a sound icon and keeps the words for a screen reader when they are heard, not shown", () => {
    renderWithStrata(<SpeakerBubble {...props} showText={false} />);
    expect(screen.getByText("Give it to me")).toHaveClass("sr-only");
    expect(document.querySelector("section svg")).not.toBeNull(); // the sound icon
  });

  it("draws no tail while the speaker is not known, so it does not give the answer away", () => {
    const { container } = renderWithStrata(<SpeakerBubble {...props} from={null} />);
    expect(container.querySelector("[data-tail]")).toBeNull();
  });

  it("is a button to hear the line again when it has onSay", async () => {
    const onSay = vi.fn();
    renderWithStrata(<SpeakerBubble {...props} onSay={onSay} showText={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Hear: Give it to me" }));
    expect(onSay).toHaveBeenCalledTimes(1);
  });

  it("lets the characters be chosen like a ChoiceGrid, with its states and marks", async () => {
    const onChoose = vi.fn();
    renderWithStrata(
      <SpeakerBubble
        {...props}
        from={null}
        onChoose={onChoose}
        state={(w) => (w.id === "dog" ? "wrong" : "open")}
        marks={{ wrong: "Not this one", right: "Right", answer: "This one" }}
      />,
    );
    expect(screen.getByRole("row", { name: "the dog, not this one" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("row", { name: "the duck" }));
    expect(onChoose).toHaveBeenCalledWith(cast[0]);
  });

  it("lists the characters as pictures, not controls, with no onChoose", () => {
    renderWithStrata(<SpeakerBubble {...props} from="duck" />);
    expect(screen.getAllByRole("listitem").map((li) => li.getAttribute("aria-label"))).toEqual([
      "the duck",
      "the cat",
      "the dog",
    ]);
    expect(screen.queryByRole("grid")).toBeNull();
  });

  it("refuses fewer than two or more than four characters, and a speaker that is not there", () => {
    expect(() => renderWithStrata(<SpeakerBubble {...props} speakers={cast.slice(0, 1)} />)).toThrow(RangeError);
    const five = [...cast, { id: "cow", name: "the cow", face: "🐮" }, { id: "pig", name: "the pig", face: "🐷" }];
    expect(() => renderWithStrata(<SpeakerBubble {...props} speakers={five} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<SpeakerBubble {...props} from="cow" />)).toThrow(/no character/);
  });
});
