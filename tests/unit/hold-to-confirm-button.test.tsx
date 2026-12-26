import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { HoldToConfirmButton } from "../../src/game";
import { renderWithStrata } from "../../src/testing";

afterEach(() => {
  vi.useRealTimers();
});

describe("HoldToConfirmButton", () => {
  it("ignores quick taps and fires only after holding for holdMs", () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    renderWithStrata(
      <HoldToConfirmButton label="Exit" holdingLabel="Keep holding…" holdMs={1000} onConfirm={onConfirm} />,
    );
    const button = screen.getByRole("button", { name: "Exit" });

    fireEvent.pointerDown(button, { button: 0, isPrimary: true, pointerId: 1 });
    vi.advanceTimersByTime(400);
    expect(screen.getByRole("button", { name: "Keep holding…" })).toHaveAttribute("data-holding", "true");
    fireEvent.pointerUp(button, { button: 0, isPrimary: true, pointerId: 1 });
    vi.advanceTimersByTime(1000);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.pointerDown(button, { button: 0, isPrimary: true, pointerId: 2 });
    vi.advanceTimersByTime(1000);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("cancels an active hold when holdMs or actionKey changes", () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    const { rerender } = renderWithStrata(
      <HoldToConfirmButton label="Reset" actionKey="a" holdMs={1000} onConfirm={onConfirm} />,
    );
    const button = screen.getByRole("button", { name: "Reset" });
    fireEvent.pointerDown(button, { button: 0, isPrimary: true, pointerId: 1 });
    vi.advanceTimersByTime(500);
    rerender(<HoldToConfirmButton label="Reset" actionKey="b" holdMs={1000} onConfirm={onConfirm} />);
    vi.advanceTimersByTime(1000);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.pointerDown(button, { button: 0, isPrimary: true, pointerId: 2 });
    vi.advanceTimersByTime(500);
    rerender(<HoldToConfirmButton label="Reset" actionKey="b" holdMs={2000} onConfirm={onConfirm} />);
    vi.advanceTimersByTime(2000);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("confirms virtual click activations for screen-reader users", () => {
    const onConfirm = vi.fn();
    renderWithStrata(<HoldToConfirmButton label="Exit" holdMs={1000} onConfirm={onConfirm} />);
    const button = screen.getByRole("button", { name: "Exit" });
    fireEvent.click(button, { detail: 0 });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("does not start when disabled", () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    renderWithStrata(<HoldToConfirmButton label="Exit" disabled holdMs={300} onConfirm={onConfirm} />);
    const button = screen.getByRole("button", { name: "Exit" });
    fireEvent.pointerDown(button, { button: 0, isPrimary: true, pointerId: 1 });
    vi.advanceTimersByTime(500);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
