import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { TAG_SLOTS, TagLozenge, tagColour } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A tag is a word on a tint chosen by its type's slot; with a route it is a link named "type: value".

describe("TagLozenge", () => {
  it("draws the value in the colour of its slot, as plain text without a route", () => {
    const { container } = renderWithStrata(
      <TagLozenge name="Christmas" slot={2} />,
    );
    expect(screen.getByText("Christmas")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    expect(container.firstElementChild).toHaveClass(
      "bg-tag-2-subtle",
      "text-tag-2",
    );
  });

  it("says the type before the value to assistive technology when it is not a link", () => {
    renderWithStrata(<TagLozenge name="Christmas" slot={0} type="Occasion" />);
    expect(screen.getByText("Occasion:")).toHaveClass("sr-only");
  });

  it("is a link to the tag's page named by its type and value", () => {
    renderWithStrata(
      <TagLozenge
        name="Christmas"
        slot={1}
        type="Occasion"
        to="/tags/occasion/christmas"
      />,
    );
    const link = screen.getByRole("link", { name: "Occasion: Christmas" });
    expect(link).toHaveAttribute("href", "/tags/occasion/christmas");
  });

  it("wraps a slot out of range, so a new type always has a colour", () => {
    expect(tagColour(0)).toBe(tagColour(TAG_SLOTS));
    expect(tagColour(Number.NaN)).toBe(tagColour(0));
    expect(tagColour(Number.POSITIVE_INFINITY)).toBe(tagColour(0));
    expect(tagColour(-1)).toBe(tagColour(TAG_SLOTS - 1));
    expect(
      new Set(Array.from({ length: TAG_SLOTS }, (_, i) => tagColour(i))).size,
    ).toBe(TAG_SLOTS);
  });
});
