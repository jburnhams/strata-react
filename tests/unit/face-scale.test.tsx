import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FaceScale, type FaceScaleProps } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Three faces to rate how something was (issue #531): a radio group that can be changed, never right or wrong.

const steps: FaceScaleProps["steps"] = [
  { value: 1, word: "Liked it" },
  { value: 0, word: "It was all right" },
  { value: -1, word: "Did not like it" },
];

function Rate(props: Partial<FaceScaleProps>) {
  const [value, setValue] = React.useState<number | null>(props.value ?? null);
  return (
    <FaceScale
      label="How was that one?"
      steps={steps}
      {...props}
      value={value}
      onChange={(v) => {
        setValue(v);
        props.onChange?.(v);
      }}
    />
  );
}

describe("FaceScale", () => {
  it("is a named group of three radio faces, none chosen at first", () => {
    renderWithStrata(<Rate />);
    expect(screen.getByRole("radiogroup", { name: "How was that one?" })).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("radio", { name: "Liked it" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "It was all right" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Did not like it" })).not.toBeChecked();
  });

  it("stores the value of the face tapped, and a different face changes it", async () => {
    const onChange = vi.fn();
    renderWithStrata(<Rate onChange={onChange} />);
    await userEvent.click(screen.getByRole("radio", { name: "It was all right" }));
    expect(onChange).toHaveBeenLastCalledWith(0);
    expect(screen.getByRole("radio", { name: "It was all right" })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Did not like it" }));
    expect(onChange).toHaveBeenLastCalledWith(-1);
    expect(screen.getByRole("radio", { name: "It was all right" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Did not like it" })).toBeChecked();
  });

  it("moves and chooses with the arrow keys, like any radio group", async () => {
    const onChange = vi.fn();
    renderWithStrata(<Rate onChange={onChange} />);
    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith(0);
    expect(screen.getByRole("radio", { name: "It was all right" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "It was all right" })).toHaveFocus();
  });

  it("draws the chosen face as picked, not as right, and the others plain", () => {
    const { container } = renderWithStrata(<Rate value={0} />);
    const tile = (v: number) => container.querySelector(`[data-step='${v}']`) as HTMLElement;
    expect(tile(0).classList.contains("border-primary")).toBe(true);
    expect(tile(1).classList.contains("border-primary")).toBe(false);
    expect(tile(0).className).not.toMatch(/success/);
    expect(tile(1).className).not.toMatch(/border-4/);
  });

  it("draws happy, neutral and sad from the first step to the last", () => {
    const { container } = renderWithStrata(<Rate />);
    expect([...container.querySelectorAll("[data-feeling]")].map((e) => e.getAttribute("data-feeling"))).toEqual([
      "happy",
      "neutral",
      "sad",
    ]);
  });

  it("keeps the chosen face and shuts the faces while it is saving, or when disabled", async () => {
    const onChange = vi.fn();
    const { rerender } = renderWithStrata(
      <FaceScale label="How?" steps={steps} value={1} onChange={onChange} saving />,
    );
    expect(screen.getByRole("radiogroup")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("radio", { name: "Liked it" })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Did not like it" }));
    expect(onChange).not.toHaveBeenCalled();
    rerender(<FaceScale label="How?" steps={steps} value={1} onChange={onChange} disabled />);
    expect(screen.getByRole("radio", { name: "Did not like it" })).toBeDisabled();
    expect(screen.getByRole("radiogroup")).not.toHaveAttribute("aria-busy");
  });

  it("lets a mouse hear a face's word before it is chosen", async () => {
    const onHover = vi.fn();
    renderWithStrata(<Rate onHover={onHover} />);
    await userEvent.hover(screen.getByRole("radio", { name: "Liked it" }));
    expect(onHover).toHaveBeenCalledWith(steps[0]);
  });

  it("never reports a touch, and still reports a mouse while saving", () => {
    const onHover = vi.fn();
    renderWithStrata(<Rate onHover={onHover} saving />);
    const tile = screen.getByRole("radio", { name: "Liked it" }).closest("[data-step]") as HTMLElement;
    fireEvent.pointerEnter(tile, { pointerType: "touch" });
    expect(onHover).not.toHaveBeenCalled();
    fireEvent.pointerEnter(tile, { pointerType: "mouse" });
    expect(onHover).toHaveBeenCalledWith(steps[0]);
  });

  it("refuses a value no step has, and steps that share a value", () => {
    expect(() => renderWithStrata(<FaceScale label="x" steps={steps} value={5} onChange={() => {}} />)).toThrow(
      RangeError,
    );
    expect(() =>
      renderWithStrata(<FaceScale label="x" steps={[steps[0], steps[0], steps[2]]} value={null} onChange={() => {}} />),
    ).toThrow(RangeError);
    expect(() =>
      renderWithStrata(<FaceScale label="x" steps={[steps[0], steps[1]] as never} value={null} onChange={() => {}} />),
    ).toThrow(RangeError);
    expect(() =>
      renderWithStrata(
        <FaceScale
          label="x"
          steps={[steps[0], steps[1], { value: NaN, word: "?" }]}
          value={null}
          onChange={() => {}}
        />,
      ),
    ).toThrow(RangeError);
  });
});
