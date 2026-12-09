import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MeasuringJug, ScaleDial, Thermometer, capacityWords, massWords, temperatureWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A thermometer, a measuring jug and a scale's dial: read between the marks, or set to a target.

describe("words", () => {
  it("say a reading with its unit, singular and plural, and switch to the bigger unit", () => {
    expect(temperatureWords(23)).toBe("23 degrees Celsius");
    expect(temperatureWords(1)).toBe("1 degree Celsius");
    expect(temperatureWords(-1)).toBe("-1 degree Celsius");
    expect(capacityWords(400)).toBe("400 millilitres");
    expect(capacityWords(1)).toBe("1 millilitre");
    expect(capacityWords(1000)).toBe("1 litre");
    expect(capacityWords(1500)).toBe("1.5 litres");
    expect(massWords(2.5)).toBe("2.5 kilograms");
    expect(massWords(1)).toBe("1 kilogram");
    expect(massWords(0.5)).toBe("500 grams");
    expect(massWords(0)).toBe("0 kilograms");
  });
});

describe("Thermometer", () => {
  it("draws marks every step with numbers on some, and names the reading", () => {
    const { container } = renderWithStrata(<Thermometer value={23} min={0} max={40} step={1} labelEvery={10} />);
    expect(screen.getByRole("img", { name: "23 degrees Celsius" })).toBeInTheDocument();
    expect(container.querySelectorAll("line")).toHaveLength(41);
    expect([...container.querySelectorAll("text")].map((t) => t.textContent)).toEqual(["0", "10", "20", "30", "40"]);
  });

  it("draws a reading between marks between marks, not rounded to one", () => {
    const at = (v: number) => {
      const { container, unmount } = renderWithStrata(<Thermometer value={v} min={0} max={40} step={10} />);
      const y = Number(container.querySelectorAll("rect")[1]!.getAttribute("y"));
      unmount();
      return y;
    };
    expect(at(25)).toBeLessThan(at(20));
    expect(at(25)).toBeGreaterThan(at(30));
  });

  it("is a slider with the reading as its name when settable, and calls onChange with a snapped value", async () => {
    const onChange = vi.fn();
    renderWithStrata(<Thermometer value={20} min={0} max={40} step={5} onChange={onChange} />);
    const slider = screen.getByRole("slider", { name: "20 degrees Celsius" });
    slider.focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(onChange).toHaveBeenCalledWith(25);
  });

  it("takes its own label and refuses a reading off the scale or a scale it cannot draw", () => {
    renderWithStrata(<Thermometer value={5} min={0} max={10} step={1} label="What is the temperature?" />);
    expect(screen.getByRole("img", { name: "What is the temperature?" })).toBeInTheDocument();
    expect(() => renderWithStrata(<Thermometer value={50} min={0} max={40} step={1} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Thermometer value={5} min={10} max={0} step={1} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Thermometer value={5} min={0} max={10} step={0} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Thermometer value={5} min={0} max={10} step={1} labelEvery={0} />)).toThrow(
      RangeError,
    );
  });
});

describe("MeasuringJug", () => {
  it("fills to the reading in millilitres and names it", () => {
    const { container } = renderWithStrata(<MeasuringJug value={400} min={0} max={1000} step={100} labelEvery={5} />);
    expect(screen.getByRole("img", { name: "400 millilitres" })).toBeInTheDocument();
    expect(container.querySelector("[data-liquid]")).not.toBeNull();
    expect([...container.querySelectorAll("text")].map((t) => t.textContent)).toEqual(["0", "500", "1000"]);
  });

  it("is settable", async () => {
    const onChange = vi.fn();
    renderWithStrata(<MeasuringJug value={200} min={0} max={1000} step={100} onChange={onChange} />);
    screen.getByRole("slider", { name: "200 millilitres" }).focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(onChange).toHaveBeenCalledWith(300);
  });
});

describe("ScaleDial", () => {
  it("points to the reading, the pointer further round for a bigger one, and names it", () => {
    const angle = (v: number) => {
      const { container, unmount } = renderWithStrata(<ScaleDial value={v} min={0} max={5} step={0.5} />);
      const p = container.querySelector("[data-pointer]")!;
      const a = Math.atan2(Number(p.getAttribute("x2")) - 100, 100 - Number(p.getAttribute("y2"))) * (180 / Math.PI);
      unmount();
      return a;
    };
    expect(angle(0)).toBeCloseTo(-135, 0);
    expect(angle(2.5)).toBeCloseTo(0, 0);
    expect(angle(5)).toBeCloseTo(135, 0);
    renderWithStrata(<ScaleDial value={2.5} min={0} max={5} step={0.5} />);
    expect(screen.getByRole("img", { name: "2.5 kilograms" })).toBeInTheDocument();
  });

  it("is turned by a slider, which is its keyboard and screen-reader path", async () => {
    function Turning() {
      const [v, setV] = React.useState(1);
      return <ScaleDial value={v} min={0} max={5} step={0.5} onChange={setV} />;
    }
    renderWithStrata(<Turning />);
    screen.getByRole("slider", { name: "1 kilogram" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("slider", { name: "1.5 kilograms" })).toBeInTheDocument();
  });
});

describe("review fixes", () => {
  it("says one gram in the singular and refuses a scale with too many marks", () => {
    expect(massWords(0.001)).toBe("1 gram");
    expect(massWords(0.5)).toBe("500 grams");
    expect(() => renderWithStrata(<Thermometer value={0} min={0} max={1000} step={0.001} />)).toThrow(RangeError);
  });
});

describe("scale margins and numbers", () => {
  it("insets the set slider by the scale's own margins so the thumb sits on its mark", () => {
    renderWithStrata(<MeasuringJug value={200} min={0} max={1000} step={50} onChange={() => {}} />);
    const track = screen.getByRole("group");
    expect(track.style.top).toBe("7.27273%");
    expect(track.style.bottom).toBe("7.27273%");
  });

  it("writes a long reading in the locale's way, up to three places", () => {
    expect(massWords(0.25)).toBe("250 grams");
    expect(massWords(1.125)).toBe("1.125 kilograms");
    expect(capacityWords(2500)).toBe("2.5 litres");
  });
});

describe("fine marks", () => {
  it("keeps 0.0005 and 0.001 as different labels", () => {
    const { container } = renderWithStrata(<ScaleDial value={0} min={0} max={0.002} step={0.0005} labelEvery={1} />);
    expect([...container.querySelectorAll("text")].map((t) => t.textContent)).toEqual([
      "0",
      "0.0005",
      "0.001",
      "0.0015",
      "0.002",
    ]);
  });
});
