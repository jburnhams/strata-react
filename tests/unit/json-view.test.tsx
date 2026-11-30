import { describe, expect, it } from "vite-plus/test";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { JsonView, jsonBranchPaths, useExpanded } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Issue #442: any JSON value as a tree, the fallback when an app cannot show a value in its words.

const answer = {
  reply: "Sounds good,\nsee you then",
  scores: [0.5, 12],
  ok: true,
  missing: null,
  meta: { model: "m", nested: { deep: { deeper: 1 } } },
  "a/b": [],
};

const row = (name: RegExp | string) => screen.getByRole("row", { name });

describe("JsonView", () => {
  it("lists every branch's JSON Pointer, escaping ~ and /", () => {
    expect(jsonBranchPaths({ "a/b": { "c~d": [1] } })).toEqual(["", "/a~1b", "/a~1b/c~0d"]);
    expect(jsonBranchPaths(answer, 2)).toEqual(["", "/scores", "/meta"]);
    expect(jsonBranchPaths("text")).toEqual([]);
  });

  it("opens two levels at first and colours values by type", () => {
    renderWithStrata(<JsonView value={answer} label="Model output" />);
    expect(screen.getByRole("treegrid", { name: "Model output" })).toBeTruthy();
    expect(row(/^value/)).toHaveAttribute("aria-expanded", "true");
    expect(row(/^meta/)).toHaveAttribute("aria-expanded", "true");
    expect(row(/^nested/)).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("row", { name: /^deep/ })).toBeNull();
    const reply = within(row(/^reply/)).getByText(/Sounds good/);
    expect(reply.className).toContain("text-success");
    expect(within(row(/^ok/)).getByText("true").className).toContain("text-primary");
    expect(within(row(/^missing/)).getByText("null").className).toContain("italic");
    expect(within(row(/^0 /)).getByText("0.5").className).toContain("text-info");
    // An empty array is a value, not a branch.
    expect(row(/^a\/b/)).not.toHaveAttribute("aria-expanded");
    expect(within(row(/^a\/b/)).getByText("[]")).toBeTruthy();
    expect(row(/^nested 1\skey$/)).toBeTruthy();
  });

  it("opens with the chevron and the keyboard, and expands and collapses all", async () => {
    const user = userEvent.setup();
    renderWithStrata(<JsonView value={answer} label="Model output" />);
    await user.click(screen.getByRole("button", { name: /^Open nested/ }));
    expect(row(/^deep/)).toHaveAttribute("aria-expanded", "false");
    await user.click(row(/^deep/));
    await user.keyboard("{ArrowRight}");
    expect(row(/^deeper/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Collapse all" }));
    expect(screen.getAllByRole("row")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Expand all" }));
    expect(row(/^deeper/)).toBeTruthy();
  });

  it("takes its open set from useExpanded", () => {
    function Host() {
      const expanded = useExpanded({ initial: ["", "/meta", "/meta/nested"] });
      return <JsonView value={answer} label="Output" expanded={expanded} rootName="output" />;
    }
    renderWithStrata(<Host />);
    expect(row(/^output/)).toHaveAttribute("aria-expanded", "true");
    expect(row(/^scores/)).toHaveAttribute("aria-expanded", "false");
    expect(row(/^deep/)).toBeTruthy();
  });

  it("shows a scalar as one row with no buttons", () => {
    renderWithStrata(<JsonView value="just text" label="Output" />);
    expect(screen.getAllByRole("row")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Expand all" })).toBeNull();
  });
});
