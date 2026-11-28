import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { Button, PageHeader } from "../../src";
import { renderWithStrata } from "../../src/testing";

describe("PageHeader", () => {
  it("shows the finding beside its action", () => {
    renderWithStrata(
      <PageHeader title="Kiln room" finding={{ text: "Kiln 2 is cooling.", action: <Button>Open</Button> }} />,
    );
    expect(screen.getByText("Kiln 2 is cooling.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Open" })).toBeInTheDocument();
  });

  it("holds a hidden finding's room without showing it to anyone", () => {
    renderWithStrata(
      <PageHeader
        title="Put 3 apples in the basket"
        finding={{ text: "That’s right.", action: <Button>Next</Button>, hidden: true }}
      />,
    );
    // Not reachable by a reader or the keyboard, but drawn (invisible), so what is under the header does not move when it appears.
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    const row = screen.getByText("That’s right.").parentElement!;
    expect(row).toHaveClass("invisible");
    expect(row).toHaveAttribute("inert");
    expect(row).toHaveAttribute("aria-hidden", "true");
  });
});
