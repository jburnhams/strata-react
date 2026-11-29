import { describe, expect, it, vi } from "vite-plus/test";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { Concealed, useRevealed } from "../../src";

describe("Concealed", () => {
  const draw = (props: Partial<React.ComponentProps<typeof Concealed>> = {}) =>
    render(
      <Concealed
        concealed
        reason="Sensitive: 0.93"
        label="IMG_0412.jpg"
        revealed={false}
        onRevealedChange={() => {}}
        {...props}
      >
        <img alt="IMG_0412.jpg" src="/blurred.jpg" />
      </Concealed>,
    );

  it("says why it is covered and offers a Show button named for the item", () => {
    const { container } = draw();
    expect(screen.getByText("Sensitive: 0.93")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show IMG_0412.jpg" })).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute("data-concealed", "covered");
  });

  it("asks to reveal, and once revealed offers Hide", () => {
    const spy = vi.fn();
    const { rerender, container } = draw({ onRevealedChange: spy });
    fireEvent.click(screen.getByRole("button", { name: "Show IMG_0412.jpg" }));
    expect(spy).toHaveBeenCalledWith(true);
    rerender(
      <Concealed concealed reason="Sensitive: 0.93" label="IMG_0412.jpg" revealed onRevealedChange={spy}>
        <img alt="IMG_0412.jpg" src="/real.jpg" />
      </Concealed>,
    );
    expect(screen.getByText("Sensitive: 0.93")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute("data-concealed", "revealed");
    fireEvent.click(screen.getByRole("button", { name: "Hide IMG_0412.jpg" }));
    expect(spy).toHaveBeenLastCalledWith(false);
  });

  it("draws an item that is not concealed as its children alone", () => {
    const { container } = draw({ concealed: false });
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.querySelector("[data-concealed]")).toBeNull();
    expect(screen.getByRole("img", { name: "IMG_0412.jpg" })).toBeInTheDocument();
  });
});

describe("useRevealed", () => {
  it("keeps single choices and a show-all switch, for this visit only", () => {
    const { result } = renderHook(() => useRevealed());
    expect(result.current.isRevealed("a")).toBe(false);
    act(() => result.current.set("a", true));
    expect(result.current.isRevealed("a")).toBe(true);
    expect(result.current.isRevealed("b")).toBe(false);
    act(() => result.current.setAll(true));
    expect(result.current.isRevealed("b")).toBe(true);
    act(() => result.current.set("a", false)); // hiding one turns show-all off
    expect(result.current.all).toBe(false);
    expect(result.current.isRevealed("b")).toBe(false);
    act(() => result.current.setAll(true));
    act(() => result.current.setAll(false)); // hiding all forgets the single choices too
    expect(result.current.isRevealed("a")).toBe(false);
  });
});
