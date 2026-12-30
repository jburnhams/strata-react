import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { IgnifxStage } from "../../src/game";
import { renderWithStrata } from "../../src/testing";

describe("IgnifxStage", () => {
  it("renders the default notice when WebGPU is unavailable", () => {
    renderWithStrata(<IgnifxStage label="BoingBox" webgpuAvailable={false} setup={() => undefined} />);
    expect(screen.getByRole("region", { name: "BoingBox" })).toBeInTheDocument();
    expect(screen.getByText("This browser cannot run WebGPU games")).toBeInTheDocument();
  });

  it("renders a custom fallback when supplied", () => {
    renderWithStrata(
      <IgnifxStage
        label="BoingBox"
        webgpuAvailable={false}
        fallback={<p>Custom WebGPU notice</p>}
        setup={() => undefined}
      />,
    );
    expect(screen.getByText("Custom WebGPU notice")).toBeInTheDocument();
  });

  it("shows a retryable error alert when ignifx fails to initialize", async () => {
    const onError = vi.fn();
    const { container } = renderWithStrata(
      <IgnifxStage
        label="BoingBox"
        webgpuAvailable
        overlay={<span>Score 10</span>}
        onError={onError}
        setup={() => undefined}
      />,
    );
    const canvas = container.querySelector("canvas");
    expect(canvas).toHaveClass("absolute", "inset-0");
    expect(screen.getByText("Score 10")).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not start game");
    expect(onError).toHaveBeenCalled();
  });

  it("leaves the canvas's size to the engine after opening it", () => {
    const observe = vi.spyOn(ResizeObserver.prototype, "observe");
    const { container } = renderWithStrata(<IgnifxStage label="BoingBox" webgpuAvailable setup={() => undefined} />);
    const stage = container.querySelector("[aria-label=BoingBox]");
    expect(observe.mock.calls.map(([seen]) => seen)).not.toContain(stage);
    observe.mockRestore();
  });
});
