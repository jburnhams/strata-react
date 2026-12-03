import { describe, expect, it } from "vite-plus/test";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ValueView, keyLabel, mainText } from "../../src";
import { renderWithStrata } from "../../src/testing";

// ValueView (issue #442): an arbitrary JSON value in words.

describe("keyLabel and mainText", () => {
  it("writes keys in sentence case", () => {
    expect(keyLabel("max_tokens")).toBe("Max tokens");
    expect(keyLabel("maxTokens")).toBe("Max tokens");
    expect(keyLabel("a-b.c")).toBe("A b c");
  });

  it("finds main text in a string, a transcript's segments and the first main key", () => {
    expect(mainText("hi")).toEqual({ text: "hi", key: null });
    expect(mainText({ segments: [{ text: " One. " }, { text: "Two." }] })).toEqual({
      text: "One. Two.",
      key: "segments",
    });
    expect(mainText({ n: 1, reply: "R", text: "T" })).toEqual({ text: "T", key: "text" });
    expect(mainText({ n: 1 })).toBeUndefined();
  });
});

describe("ValueView", () => {
  it("shows the main text first and other fields as labelled rows", () => {
    renderWithStrata(
      <ValueView
        value={{
          text: "Line one\nLine two",
          score: 0.8213,
          count: 1234,
          ok: true,
          note: null,
          tags: [],
          seen: ["a", "b"],
        }}
      />,
    );
    expect(screen.getByText(/Line one/).textContent).toBe("Line one\nLine two");
    const term = (name: string) => screen.getByText(name, { selector: "dt" }).nextElementSibling as HTMLElement;
    expect(term("Score")).toHaveTextContent("0.821");
    expect(term("Count")).toHaveTextContent("1,234");
    expect(term("Ok")).toHaveTextContent("Yes");
    expect(term("Note")).toHaveTextContent("–");
    expect(term("Tags")).toHaveTextContent("None");
    expect(term("Seen")).toHaveTextContent("a, b");
  });

  it("opens an answer under json and keeps how it was made in a closed disclosure", async () => {
    renderWithStrata(<ValueView value={{ json: { verdict: "pass" }, model: "m-1", cost: 0.0042 }} />);
    expect(screen.getByText("Verdict", { selector: "dt" })).toBeInTheDocument();
    expect(screen.queryByText("m-1")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "How it was made" }));
    expect(screen.getByText("m-1")).toBeInTheDocument();
  });

  it("leaves how it was made out when blind", () => {
    renderWithStrata(<ValueView blind value={{ text: "Hello", model: "secret-model", tokens: 12 }} />);
    expect(screen.getByText("Hello")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "How it was made" })).not.toBeInTheDocument();
    expect(screen.queryByText(/secret-model/)).not.toBeInTheDocument();
  });

  it("leaves how it was made out at every depth when blind", () => {
    renderWithStrata(
      <ValueView
        blind
        value={[{ text: "Pass", model: "secret-model" }, { inner: { model: "secret-two", note: "ok" } }]}
      />,
    );
    expect(screen.queryByText(/secret-/)).not.toBeInTheDocument();
    expect(screen.getByText("Pass")).toBeInTheDocument();
  });

  it("keeps both values when the answer under json repeats an outer key", () => {
    renderWithStrata(<ValueView value={{ cost: 0.0042, json: { cost: 100 } }} madeKeys={[]} />);
    expect(screen.getByText("0.0042")).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument();
  });

  it("folds a short scalar list past collapseItems", () => {
    renderWithStrata(<ValueView value={{ tags: ["a", "b", "c", "d", "e"] }} collapseItems={2} />);
    expect(screen.getByRole("button", { name: /Show 3 more items/ })).toBeInTheDocument();
  });

  it("takes its own main and made keys", () => {
    renderWithStrata(
      <ValueView value={{ verdict: "ok", sku: "K-9" }} mainKeys={["verdict"]} madeKeys={["sku"]} madeLabel="Origin" />,
    );
    expect(screen.getByText("ok")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Origin" })).toBeInTheDocument();
  });

  it("numbers a list of objects, collapses a long one, and falls back to JSON past the depth", async () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ id: i + 1 }));
    renderWithStrata(
      <ValueView value={{ items, deep: { a: { b: { c: { d: 1 } } } } }} collapseItems={3} maxDepth={3} />,
    );
    const list = screen.getByRole("list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: /Show 7 more items/ }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(10);
    expect(document.querySelector("pre")).toHaveTextContent('"d": 1');
  });

  it("collapses long text by lines", async () => {
    const text = Array.from({ length: 20 }, (_, i) => `row ${i + 1}`).join("\n");
    renderWithStrata(<ValueView value={text} collapseLines={5} />);
    expect(screen.queryByText(/row 6/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Show 15 more lines/ }));
    expect(screen.getByText(/row 20/)).toBeInTheDocument();
  });
});
