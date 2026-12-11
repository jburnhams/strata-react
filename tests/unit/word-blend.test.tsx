import { describe, expect, it, vi } from "vite-plus/test";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WordBlend, type BlendSegment } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A word shown as its sounds (issue #543): tap each, slide to blend, or read and choose.

const segments: BlendSegment[] = [
  { id: "1", grapheme: "sh", phoneme: "sh" },
  { id: "2", grapheme: "i", phoneme: "i", say: "ih" },
  { id: "3", grapheme: "p", phoneme: "p" },
];
const choices = [
  { id: "ship", label: "ship", picture: "🚢" },
  { id: "sheep", label: "sheep", picture: "🐑" },
];
const marks = { picked: "Chosen" };

describe("WordBlend", () => {
  it("says a sound when its box is pressed, and counts a sound pressed again as a replay", async () => {
    const onSay = vi.fn();
    const onSegment = vi.fn();
    renderWithStrata(
      <WordBlend
        label="Read the word"
        word="ship"
        segments={segments}
        mode="tap"
        onSay={onSay}
        onSegment={onSegment}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "i" }));
    expect(onSay).toHaveBeenLastCalledWith("ih");
    expect(onSegment).toHaveBeenLastCalledWith(segments[1], 0);
    await userEvent.click(screen.getByRole("button", { name: "sh" }));
    await userEvent.click(screen.getByRole("button", { name: "i" }));
    expect(onSegment).toHaveBeenLastCalledWith(segments[1], 1);
  });

  it("keeps a digraph in one box and marks a tricky one, naming each", () => {
    const { container } = renderWithStrata(
      <WordBlend label="Read the word" word="the" segments={[{ id: "1", grapheme: "the", tricky: true }]} mode="tap" />,
    );
    expect(screen.getByRole("button", { name: "the, tricky" })).toBeInTheDocument();
    expect(container.querySelector("[data-tricky]")).not.toBeNull();
    expect(screen.getByRole("list", { name: "the" })).toBeInTheDocument();
  });

  it("slides to blend: each sound lights and is said as it is reached, then the word, once", async () => {
    const onSay = vi.fn();
    const onBlend = vi.fn();
    const { container } = renderWithStrata(
      <WordBlend
        label="Read the word"
        word="ship"
        segments={segments}
        mode="slide"
        slideLabel="Slide to blend"
        onSay={onSay}
        onBlend={onBlend}
      />,
    );
    screen.getByRole("slider", { name: "Slide to blend" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onSay.mock.calls).toEqual([["sh"]]);
    expect(container.querySelectorAll("[data-lit]")).toHaveLength(1);
    await userEvent.keyboard("{End}");
    expect(onSay.mock.calls).toEqual([["sh"], ["p"], ["ship"]]);
    expect(onBlend).toHaveBeenCalledTimes(1);
    await userEvent.keyboard("{ArrowLeft}{End}");
    expect(onBlend).toHaveBeenCalledTimes(2);
  });

  it("says nothing in read mode, where the boxes are not buttons, and the child chooses the picture", async () => {
    const onSay = vi.fn();
    const onChoose = vi.fn();
    renderWithStrata(
      <WordBlend
        label="Read the word"
        word="ship"
        segments={segments}
        mode="read"
        choices={choices}
        marks={marks}
        onSay={onSay}
        onChoose={onChoose}
      />,
    );
    expect(screen.queryByRole("button", { name: "sh" })).toBeNull();
    await userEvent.click(screen.getByRole("row", { name: "ship" }));
    expect(onChoose).toHaveBeenCalledWith(choices[0]);
    expect(onSay).not.toHaveBeenCalled();
  });

  it("starts afresh when the word changes", async () => {
    const onSegment = vi.fn();
    const { rerender } = renderWithStrata(
      <WordBlend label="x" word="ship" segments={segments} mode="tap" onSegment={onSegment} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "sh" }));
    rerender(
      <WordBlend
        label="x"
        word="shop"
        segments={[
          { id: "1", grapheme: "sh", phoneme: "sh" },
          { id: "9", grapheme: "o" },
        ]}
        mode="tap"
        onSegment={onSegment}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "sh" }));
    expect(onSegment).toHaveBeenLastCalledWith(expect.objectContaining({ id: "1" }), 0);
  });

  it("needs words for the slider and marks for its choices", () => {
    expect(() => renderWithStrata(<WordBlend label="x" word="ship" segments={segments} mode="slide" />)).toThrow(
      RangeError,
    );
    expect(() =>
      renderWithStrata(<WordBlend label="x" word="ship" segments={segments} mode="read" choices={choices} />),
    ).toThrow(RangeError);
  });

  it("is drawn small inside a sentence, and only in tap mode with no choices", () => {
    expect(() => renderWithStrata(<WordBlend inline label="x" word="ship" segments={segments} mode="read" />)).toThrow(
      RangeError,
    );
    expect(() =>
      renderWithStrata(
        <WordBlend inline label="x" word="ship" segments={segments} mode="tap" choices={choices} marks={marks} />,
      ),
    ).toThrow(RangeError);
    const { container } = renderWithStrata(<WordBlend inline label="x" word="ship" segments={segments} mode="tap" />);
    // Phrasing content only, so it can sit in a sentence's span; the roles are still a named group of a list.
    expect(container.querySelector("section, ul, li")).toBeNull();
    expect(screen.getByRole("group", { name: "x" })).toHaveClass("inline-block");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getAllByRole("button")).toHaveLength(3);
  });
});
