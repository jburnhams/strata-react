import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vite-plus/test";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { ScenePlayer } from "../../src/interactive";
import { loadScene } from "../../src/interactive/player-stage";
import { renderWithStrata } from "../../src/testing";
import { server } from "../utils/server";

// Babylon reads the real file and runs its behaviour graph on its own engine that draws nothing; the picture is the
// visual suite's, in Chromium.

const file = (name: string) => new Uint8Array(readFileSync(join(process.cwd(), "stories/fixtures/models", name)));
const settle = () => new Promise((done) => setTimeout(done, 50));

describe("loadScene", () => {
  it("opens still, starts on a tap and stops on the next, as the file's graph says", async () => {
    const engine = new NullEngine();
    const stage = await loadScene(engine, file("tap-box.glb"));
    expect(stage.facts.tappable).toBe(true);
    expect(stage.facts.clips.length).toBeGreaterThan(0);
    await settle();
    expect(stage.moving()).toBe(false);
    stage.tap();
    expect(stage.moving()).toBe(true);
    stage.tap();
    expect(stage.moving()).toBe(false);
    stage.dispose();
    engine.dispose();
  });

  it("plays a chosen clip in a file with no behaviour, which takes no taps", async () => {
    const engine = new NullEngine();
    const stage = await loadScene(engine, file("hopping-box.glb"));
    expect(stage.facts.tappable).toBe(false);
    expect(stage.moving()).toBe(false);
    stage.play(stage.facts.clips[0]!);
    expect(stage.moving()).toBe(true);
    stage.play(null);
    expect(stage.moving()).toBe(false);
    stage.dispose();
    engine.dispose();
  });
});

describe("a bicycle", () => {
  const wasm = () =>
    new Uint8Array(readFileSync(join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm")));
  const havok = () => HavokPhysics({ wasmBinary: wasm().buffer as ArrayBuffer }) as Promise<unknown>;

  it("stands still, is ridden upright, turns the way it is leant and stops", async () => {
    const engine = new NullEngine();
    const stage = await loadScene(engine, file("ride-bicycle.glb"), havok);
    expect(stage.facts.vehicle).toBe("bicycle");
    const go = (want: { pedal?: boolean; brake?: boolean; turn?: number }, seconds: number) => {
      stage.ride({ pedal: false, brake: false, turn: 0, ...want });
      for (let i = 0; i < seconds * 10; i++) stage.advance(0.1);
      return stage.state()!;
    };
    stage.advance(1); // nothing happens until it is asked
    expect(stage.moving()).toBe(false);
    const off = go({ pedal: true }, 6);
    expect(off.speed).toBeGreaterThan(2);
    expect(stage.moving()).toBe(true);
    const right = go({ pedal: true, turn: 1 }, 2);
    expect(right.lean).toBeLessThan(-0.1); // leant to the right
    expect(right.heading).toBeLessThan(off.heading - 0.5); // and so turned that way
    expect(right.fallen).toBe(false);
    go({ pedal: true }, 2);
    const left = go({ pedal: true, turn: -1 }, 3);
    expect(left.lean).toBeGreaterThan(0.1);
    const stopped = go({ brake: true }, 6);
    expect(stopped.speed).toBeLessThan(0.05);
    expect(stopped.fallen).toBe(false);
    stage.dispose();
    engine.dispose();
  });
});

describe("playing with a thing", () => {
  const wasm = () =>
    new Uint8Array(readFileSync(join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm")));
  const havok = () => HavokPhysics({ wasmBinary: wasm().buffer as ArrayBuffer }) as Promise<unknown>;
  const open = async (name: string) => {
    const engine = new NullEngine();
    const stage = await loadScene(engine, file(name), havok, { play: true });
    const run = (seconds: number) => {
      for (let i = 0; i < seconds * 10; i++) stage.advance(0.1);
    };
    const close = () => {
      stage.dispose();
      engine.dispose();
    };
    return { stage, run, close };
  };

  it("offers a control for each joint, from what the joint lets move, and works it", async () => {
    const { stage, run, close } = await open("play-chest.glb");
    expect(stage.facts.physics).toBe(true);
    expect(stage.facts.movables).toEqual([
      { part: "bottom_drawer", label: "Bottom drawer", kind: "slide" },
      { part: "middle_drawer", label: "Middle drawer", kind: "slide" },
      { part: "top_drawer", label: "Top drawer", kind: "slide" },
    ]);
    run(1);
    expect(stage.moving()).toBe(false);
    stage.drive("top_drawer", 1);
    run(0.3);
    expect(stage.moving()).toBe(true);
    run(2);
    expect(stage.moving()).toBe(false); // it has reached the end of its travel
    stage.drive("top_drawer", -1);
    run(0.3);
    expect(stage.moving()).toBe(true);
    close();
  });

  it("tosses a pack model with a box for a collider, which comes to rest", async () => {
    const { stage, run, close } = await open("play-crate.glb");
    expect(stage.facts).toMatchObject({ physics: true, movables: [] });
    stage.toss();
    run(0.2);
    expect(stage.moving()).toBe(true);
    run(10);
    expect(stage.moving()).toBe(false);
    close();
  });

  it("pushes a thing on wheels on and round, on its wheel, and sets it down level", async () => {
    const engine = new NullEngine();
    const stage = await loadScene(engine, file("play-wheelbarrow.glb"), havok, { play: true });
    expect(stage.facts.rolls).toBe(true);
    const frame = engine.scenes[0]!.getMeshByName("frame") ?? engine.scenes[0]!.getTransformNodeByName("frame")!;
    const go = (pedal: boolean, turn: number, seconds: number) => {
      stage.ride({ pedal, brake: false, turn });
      for (let i = 0; i < seconds * 20; i++) stage.advance(0.05);
      frame.computeWorldMatrix(true);
      const matrix = frame.getWorldMatrix();
      return { at: frame.absolutePosition.clone(), up: matrix.getRow(1)!.y, facing: matrix.getRow(2)!.x };
    };
    const on = go(true, 0, 3);
    expect(on.at.z).toBeGreaterThan(2);
    expect(Math.abs(on.at.x)).toBeLessThan(0.3);
    const round = go(true, 1, 2);
    expect(round.facing).toBeLessThan(-0.5); // right of +z is -x
    expect(round.up).toBeGreaterThan(0.9);
    expect(go(false, 0, 4).up).toBeGreaterThan(0.97);
    engine.dispose();
  });

  it("pushes a thing on castors straight, and turns it either way", async () => {
    const push = async (pedal: boolean, turn: number, brake = false) => {
      const engine = new NullEngine();
      const stage = await loadScene(engine, file("play-office-chair.glb"), havok, { play: true });
      stage.ride({ pedal, brake, turn });
      for (let i = 0; i < 25; i++) stage.advance(0.05);
      const base = engine.scenes[0]!.getTransformNodeByName("base") ?? engine.scenes[0]!.getMeshByName("base")!;
      base.computeWorldMatrix(true);
      const to = base.getWorldMatrix().getRow(2)!;
      const got = { z: base.absolutePosition.z, yaw: Math.atan2(to.x, to.z) };
      engine.dispose();
      return got;
    };
    const on = await push(true, 0);
    expect(on.z).toBeGreaterThan(0.6);
    expect(Math.abs(on.yaw)).toBeLessThan(0.1); // left to its castors it walks round
    const back = await push(false, 0, true);
    expect(back.z).toBeLessThan(-0.3);
    expect(Math.abs(back.yaw)).toBeLessThan(0.1);
    expect((await push(false, 1)).yaw).toBeLessThan(-0.5);
    expect((await push(false, -1)).yaw).toBeGreaterThan(0.5);
  });

  it("takes a chair's swivel seat round with the push, the same both ways over a long hold", async () => {
    const turned = async (turn: number) => {
      const engine = new NullEngine();
      const stage = await loadScene(engine, file("play-office-chair.glb"), havok, { play: true });
      const scene = engine.scenes[0]!;
      const seat = scene.getTransformNodeByName("seat") ?? scene.getMeshByName("seat")!;
      const heading = () => {
        seat.computeWorldMatrix(true);
        const to = seat.getWorldMatrix().getRow(2)!;
        return Math.atan2(to.x, to.z);
      };
      // Right first from rest was the worst: the seat stopped after about a quarter turn.
      stage.ride({ pedal: false, brake: false, turn });
      let before = heading();
      let total = 0;
      for (let i = 0; i < 100; i++) {
        stage.advance(0.05);
        const now = heading();
        total += Math.atan2(Math.sin(now - before), Math.cos(now - before));
        before = now;
      }
      engine.dispose();
      return total;
    };
    // 0.8 radians a second for 5 seconds.
    expect(await turned(1)).toBeLessThan(-3.6);
    expect(await turned(-1)).toBeGreaterThan(3.6);
  });

  it("builds no physics unless asked, or for a file without bodies", async () => {
    const engine = new NullEngine();
    const looked = await loadScene(engine, file("play-chest.glb"), havok);
    expect(looked.facts).toMatchObject({ physics: false, movables: [] });
    looked.dispose();
    const none = await loadScene(engine, file("tap-box.glb"), havok, { play: true });
    expect(none.facts.physics).toBe(false);
    none.dispose();
    engine.dispose();
  });
});

describe("a physics engine that does not start", () => {
  it("is said to be that, not a bad file", async () => {
    const engine = new NullEngine();
    await expect(
      loadScene(engine, file("ride-bicycle.glb"), () => Promise.reject(new Error("no wasm"))),
    ).rejects.toThrow("The scene's physics could not be started.");
    engine.dispose();
  });
});

describe("ScenePlayer", () => {
  it("asks for a WebGPU adapter and falls back to WebGL when there is none", async () => {
    const requestAdapter = vi.fn().mockResolvedValue(null);
    Object.defineProperty(navigator, "gpu", { configurable: true, value: { requestAdapter } });
    const context = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    try {
      server.use(http.get("/gone.glb", () => new HttpResponse(null, { status: 404 })));
      renderWithStrata(<ScenePlayer src="/gone.glb" label="Box" />);
      expect(await screen.findByText("This browser cannot draw the 3D view.")).toBeDefined();
      expect(requestAdapter).toHaveBeenCalledOnce();
      expect(context).toHaveBeenCalledWith("webgl2");
    } finally {
      context.mockRestore();
      delete (navigator as { gpu?: unknown }).gpu;
    }
  });

  it("says why a file did not come, and offers to try again", async () => {
    server.use(http.get("/gone.glb", () => new HttpResponse(null, { status: 404 })));
    renderWithStrata(<ScenePlayer src="/gone.glb" label="Box" />);
    expect(await screen.findByText("The scene's file is not there.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
  });

  it("tells a screenshot to wait between the file arriving and the scene being ready", async () => {
    server.use(
      http.get("/gone.glb", () => new HttpResponse(null, { status: 404 })),
      http.get("/box.glb", () => HttpResponse.arrayBuffer(new ArrayBuffer(8))),
    );
    const { container, unmount } = renderWithStrata(<ScenePlayer src="/box.glb" label="Box" />);
    await waitFor(() => expect(container.querySelector("[data-visual-wait]")).not.toBeNull());
    unmount();
    renderWithStrata(<ScenePlayer src="/gone.glb" label="Box" />);
    await screen.findByText("The scene's file is not there.");
    expect(document.querySelector("[data-visual-wait]")).toBeNull(); // nothing more is coming
  });
});
