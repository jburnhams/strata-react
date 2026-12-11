import { describe, expect, it, vi } from "vite-plus/test";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PictureCard, spokenName } from "../../src";
import { renderWithStrata } from "../../src/testing";

// One named story picture (issue #542).

describe("PictureCard", () => {
  it("builds the spoken name from article, plural and count", () => {
    expect(spokenName({ name: "hat", article: "a" })).toBe("a hat");
    expect(spokenName({ name: "hat", plural: "hats", count: 2 })).toBe("two hats");
    expect(spokenName({ name: "mouse", plural: "mice", count: 3 })).toBe("three mice");
    expect(spokenName({ name: "hat", count: 1, article: "a" })).toBe("a hat");
  });

  it("is a picture named for a screen reader, not a button, until it does something", () => {
    renderWithStrata(<PictureCard name="hat" article="a" src="/hat.png" />);
    expect(screen.getByRole("img", { name: "a hat" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says its name on press", async () => {
    const onSay = vi.fn();
    const onPress = vi.fn();
    renderWithStrata(<PictureCard name="hat" article="a" onSay={onSay} onPress={onPress} />);
    await userEvent.click(screen.getByRole("button", { name: "a hat" }));
    expect(onSay).toHaveBeenCalledWith("a hat");
    expect(onPress).toHaveBeenCalled();
  });

  it("draws the name when there is no picture or the file does not load", () => {
    const { container } = renderWithStrata(<PictureCard name="hat" src="/missing.png" />);
    const img = container.querySelector("img")!;
    fireEvent.error(img);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("hat")).toBeInTheDocument();
  });

  it("draws the name when there is neither a file nor an icon", () => {
    const { container } = renderWithStrata(<PictureCard name="hat" />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("hat")).toBeInTheDocument();
  });

  it("is a toggle only when it has a selected state, and wants words for its marks", () => {
    const { unmount } = renderWithStrata(<PictureCard name="hat" onPress={() => {}} />);
    expect(screen.getByRole("button", { name: "hat" })).not.toHaveAttribute("aria-pressed");
    unmount();
    renderWithStrata(<PictureCard name="hat" onPress={() => {}} selected={false} />);
    expect(screen.getByRole("button", { name: "hat" })).toHaveAttribute("aria-pressed", "false");
    expect(() => renderWithStrata(<PictureCard name="hat" correct />)).toThrow(RangeError);
  });

  it("marks right and wrong with a shape as well as a colour, and says so in its name", () => {
    const { container } = renderWithStrata(
      <PictureCard name="hat" correct marks={{ correct: "right", wrong: "not this one" }} />,
    );
    expect(container.querySelector("[data-mark='correct'] svg")).not.toBeNull();
    expect(screen.getByRole("img", { name: "hat, right" })).toBeInTheDocument();
  });

  it("is a skeleton while loading", () => {
    const { container } = renderWithStrata(<PictureCard name="hat" loading />);
    expect(container.querySelector("[aria-hidden]")).not.toBeNull();
    expect(screen.queryByText("hat")).toBeNull();
  });
});
