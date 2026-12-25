import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { http, HttpResponse } from "msw";
import { screen } from "@testing-library/react";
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

describe("ScenePlayer", () => {
  it("says why a file did not come, and offers to try again", async () => {
    server.use(http.get("/gone.glb", () => new HttpResponse(null, { status: 404 })));
    renderWithStrata(<ScenePlayer src="/gone.glb" label="Box" />);
    expect(await screen.findByText("The scene's file is not there.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
  });
});
