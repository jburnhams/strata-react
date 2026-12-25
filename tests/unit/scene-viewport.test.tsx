import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  SceneViewport,
  useOrbitCamera,
  type OrbitCamera,
  type SceneFrame,
  type SceneMode,
  type SceneViewportHandle,
  type SceneViewportProps,
} from "../../src/scene";
import { renderWithStrata } from "../../src/testing";
import { installFakeGl, type FakeGl } from "../utils/gl";

// Issue #370: the frame and its input, with the GPU stood in for (tests/utils/gl.ts). The maths has its own tests.

let gl: FakeGl;
beforeEach(() => {
  gl = installFakeGl();
  vi.stubGlobal(
    "requestAnimationFrame",
    (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0) as unknown as number,
  );
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
});
afterEach(() => {
  gl.uninstall();
  vi.unstubAllGlobals();
});
const frames = async () => {
  for (let i = 0; i < 3; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 12))));
};

type Seen = { frames: SceneFrame[]; camera: OrbitCamera };
function Host({
  mode,
  seen,
  onHandle,
  initial,
  ...props
}: Pick<SceneViewportProps, "up" | "describe"> & {
  mode?: SceneMode;
  seen: Seen;
  onHandle?: (h: SceneViewportHandle | null) => void;
  initial?: Partial<OrbitCamera>;
}) {
  const { camera, setCamera, home } = useOrbitCamera(initial ?? { distance: 10, yaw: 0, pitch: 0 });
  seen.camera = camera;
  return (
    <SceneViewport
      label="Map e1m1"
      camera={camera}
      onCameraChange={setCamera}
      home={home}
      mode={mode}
      handle={onHandle}
      render={(_gl, frame) => void seen.frames.push(frame)}
      {...props}
    />
  );
}
const view = () => screen.getByRole("group", { name: "Map e1m1" });
const fresh = (): Seen => ({ frames: [], camera: undefined as never });

describe("drawing", () => {
  it("calls render with the matrices once the box is sized, and not on a timer", async () => {
    const seen = fresh();
    renderWithStrata(<Host seen={seen} />);
    await frames();
    const count = seen.frames.length;
    expect(count).toBeGreaterThan(0);
    expect(seen.frames.at(-1)!.eye[2]).toBeCloseTo(-10);
    expect(seen.frames.at(-1)!.viewProjection).toHaveLength(16);
    await frames();
    expect(seen.frames.length).toBe(count);
  });

  it("draws again when the camera changes, and when asked", async () => {
    const seen = fresh();
    let handle: SceneViewportHandle | null = null;
    renderWithStrata(<Host seen={seen} onHandle={(h) => void (handle = h)} />);
    await frames();
    const before = seen.frames.length;
    await userEvent.click(view());
    await userEvent.keyboard("{ArrowRight}");
    await frames();
    expect(seen.frames.length).toBeGreaterThan(before);
    const again = seen.frames.length;
    act(() => handle!.invalidate());
    await frames();
    expect(seen.frames.length).toBe(again + 1);
  });

  it("counts a new context so the app recreates what lived on the lost one", async () => {
    const seen = fresh();
    renderWithStrata(<Host seen={seen} />);
    await frames();
    const first = seen.frames.at(-1)!.context;
    const canvas = gl.canvas()!;
    act(() => void canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true })));
    act(() => void canvas.dispatchEvent(new Event("webglcontextrestored")));
    await frames();
    expect(seen.frames.at(-1)!.context).toBe(first + 1);
  });

  it("says so, and draws no controls, where there is no WebGL", () => {
    gl.uninstall();
    const none = installFakeGl({ webgl2: false });
    renderWithStrata(<Host seen={fresh()} />);
    expect(screen.getByText("This browser cannot draw the 3D view.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reset view/ })).toBeNull();
    none.uninstall();
    gl = installFakeGl();
  });
});

describe("words", () => {
  it("names the canvas by the label and the camera, always current", async () => {
    const seen = fresh();
    renderWithStrata(<Host seen={seen} initial={{ distance: 10, yaw: 0, pitch: 0 }} />);
    expect(screen.getByRole("img", { name: "Map e1m1. Looking at 0, 0, 0 from 10 away" })).toBeInTheDocument();
    await userEvent.click(view());
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("img", { name: /turned 3\.5° right|turned 4° right/ })).toBeInTheDocument();
  });
});

describe("input", () => {
  it("orbits by drag, pans by Shift-drag, and does nothing for a drag that never started", () => {
    const seen = fresh();
    renderWithStrata(<Host seen={seen} />);
    fireEvent.pointerMove(view(), { pointerId: 1, clientX: 50, clientY: 50 });
    expect(seen.camera.yaw).toBe(0);
    fireEvent.pointerDown(view(), { pointerId: 1, clientX: 0, clientY: 0, button: 0 });
    fireEvent.pointerMove(view(), { pointerId: 1, clientX: 100, clientY: 0, buttons: 1 });
    expect(seen.camera.yaw).toBeGreaterThan(30);
    fireEvent.pointerUp(view(), { pointerId: 1 });
    fireEvent.pointerDown(view(), { pointerId: 2, clientX: 0, clientY: 0, button: 0 });
    fireEvent.pointerMove(view(), {
      pointerId: 2,
      clientX: 40,
      clientY: 0,
      buttons: 1,
      shiftKey: true,
    });
    expect(seen.camera.target[0]).not.toBe(0);
  });

  it("pans by right drag", () => {
    const seen = fresh();
    renderWithStrata(<Host seen={seen} />);
    fireEvent.pointerDown(view(), { pointerId: 1, clientX: 0, clientY: 0, button: 2 });
    fireEvent.pointerMove(view(), { pointerId: 1, clientX: 30, clientY: 0, buttons: 2 });
    expect(seen.camera.yaw).toBe(0);
    expect(seen.camera.target[0]).not.toBe(0);
  });

  it("zooms with Ctrl or Cmd and the wheel, and lets a plain wheel scroll the page", () => {
    const seen = fresh();
    renderWithStrata(<Host seen={seen} />);
    expect(fireEvent.wheel(view(), { deltaY: 100 })).toBe(true);
    expect(seen.camera.distance).toBe(10);
    expect(fireEvent.wheel(view(), { deltaY: 100, ctrlKey: true })).toBe(false);
    expect(seen.camera.distance).toBeGreaterThan(10);
    const after = seen.camera.distance;
    fireEvent.wheel(view(), { deltaY: -100, metaKey: true });
    expect(seen.camera.distance).toBeLessThan(after);
  });

  it("zooms by a two-finger pinch", () => {
    const seen = fresh();
    renderWithStrata(<Host seen={seen} />);
    fireEvent.pointerDown(view(), { pointerId: 1, clientX: 0, clientY: 0, button: 0 });
    fireEvent.pointerDown(view(), { pointerId: 2, clientX: 100, clientY: 0, button: 0 });
    fireEvent.pointerMove(view(), { pointerId: 2, clientX: 200, clientY: 0, buttons: 1 }); // fingers apart: closer
    expect(seen.camera.distance).toBeLessThan(10);
  });

  it("works from the keyboard: arrows orbit, Shift pans, + and - zoom, 0 resets", async () => {
    const seen = fresh();
    renderWithStrata(<Host seen={seen} />);
    await userEvent.click(view());
    await userEvent.keyboard("{ArrowRight}{ArrowDown}");
    expect(seen.camera.yaw).toBeGreaterThan(0);
    expect(seen.camera.pitch).toBeLessThan(0);
    await userEvent.keyboard("{Shift>}{ArrowLeft}{/Shift}");
    expect(seen.camera.target[0]).not.toBe(0);
    await userEvent.keyboard("+");
    expect(seen.camera.distance).toBe(8);
    await userEvent.keyboard("-");
    expect(seen.camera.distance).toBeCloseTo(10);
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("reduce"),
      addEventListener() {},
      removeEventListener() {},
    }));
    await userEvent.keyboard("0");
    expect(seen.camera).toMatchObject({ yaw: 0, pitch: 0, distance: 10, target: [0, 0, 0] });
  });

  it("Reset view goes home, animated unless motion is reduced", async () => {
    const seen = fresh();
    renderWithStrata(<Host seen={seen} />);
    await userEvent.click(view());
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(seen.camera.yaw).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: "Reset view" }));
    await act(async () => void (await new Promise((r) => setTimeout(r, 400))));
    expect(seen.camera.yaw).toBeCloseTo(0);
  });
});

describe("fly mode", () => {
  it("walks along the look direction and strafes, one step a press under reduced motion", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("reduce"),
      addEventListener() {},
      removeEventListener() {},
    }));
    const seen = fresh();
    renderWithStrata(<Host seen={seen} mode="fly" initial={{ distance: 0, yaw: 0, pitch: 0 }} />);
    await userEvent.click(view());
    await userEvent.keyboard("w");
    expect(seen.camera.target[2]).toBeGreaterThan(0);
    await userEvent.keyboard("d");
    expect(seen.camera.target[0]).toBeLessThan(0); // right of a camera looking along +z is -x
    await userEvent.keyboard("e");
    expect(seen.camera.target[1]).toBeGreaterThan(0);
    expect(seen.camera.distance).toBe(0);
  });

  it("keeps walking while a key is held and stops on release", async () => {
    const user = userEvent.setup(); // one instance, so the release finds the key it pressed
    const seen = fresh();
    renderWithStrata(<Host seen={seen} mode="fly" initial={{ distance: 0, yaw: 0, pitch: 0 }} />);
    await user.click(view());
    await user.keyboard("{w>}");
    await act(async () => void (await new Promise((r) => setTimeout(r, 60))));
    expect(seen.camera.target[2]).toBeGreaterThan(0);
    await user.keyboard("{/w}");
    await act(async () => void (await new Promise((r) => setTimeout(r, 40))));
    const stopped = seen.camera.target[2];
    await act(async () => void (await new Promise((r) => setTimeout(r, 60))));
    expect(seen.camera.target[2]).toBe(stopped);
  });

  it("walks for a tap that is over before the next frame", () => {
    vi.stubGlobal("requestAnimationFrame", () => 1); // a frame that never comes: the slowest machine there is
    const seen = fresh();
    renderWithStrata(<Host seen={seen} mode="fly" initial={{ distance: 0, yaw: 0, pitch: 0 }} />);
    fireEvent.keyDown(view(), { key: "w" });
    fireEvent.keyUp(view(), { key: "w" });
    const once = seen.camera.target[2];
    expect(once).toBeGreaterThan(0);
    fireEvent.keyDown(view(), { key: "w" });
    fireEvent.keyDown(view(), { key: "w", repeat: true }); // a held key's repeats are not more presses
    fireEvent.keyUp(view(), { key: "w" });
    expect(seen.camera.target[2]).toBeCloseTo(once * 2);
  });

  it("looks by dragging, the picture following the pointer", () => {
    const seen = fresh();
    renderWithStrata(<Host seen={seen} mode="fly" initial={{ distance: 0, yaw: 0, pitch: 0 }} />);
    fireEvent.pointerDown(view(), { pointerId: 1, clientX: 0, clientY: 0, button: 0 });
    fireEvent.pointerMove(view(), { pointerId: 1, clientX: 100, clientY: 0, buttons: 1 });
    expect(seen.camera.yaw).toBeLessThan(0);
  });
});

describe("turning the head", () => {
  const still = { distance: 0, yaw: 0, pitch: 0 };
  it("looks the way the arrow points, in fly and in look mode, without moving the eye", async () => {
    for (const mode of ["fly", "look"] as const) {
      const seen = fresh();
      const { unmount } = renderWithStrata(<Host seen={seen} mode={mode} initial={still} />);
      await userEvent.click(view());
      await userEvent.keyboard("{ArrowRight}{ArrowUp}");
      expect(seen.camera.yaw).toBeGreaterThan(0);
      expect(seen.camera.pitch).toBeGreaterThan(0);
      expect(seen.camera.target).toEqual([0, 0, 0]);
      unmount();
    }
  });
  it("leaves the eye where the app stood it in look mode, whatever is pressed, scrolled or dragged", async () => {
    const seen = fresh();
    renderWithStrata(<Host seen={seen} mode="look" initial={still} />);
    await userEvent.click(view());
    await userEvent.keyboard("wasdqe+-");
    fireEvent.wheel(view(), { deltaY: -100, ctrlKey: true });
    fireEvent.pointerDown(view(), { pointerId: 1, clientX: 0, clientY: 0, button: 2 });
    fireEvent.pointerMove(view(), { pointerId: 1, clientX: 50, clientY: 50, buttons: 2 });
    expect(seen.camera.target).toEqual([0, 0, 0]);
    expect(seen.camera.distance).toBe(0);
    expect(seen.camera.yaw).toBeLessThan(0); // the drag still looked
  });
});

describe("the app's world and words", () => {
  it('draws a world with z up, and flies up it, with up="z"', async () => {
    const seen = fresh();
    renderWithStrata(<Host seen={seen} up="z" mode="fly" initial={{ distance: 0, yaw: 0, pitch: 0 }} />);
    await frames();
    expect(seen.frames.at(-1)!.up[2]).toBeCloseTo(1);
    expect(seen.frames.at(-1)!.forward[0]).toBeCloseTo(1);
    await userEvent.click(view());
    await userEvent.keyboard("+");
    expect(seen.camera.target[0]).toBeGreaterThan(0);
  });
  it("names the view with the app's own description", () => {
    renderWithStrata(<Host seen={fresh()} describe={(c) => `Facing north, ${c.distance} units from the run`} />);
    expect(screen.getByRole("img", { name: /Facing north, 10 units from the run/ })).toBeInTheDocument();
  });
});

describe("time (#386)", () => {
  it("draws again when the clock's time changes, with frame.time set", async () => {
    const seen = fresh();
    function Timed({ time }: { time: number }) {
      const { camera, setCamera, home } = useOrbitCamera({ distance: 10, yaw: 0, pitch: 0 });
      return (
        <SceneViewport
          label="Map e1m1"
          camera={camera}
          onCameraChange={setCamera}
          home={home}
          time={time}
          render={(_gl, frame) => void seen.frames.push(frame)}
        />
      );
    }
    const { rerender } = renderWithStrata(<Timed time={0} />);
    await frames();
    const count = seen.frames.length;
    expect(seen.frames.at(-1)!.time).toBe(0);
    rerender(<Timed time={1.5} />);
    await frames();
    expect(seen.frames.length).toBeGreaterThan(count);
    expect(seen.frames.at(-1)!.time).toBe(1.5);
  });

  it("hands the canvas to an app that takes its own context, and leaves its size alone", async () => {
    const drawn: { canvas: HTMLCanvasElement; frame: SceneFrame }[] = [];
    function Own() {
      const { camera, setCamera } = useOrbitCamera();
      return (
        <SceneViewport
          label="Own"
          camera={camera}
          onCameraChange={setCamera}
          render={() => expect.fail("no context is made")}
          surface={(canvas, frame) => void drawn.push({ canvas, frame })}
        />
      );
    }
    renderWithStrata(<Own />);
    await frames();
    expect(gl.contexts).toBe(0);
    expect(drawn.at(-1)!.canvas).toBe(screen.getByRole("img"));
    expect(drawn.at(-1)!.canvas.width).toBe(300); // a new canvas's own size
  });
});
