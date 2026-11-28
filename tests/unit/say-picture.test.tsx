import { afterEach, describe, expect, it } from "vite-plus/test";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SayPicture } from "../../src";
import { installFakeSpeech } from "../../src/testing";

// SayPicture: the big picture of a listening round says its sentence again when pressed, and stays a picture
// where nothing can be heard.

let speech: ReturnType<typeof installFakeSpeech> | undefined;
afterEach(() => {
  speech?.uninstall();
  speech = undefined;
});

const picture = (
  <span aria-hidden data-testid="picture">
    🔊
  </span>
);

describe("SayPicture", () => {
  it("is a button named by its sentence that says it on every press, by mouse or keyboard", async () => {
    speech = installFakeSpeech();
    const user = userEvent.setup();
    render(
      <SayPicture text="Find the sound." lang="en-GB" verb="Hear">
        {picture}
      </SayPicture>,
    );
    const button = screen.getByRole("button", { name: "Hear: Find the sound." });
    expect(button).toContainElement(screen.getByTestId("picture"));
    await user.click(button);
    button.focus();
    await user.keyboard("{Enter}");
    expect(speech.said.map((s) => s.text)).toEqual(["Find the sound.", "Find the sound."]);
  });

  it("plays its recordings in order", async () => {
    speech = installFakeSpeech();
    render(
      <SayPicture
        text="Find the sound. as in moon."
        parts={[
          { text: "Find the sound.", clip: "/a.wav" },
          { text: "as in moon.", clip: "/b.wav" },
        ]}
      >
        {picture}
      </SayPicture>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Say: Find the sound. as in moon." }));
    expect(speech.clips()).toEqual(["/a.wav"]);
    await waitFor(() => expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true"));
    speech.finish();
    await waitFor(() => expect(speech!.clips()).toEqual(["/a.wav", "/b.wav"]));
  });

  it("is the picture alone, not a dead button, where nothing can be heard or it is muted", () => {
    const { rerender } = render(<SayPicture text="Find the sound.">{picture}</SayPicture>);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByTestId("picture")).toBeInTheDocument();
    speech = installFakeSpeech();
    rerender(
      <SayPicture text="Find the sound." muted>
        {picture}
      </SayPicture>,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByTestId("picture")).toBeInTheDocument();
  });
});
