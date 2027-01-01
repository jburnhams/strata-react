import { describe, expect, it, vi } from "vite-plus/test";
import { fireEvent, render, screen } from "@testing-library/react";
import { usePickPlace } from "../../src";

// The options the boards need on top of the gesture (PlaceBoard and SceneBoard run on it): `onHold`, the pointer and the
// piece's size on `drag`, and `dragged()` for a control that acts on its own click.

const rect = (left: number, top: number, side: number) =>
  ({ left, top, right: left + side, bottom: top + side, width: side, height: side, x: left, y: top }) as DOMRect;

function Probe({ onHold, onDrop }: { onHold: (id: string) => void; onDrop: (s: string, t: string) => void }) {
  const pp = usePickPlace({ onHold, onDrop });
  const s = pp.source("a");
  const t = pp.target("spot");
  return (
    <div>
      <button type="button" {...s}>
        source
      </button>
      <div
        data-testid="spot"
        ref={(el) => {
          if (el) el.getBoundingClientRect = () => rect(100, 100, 50);
          t.ref(el);
        }}
      />
      <output data-testid="drag">{pp.drag ? JSON.stringify(pp.drag) : "none"}</output>
      <output data-testid="after">{String(pp.dragged())}</output>
    </div>
  );
}

describe("usePickPlace", () => {
  it("reports a pick-up once by tap, and not the put-down", () => {
    const onHold = vi.fn();
    render(<Probe onHold={onHold} onDrop={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "source" }));
    expect(onHold).toHaveBeenCalledExactlyOnceWith("a");
    fireEvent.click(screen.getByRole("button", { name: "source" }));
    expect(onHold).toHaveBeenCalledTimes(1);
  });

  it("gives the pointer and the source's size while dragging, reports the pick-up, and drops on the target", () => {
    const onHold = vi.fn();
    const onDrop = vi.fn();
    render(<Probe onHold={onHold} onDrop={onDrop} />);
    const button = screen.getByRole("button", { name: "source" });
    button.getBoundingClientRect = () => rect(0, 0, 40);
    fireEvent.pointerDown(button, { pointerId: 1, isPrimary: true, button: 0, clientX: 5, clientY: 5 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 120, clientY: 120 });
    expect(onHold).toHaveBeenCalledExactlyOnceWith("a");
    expect(JSON.parse(screen.getByTestId("drag").textContent ?? "")).toEqual({
      id: "a",
      over: "spot",
      x: 120,
      y: 120,
      w: 40,
      h: 40,
      scale: expect.any(Number),
    });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 120, clientY: 120 });
    expect(onDrop).toHaveBeenCalledExactlyOnceWith("a", "spot");
    expect(screen.getByTestId("after")).toHaveTextContent("true"); // the click after the drag is not a tap
    expect(screen.getByTestId("drag")).toHaveTextContent("none");
  });
});
