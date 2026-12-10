import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router";
import { FilterBar, chosenFilters, type FilterSelect } from "../../src";
import { renderWithStrata } from "../../src/testing";

const fields: FilterSelect[] = [
  { param: "channel", label: "Channel", any: "Any channel", options: [{ value: "c1", label: "Workshop" }] },
  { param: "sort", label: "Order", any: "Newest first", options: [{ value: "views", label: "Most viewed" }] },
  { param: "length", label: "Length", any: "Any length", options: [{ value: "short", label: "Short" }], more: true },
];
const switches = [
  { param: "hd", label: "HD only" },
  { param: "captions", label: "Captions only" },
];

function Where() {
  return <output aria-label="url">{useLocation().search}</output>;
}
const url = () => screen.getByLabelText("url").textContent;

describe("chosenFilters", () => {
  it("keeps what the options offer and what is switched on, and ignores the rest", () => {
    const params = new URLSearchParams("channel=c1&sort=nonsense&hd=1&captions=yes");
    expect(chosenFilters(params, fields, switches)).toEqual({ channel: "c1", hd: "1" });
  });

  it("keeps any value while a field's options have not loaded", () => {
    const loading = [{ ...fields[0]!, options: [] }];
    expect(chosenFilters(new URLSearchParams("channel=c9"), loading)).toEqual({ channel: "c9" });
  });
});

describe("FilterBar", () => {
  it("puts main fields in the row and the rest behind a button that counts them", async () => {
    const user = userEvent.setup();
    renderWithStrata(
      <>
        <FilterBar label="Narrow the results" fields={fields} switches={switches} />
        <Where />
      </>,
      { route: "/?q=moon" },
    );
    expect(screen.getByRole("group", { name: "Narrow the results" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Length" })).toBeNull();
    await user.selectOptions(screen.getByRole("combobox", { name: "Order" }), "views");
    expect(url()).toBe("?q=moon&sort=views");
    await user.click(screen.getByRole("button", { name: "More filters" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Length" }), "short");
    await user.click(screen.getByRole("switch", { name: "HD only" }));
    expect(url()).toBe("?q=moon&sort=views&length=short&hd=1");
    expect(screen.getByRole("button", { name: "More filters (2)", hidden: true })).toBeInTheDocument();
    await user.click(screen.getByRole("switch", { name: "HD only" }));
    expect(url()).toBe("?q=moon&sort=views&length=short");
    await user.selectOptions(screen.getByRole("combobox", { name: "Length" }), "Any length");
    expect(url()).toBe("?q=moon&sort=views");
  });

  it("clears every panel choice in one update and leaves the row's choices and other params", async () => {
    const user = userEvent.setup();
    renderWithStrata(
      <>
        <FilterBar label="Narrow" fields={fields} switches={switches} moreLabel="Filters" />
        <Where />
      </>,
      { route: "/?q=moon&channel=c1&length=short&hd=1&captions=1" },
    );
    expect(screen.getByRole("combobox", { name: "Channel" })).toHaveValue("c1");
    await user.click(screen.getByRole("button", { name: "Filters (3)" }));
    await user.click(screen.getByRole("button", { name: "Clear these" }));
    expect(url()).toBe("?q=moon&channel=c1");
  });

  it("shows Any, not a blank select, for a kept value whose options have not loaded", () => {
    renderWithStrata(<FilterBar label="Narrow" fields={[{ ...fields[0]!, options: [] }]} />, { route: "/?channel=c9" });
    expect(screen.getByRole("combobox", { name: "Channel" })).toHaveDisplayValue("Any channel");
  });

  it("draws no panel button when it has nothing for one", () => {
    renderWithStrata(<FilterBar label="Narrow" fields={fields.slice(0, 2)} className="mb-4" />);
    expect(screen.queryByRole("button", { name: /More filters/ })).toBeNull();
  });
});
