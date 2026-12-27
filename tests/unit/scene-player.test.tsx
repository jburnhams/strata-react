import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import HavokPhysics from "@babylonjs/havok";
import { ScenePlayer } from "../../src/interactive";
import type { GltfJson } from "../../src/interactive/bodies";
import { playScene } from "../../src/interactive/play";
import { renderWithStrata } from "../../src/testing";
import { server } from "../utils/server";

// Havok plays the real files with nothing drawn (`play.ts`). Babylon Lite needs a GPU, so its half (`player-stage.ts`:
// the picture, clips and the file's behaviour graph) is the visual suite's, in Chromium.

const file = (name: string) => new Uint8Array(readFileSync(join(process.cwd(), "stories/fixtures/models", name)));
const json = (bytes: Uint8Array) =>
  JSON.parse(
    new TextDecoder().decode(bytes.subarray(20, 20 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true))),
  ) as GltfJson;
const wasm = () =>
  new Uint8Array(readFileSync(join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm")));
const havok = () => HavokPhysics({ wasmBinary: wasm().buffer as ArrayBuffer }) as Promise<unknown>;
const open = async (name: string, playable = true) => {
  const bytes = file(name);
  const play = (await playScene(bytes, json(bytes), havok, playable))!;
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 10; i++) play.advance(0.1);
  };
  const body = (part: string) => play.bodies.get(part)!;
  /** Which way a body's own +z, its front as the file stands, points now. */
  const facing = (part: string) => {
    const b = body(part);
    const start = b.out([0, 0, 1]);
    return start.map((v, i) => v - b.at()[i]!);
  };
  const heading = (part: string) => Math.atan2(facing(part)[0]!, facing(part)[2]!);
  const up = (part: string) => body(part).out([0, 1, 0])[1] - body(part).at()[1];
  return { play, run, body, heading, up };
};

describe("a bicycle", () => {
  it("stands still, is ridden upright, turns the way it is leant and stops", async () => {
    const { play, run } = await open("ride-bicycle.glb", false);
    expect(play.vehicle).toBe("bicycle");
    const go = (want: { pedal?: boolean; brake?: boolean; turn?: number }, seconds: number) => {
      play.ride({ pedal: false, brake: false, turn: 0, ...want });
      run(seconds);
      return play.state()!;
    };
    run(1); // nothing happens until it is asked
    expect(play.moving()).toBe(false);
    const off = go({ pedal: true }, 6);
    expect(off.speed).toBeGreaterThan(2);
    expect(play.moving()).toBe(true);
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
    play.dispose();
  });
});

describe("playing with a thing", () => {
  it("offers a control for each joint, from what the joint lets move, and works it", async () => {
    const { play, run } = await open("play-chest.glb");
    expect(play.movables).toEqual([
      { part: "bottom_drawer", label: "Bottom drawer", kind: "slide" },
      { part: "middle_drawer", label: "Middle drawer", kind: "slide" },
      { part: "top_drawer", label: "Top drawer", kind: "slide" },
    ]);
    run(1);
    expect(play.moving()).toBe(false);
    play.drive("top_drawer", 1);
    run(0.3);
    expect(play.moving()).toBe(true);
    run(2);
    expect(play.moving()).toBe(false); // it has reached the end of its travel
    play.drive("top_drawer", -1);
    run(0.3);
    expect(play.moving()).toBe(true);
    play.dispose();
  });

  it("tosses a pack model with a box for a collider, which comes to rest", async () => {
    const { play, run } = await open("play-crate.glb");
    expect(play.movables).toEqual([]);
    play.toss(1);
    run(0.2);
    expect(play.moving()).toBe(true);
    run(10);
    expect(play.moving()).toBe(false);
    play.dispose();
  });

  it("pushes a thing on wheels on and round, on its wheel, and sets it down level", async () => {
    const { play, run, body, heading, up } = await open("play-wheelbarrow.glb");
    expect(play.rolls).toBe(true);
    const go = (pedal: boolean, turn: number, seconds: number) => {
      play.ride({ pedal, brake: false, turn });
      run(seconds);
      return { at: body("frame").at(), up: up("frame"), heading: heading("frame") };
    };
    const on = go(true, 0, 3);
    expect(on.at[2]).toBeGreaterThan(2);
    expect(Math.abs(on.at[0])).toBeLessThan(0.3);
    const round = go(true, 1, 2);
    expect(Math.sin(round.heading - on.heading)).toBeLessThan(-0.5); // right of +z is -x
    expect(round.up).toBeGreaterThan(0.9);
    expect(go(false, 0, 4).up).toBeGreaterThan(0.97);
    play.dispose();
  });

  it("pushes a thing on castors straight, and turns it either way", async () => {
    const push = async (pedal: boolean, turn: number, brake = false) => {
      const { play, body, heading } = await open("play-office-chair.glb");
      play.ride({ pedal, brake, turn });
      for (let i = 0; i < 25; i++) play.advance(0.05);
      const got = { z: body("base").at()[2], yaw: heading("base") };
      play.dispose();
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
      const { play, heading } = await open("play-office-chair.glb");
      // Right first from rest was the worst: the seat stopped after about a quarter turn.
      play.ride({ pedal: false, brake: false, turn });
      let before = heading("seat");
      let total = 0;
      for (let i = 0; i < 100; i++) {
        play.advance(0.05);
        const now = heading("seat");
        total += Math.atan2(Math.sin(now - before), Math.cos(now - before));
        before = now;
      }
      play.dispose();
      return total;
    };
    // 0.8 radians a second for 5 seconds.
    expect(await turned(1)).toBeLessThan(-3.6);
    expect(await turned(-1)).toBeGreaterThan(3.6);
  });

  it("builds no physics unless asked, or for a file without bodies", async () => {
    const chest = file("play-chest.glb");
    expect(await playScene(chest, json(chest), havok, false)).toBeNull();
    const tap = file("tap-box.glb");
    expect(await playScene(tap, json(tap), havok, true)).toBeNull();
  });
});

describe("a physics engine that does not start", () => {
  it("is said to be that, not a bad file", async () => {
    const bytes = file("ride-bicycle.glb");
    await expect(playScene(bytes, json(bytes), () => Promise.reject(new Error("no wasm")), false)).rejects.toThrow(
      "The scene's physics could not be started.",
    );
  });
});

describe("ScenePlayer", () => {
  it("says it needs WebGPU where there is none", async () => {
    server.use(http.get("/box.glb", () => HttpResponse.arrayBuffer(new ArrayBuffer(8))));
    renderWithStrata(<ScenePlayer src="/box.glb" label="Box" />);
    // jsdom has no `navigator.gpu`, which is what a browser without WebGPU looks like.
    expect(await screen.findByText("This browser cannot show the scene: it needs WebGPU.")).toBeDefined();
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
