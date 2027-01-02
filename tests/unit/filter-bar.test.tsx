import { describe, expect, it, vi } from "vite-plus/test";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation, useSearchParams } from "react-router";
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

describe("FilterBar search", () => {
  const search = { param: "q", label: "Search", delay: 50, placeholder: "repository or reason" };

  it("holds what is typed in the URL after a pause, leaves the other params and drops it when emptied", async () => {
    const user = userEvent.setup();
    renderWithStrata(
      <>
        <FilterBar label="Narrow" fields={fields} search={search} />
        <Where />
      </>,
      { route: "/?channel=c1" },
    );
    const box = screen.getByRole("searchbox", { name: "Search" });
    await user.type(box, "moon");
    expect(url()).toBe("?channel=c1"); // not yet: the URL follows after the pause
    await waitFor(() => expect(url()).toBe("?channel=c1&q=moon"));
    await user.clear(box);
    await waitFor(() => expect(url()).toBe("?channel=c1"));
  });

  it("does not take its own text in the URL for a change from outside: what was typed since stays", async () => {
    const user = userEvent.setup();
    renderWithStrata(
      <>
        <FilterBar label="Narrow" fields={fields} search={search} />
        <Where />
      </>,
    );
    const box = screen.getByRole("searchbox", { name: "Search" });
    await user.type(box, "moon ");
    await waitFor(() => expect(url()).toBe("?q=moon"));
    expect(box).toHaveValue("moon "); // the space before the next word
    await user.type(box, "owl");
    await waitFor(() => expect(url()).toBe("?q=moon+owl"));
  });

  it("commits at once on Enter, and does not write a text of only spaces", async () => {
    const user = userEvent.setup();
    renderWithStrata(
      <>
        <FilterBar label="Narrow" fields={fields} search={{ ...search, delay: 10_000 }} />
        <Where />
      </>,
    );
    const box = screen.getByRole("searchbox", { name: "Search" });
    await user.type(box, "  {Enter}");
    expect(url()).toBe("");
    await user.type(box, "bird{Enter}");
    expect(url()).toBe("?q=bird");
  });

  it("shows a search that the URL already holds, and follows a change made from outside", async () => {
    const user = userEvent.setup();
    function Jump() {
      const [, set] = useSearchParams();
      return <button onClick={() => set({ q: "owl" })}>jump</button>;
    }
    renderWithStrata(
      <>
        <FilterBar label="Narrow" fields={fields} search={search} />
        <Jump />
      </>,
      { route: "/?q=%20moon%20" },
    );
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("moon");
    await user.click(screen.getByRole("button", { name: "jump" }));
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("owl");
  });

  it("is one of the choices chosenFilters reports", () => {
    expect(chosenFilters(new URLSearchParams("q=%20owl%20&channel=c1"), fields, [], search)).toEqual({
      q: "owl",
      channel: "c1",
    });
    expect(chosenFilters(new URLSearchParams("q=owl"), fields)).toEqual({}); // without the search option the param is not the bar's
    expect(chosenFilters(new URLSearchParams("q=%20%20"), fields, [], search)).toEqual({});
  });
});

describe("FilterBar search timing and input methods", () => {
  it("waits 300 ms by default before the URL follows the typing", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderWithStrata(
        <>
          <FilterBar label="Narrow" fields={fields} search={{ param: "q", label: "Search" }} />
          <Where />
        </>,
      );
      await user.type(screen.getByRole("searchbox", { name: "Search" }), "owl");
      await act(async () => vi.advanceTimersByTime(250));
      expect(url()).toBe("");
      await act(async () => vi.advanceTimersByTime(100));
      expect(url()).toBe("?q=owl");
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears a search the URL holds when the box is left with only spaces, after the pause", async () => {
    const user = userEvent.setup();
    renderWithStrata(
      <>
        <FilterBar label="Narrow" fields={fields} search={{ param: "q", label: "Search", delay: 20 }} />
        <Where />
      </>,
      { route: "/?q=moon&channel=c1" },
    );
    const box = screen.getByRole("searchbox", { name: "Search" });
    await user.clear(box);
    await user.type(box, "   ");
    await waitFor(() => expect(url()).toBe("?channel=c1"));
  });

  it("leaves an Enter that picks an IME candidate alone", () => {
    renderWithStrata(
      <>
        <FilterBar label="Narrow" fields={fields} search={{ param: "q", label: "Search", delay: 10_000 }} />
        <Where />
      </>,
    );
    const box = screen.getByRole("searchbox", { name: "Search" });
    fireEvent.change(box, { target: { value: "にほん" } });
    const composing = fireEvent.keyDown(box, { key: "Enter", isComposing: true });
    expect(composing).toBe(true); // not default-prevented: the IME takes it
    expect(url()).toBe("");
    fireEvent.keyDown(box, { key: "Enter" });
    expect(url()).toBe("?q=%E3%81%AB%E3%81%BB%E3%82%93");
  });
});
