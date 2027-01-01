import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DaylightModel,
  Globe,
  nightPath,
  orbitPoint,
  placeAt,
  projectPlace,
  SoundMix,
  type GlobePlace,
  type LongerDay,
  type MixSetting,
} from "../../src";
import { WORLD_LAND } from "../../src/components/world-land";
import { renderWithStrata } from "../../src/testing";

const out = () => JSON.parse(screen.getByTestId("value").textContent!);
const Out = ({ v }: { v: unknown }) => <pre data-testid="value">{JSON.stringify(v)}</pre>;

function World({ locked }: { locked?: boolean }) {
  const [at, setAt] = React.useState<GlobePlace | null>(null);
  const [route, setRoute] = React.useState<GlobePlace[]>([]);
  return (
    <>
      <Globe
        label="Sail"
        start={{ lat: 0, lon: 0 }}
        markers={at ? [{ id: "s", label: "Ship", at }] : []}
        onPlace={setAt}
        route={route}
        onRouteChange={setRoute}
        waypoints={[
          [0, 0],
          [0, 180],
        ]}
        locked={locked}
      />
      <Out v={{ at, route }} />
    </>
  );
}
// A 220 by 220 face: a radius is 100 px and the middle is at 110.
const face = () => {
  const svg = screen.getByRole("application");
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 220, height: 220 }) as DOMRect;
  return svg;
};
const press = (el: Element, type: "pointerDown" | "pointerMove" | "pointerUp", x: number, y: number) =>
  fireEvent[type](el, { button: 0, pointerId: 1, clientX: x, clientY: y });

describe("Globe", () => {
  it("projects there and back", () => {
    const view = { lat: 30, lon: 170 };
    const p = projectPlace([10, -170], view);
    expect(p.z).toBeGreaterThan(0);
    const back = placeAt(p.x, p.y, view)!;
    expect(back[0]).toBeCloseTo(10);
    expect(back[1]).toBeCloseTo(-170);
    expect(projectPlace([0, 180], { lat: 0, lon: 0 }).z).toBeLessThan(0);
    expect(placeAt(1, 1, view)).toBeNull();
  });

  it("places by a tap and by the keys, and turns", async () => {
    const user = userEvent.setup();
    renderWithStrata(<World />);
    const svg = face();
    press(svg, "pointerDown", 110, 110);
    press(svg, "pointerUp", 110, 110);
    expect(out().at).toEqual([0, 0]);
    expect(screen.getByRole("list", { name: "On the globe" })).toHaveTextContent("Ship at 0° north, 0° east");
    expect(document.querySelectorAll("[data-waypoint]")).toHaveLength(1);
    act(() => svg.focus());
    await user.keyboard("{ArrowRight}{ArrowUp}{Enter}");
    expect(out().at[0]).toBeCloseTo(15);
    expect(out().at[1]).toBeCloseTo(15);
    await user.click(screen.getByRole("button", { name: "Turn left" }));
    await user.click(screen.getByRole("button", { name: "Tip down" }));
    expect(svg).toHaveAccessibleName(/facing 15° south, 15° west/);
  });

  it("turns by dragging, or draws the route when asked, and clears it", async () => {
    const user = userEvent.setup();
    renderWithStrata(<World />);
    const svg = face();
    press(svg, "pointerDown", 110, 110);
    press(svg, "pointerMove", 110 - 55, 110);
    press(svg, "pointerUp", 110 - 55, 110);
    expect(out()).toEqual({ at: null, route: [] });
    expect(svg).toHaveAccessibleName(/45° east/);
    await user.click(screen.getByRole("button", { name: "Draw" }));
    press(svg, "pointerDown", 110, 110);
    press(svg, "pointerMove", 140, 110);
    press(svg, "pointerMove", 170, 110);
    press(svg, "pointerUp", 170, 110);
    expect(out().route).toHaveLength(3);
    expect(document.querySelector("[data-route]")!.getAttribute("d")).toMatch(/^M.*L/);
    await user.click(screen.getByRole("button", { name: "Clear route" }));
    expect(out().route).toEqual([]);
  });

  it("does nothing when locked", () => {
    renderWithStrata(<World locked />);
    const svg = face();
    press(svg, "pointerDown", 110, 110);
    press(svg, "pointerUp", 110, 110);
    expect(out().at).toBeNull();
    // Neither a drag, the keys nor the buttons turn a finished answer.
    press(svg, "pointerDown", 110, 110);
    press(svg, "pointerMove", 55, 110);
    press(svg, "pointerUp", 55, 110);
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    for (const name of ["Turn left", "Turn right", "Tip up", "Tip down"])
      expect(screen.getByRole("button", { name })).toBeDisabled();
    expect(svg).toHaveAccessibleName("Globe, facing 0° north, 0° east.");
  });
});

function Days({ locked }: { locked?: boolean }) {
  const [position, setPosition] = React.useState(90);
  const [said, setSaid] = React.useState<Record<number, LongerDay>>({});
  return (
    <>
      <DaylightModel
        label="Days"
        position={position}
        onPositionChange={setPosition}
        predictions={said}
        onPredict={(p, v) => setSaid((s) => ({ ...s, [p]: v }))}
        hours={{ north: 15.6, south: 8.4 }}
        locked={locked}
      />
      <Out v={{ position, said }} />
    </>
  );
}

describe("DaylightModel", () => {
  it("shades the half away from the lamp", () => {
    expect(orbitPoint(90).x).toBeLessThan(160);
    // Lamp to the right: the night is the left half. Lamp behind the Earth: all of the face.
    expect(nightPath(10, 90)).toContain("L-10.0 0.0");
    expect(nightPath(10, 0)).toContain("10.0 0.0L");
    expect(nightPath(10, 270)).toContain("L10.0 0.0");
  });

  it("moves by drag and records a prediction at each place", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Days />);
    expect(screen.getByRole("status")).toHaveTextContent("north 15.6 hours");
    const svg = screen.getByRole("img", { name: /The Earth at A/ });
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 320, height: 210 }) as DOMRect;
    fireEvent.pointerDown(document.querySelector("[data-earth] circle")!, { pointerId: 1 });
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 275, clientY: 114 });
    fireEvent.pointerUp(svg, { pointerId: 1 });
    expect(out().position).toBe(270);
    await user.click(screen.getAllByRole("radio", { name: "The north half" })[0]!);
    await user.click(screen.getAllByRole("radio", { name: "The south half" })[1]!);
    expect(out().said).toEqual({ 90: "north", 270: "south" });
  });
});

function Mix({ muted }: { muted?: boolean }) {
  const [value, setValue] = React.useState<MixSetting>({ tempo: 100, volume: 0.5 });
  return (
    <>
      <SoundMix label="Match it" clip={{ tempo: 120, volume: 0.2 }} value={value} onChange={setValue} muted={muted} />
      <Out v={value} />
    </>
  );
}

describe("SoundMix", () => {
  afterEach(() => vi.useRealTimers());

  it("sets speed and loudness apart, by keys", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Mix />);
    const [speed, loud] = screen.getAllByRole("slider");
    act(() => speed!.focus());
    await user.keyboard("{ArrowRight}");
    act(() => loud!.focus());
    await user.keyboard("{ArrowLeft}");
    expect(out()).toEqual({ tempo: 105, volume: 0.45 });
    expect(speed).toHaveAccessibleName("Speed (beats a minute)");
    expect(screen.queryByText(/120/)).not.toBeInTheDocument();
  });

  it("draws the beat when muted", () => {
    vi.useFakeTimers();
    renderWithStrata(<Mix muted />);
    fireEvent.click(screen.getByRole("button", { name: "Hear the clip" }));
    act(() => void vi.advanceTimersByTime(600));
    expect(document.querySelector("[data-pulse]")).toHaveAttribute("data-pulse", "1");
    act(() => void vi.advanceTimersByTime(4000));
    expect(document.querySelector("[data-pulse]")).not.toBeInTheDocument();
  });
});

describe("Globe land", () => {
  // How many times the drawn outlines wind round a point of the face; nonzero is painted as land.
  const winding = (d: string, px: number, py: number) => {
    let w = 0;
    for (const part of d.split("M").filter(Boolean)) {
      const pts = part
        .replace("Z", "")
        .split("L")
        .map((p) => p.split(" ").map(Number) as [number, number]);
      pts.forEach(([x1, y1], i) => {
        const [x2, y2] = pts[(i + 1) % pts.length]!;
        const side = (x2 - x1) * (py - y1) - (px - x1) * (y2 - y1);
        if (y1 <= py && y2 > py && side > 0) w++;
        else if (y1 > py && y2 <= py && side < 0) w--;
      });
    }
    return w !== 0;
  };
  const onMap = (lat: number, lon: number) => {
    let inside = false;
    for (const ring of WORLD_LAND)
      ring.forEach(([x1, y1], i) => {
        const [x2, y2] = ring[(i + ring.length - 1) % ring.length]!;
        if (y1! > lat !== y2! > lat && lon < ((x2! - x1!) * (lat - y1!)) / (y2! - y1!) + x1!) inside = !inside;
      });
    return inside;
  };
  // Clear of a coast: the same all round, two degrees out.
  const clear = (lat: number, lon: number) =>
    [-2, 0, 2].every((a) => [-3, 0, 3].every((b) => onMap(lat + a, lon + b) === onMap(lat, lon)));

  it("keeps a lake the horizon cuts as water, with land round it", () => {
    // Facing 48 south, the horizon runs along 42 north, across the Caspian Sea.
    const view = { lat: -48, lon: 51 };
    const { container } = renderWithStrata(<Globe label="g" start={view} />);
    const d = container.querySelector("[data-land]")!.getAttribute("d")!;
    const painted = (lat: number, lon: number) => {
      const p = projectPlace([lat, lon], view);
      return winding(d, p.x * 100, p.y * 100);
    };
    expect([painted(39, 51.5), painted(39, 46), painted(39, 57)]).toEqual([false, true, true]);
  });

  it.each([
    [0, -140],
    [25, -160],
    [-25, -62],
    [-60, 20],
    [-62, -130],
    [48, 2],
    [87, 0],
    [-82, -20],
    [10, 20],
  ])("paints land where the map has it, facing %i, %i", (lat, lon) => {
    const { container, unmount } = renderWithStrata(<Globe label="g" start={{ lat, lon }} />);
    const d = container.querySelector("[data-land]")!.getAttribute("d")!;
    const wrong: number[][] = [];
    for (let x = -0.9; x <= 0.9; x += 0.15)
      for (let y = -0.9; y <= 0.9; y += 0.15) {
        const at = x * x + y * y < 0.85 ? placeAt(x, y, { lat, lon }) : null;
        if (at && Math.abs(at[0]) < 80 && clear(at[0], at[1]) && winding(d, x * 100, y * 100) !== onMap(at[0], at[1]))
          wrong.push([Math.round(at[0]), Math.round(at[1])]);
      }
    expect(wrong).toEqual([]);
    unmount();
  });
});
