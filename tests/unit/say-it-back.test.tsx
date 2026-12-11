import { describe, expect, it, vi } from "vite-plus/test";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SayItBack, matchSpeech, type Recognised } from "../../src";
import { fakeMicrophone, renderWithStrata } from "../../src/testing";

// Say it back (issue #540): the policy is pure; the component never blocks on a failed microphone or recogniser.

const labels = {
  record: "Say it",
  stop: "Done",
  checking: "Listening",
  match: "You said it",
  near: "Nearly. Try once more",
  miss: "Not this time",
  hear: "Hear yourself",
  grownUp: "A grown-up can mark it",
  right: "Right",
  notYet: "Not yet",
};
const said = (text: string) => vi.fn(async (): Promise<Recognised> => ({ text, confidence: 0.9 }));
const mic = () => fakeMicrophone({ amplitude: 0.3, speed: 20 });

async function say() {
  await userEvent.click(screen.getByRole("button", { name: "Say it" }));
  await userEvent.click(await screen.findByRole("button", { name: "Done" }));
}

describe("matchSpeech", () => {
  it("ignores case and punctuation, and exact wants the same words", () => {
    expect(matchSpeech("The frog hops.", "the FROG hops", { kind: "exact" }).outcome).toBe("match");
    expect(matchSpeech("The frog hops.", "the frog jumps", { kind: "exact" }).outcome).toBe("miss");
  });

  it("content-words sets small words aside and allows extra words", () => {
    expect(matchSpeech("The frog hops to the pond", "frog hops pond").outcome).toBe("match");
    expect(matchSpeech("The frog hops to the pond", "um the frog hops to the big pond").outcome).toBe("match");
    expect(matchSpeech("The frog hops to the pond", "frog hops").outcome).toBe("near");
    expect(matchSpeech("The frog hops to the pond", "a cat sat").outcome).toBe("miss");
  });

  it("edit-distance forgives a mis-heard sound, within its threshold", () => {
    expect(matchSpeech("the frog hops", "the frog hopes", { kind: "edit-distance" }).outcome).toBe("match");
    expect(matchSpeech("the frog hops", "the dog hopes", { kind: "edit-distance", threshold: 0.15 }).outcome).toBe(
      "near",
    );
    expect(matchSpeech("the frog hops", "a long way home", { kind: "edit-distance" }).outcome).toBe("miss");
  });

  it("matches a repeated word only as many times as it was heard", () => {
    expect(matchSpeech("go go go", "go").outcome).toBe("miss");
    expect(matchSpeech("go go", "go go").outcome).toBe("match");
  });

  it("needs a target with words", () => {
    expect(() => matchSpeech("...", "x")).toThrow(RangeError);
  });
});

describe("SayItBack", () => {
  it("records, recognises and reports a match, with what was heard hidden from the child by default", async () => {
    const recognise = said("frog hops");
    const onResult = vi.fn();
    renderWithStrata(
      <SayItBack
        label="Say the sentence"
        target="The frog hops"
        recognise={recognise}
        onResult={onResult}
        labels={labels}
        microphone={mic()}
      />,
    );
    await say();
    await waitFor(() => expect(onResult).toHaveBeenCalled());
    expect(onResult.mock.calls[0]![0]).toMatchObject({ outcome: "match", heard: "frog hops", attempts: 1 });
    expect(screen.getByRole("status")).toHaveTextContent("You said it");
    expect(screen.queryByText("frog hops")).toBeNull();
    expect(recognise).toHaveBeenCalledTimes(1);
  });

  it("asks for one more try on a near miss, then counts a second near miss as a miss", async () => {
    const onResult = vi.fn();
    renderWithStrata(
      <SayItBack
        label="Say it"
        target="The frog hops to the pond"
        recognise={said("frog hops")}
        onResult={onResult}
        labels={labels}
        microphone={mic()}
        showHeard
      />,
    );
    await say();
    expect(await screen.findByText("Nearly. Try once more")).toBeInTheDocument();
    expect(onResult).not.toHaveBeenCalled();
    expect(screen.getByText("frog hops")).toBeInTheDocument();
    await say();
    await waitFor(() => expect(onResult).toHaveBeenCalled());
    expect(onResult.mock.calls[0]![0]).toMatchObject({ outcome: "miss", attempts: 2 });
  });

  it("hands over to a grown-up when the microphone will not open", async () => {
    const onResult = vi.fn();
    renderWithStrata(
      <SayItBack
        label="Say it"
        target="The frog hops"
        recognise={said("x")}
        onResult={onResult}
        labels={labels}
        microphone={fakeMicrophone({ refuse: "No microphone" })}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Say it" }));
    await userEvent.click(await screen.findByRole("button", { name: "Right" }));
    expect(onResult.mock.calls[0]![0]).toMatchObject({ outcome: "grown-up-right", heard: null, score: null });
  });

  it("hands over to a grown-up when the recogniser fails, keeping the take to play back", async () => {
    const onResult = vi.fn();
    const recognise = vi.fn(async (): Promise<Recognised> => Promise.reject(new Error("offline")));
    renderWithStrata(
      <SayItBack
        label="Say it"
        target="The frog hops"
        recognise={recognise}
        onResult={onResult}
        labels={labels}
        microphone={mic()}
      />,
    );
    await say();
    await userEvent.click(await screen.findByRole("button", { name: "Not yet" }));
    expect(onResult.mock.calls[0]![0]).toMatchObject({ outcome: "grown-up-not-yet" });
    expect(onResult.mock.calls[0]![0].recording).not.toBeNull();
  });

  it("retells card by card, judging each against its own line, then reports all", async () => {
    const onResult = vi.fn();
    const onDone = vi.fn();
    const heard = ["hat falls", "frog hops"];
    let n = 0;
    const recognise = vi.fn(async (): Promise<Recognised> => ({ text: heard[n++]!, confidence: 1 }));
    const cards = [
      { id: "c1", label: "Hat", target: "The hat falls" },
      { id: "c2", label: "Frog", target: "The frog hops" },
    ];
    renderWithStrata(
      <SayItBack
        label="Tell the story"
        cards={cards}
        recognise={recognise}
        onResult={onResult}
        onDone={onDone}
        labels={labels}
        microphone={mic()}
      />,
    );
    await say();
    await waitFor(() => expect(onResult).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("listitem", { current: "step" })).toHaveTextContent("Frog");
    await say();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(onDone.mock.calls[0]![0].map((r: { card: string; outcome: string }) => [r.card, r.outcome])).toEqual([
      ["c1", "match"],
      ["c2", "match"],
    ]);
  });

  it("refuses empty cards and a target with no words", () => {
    const props = { label: "x", recognise: said("x"), labels };
    expect(() => renderWithStrata(<SayItBack {...props} cards={[]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<SayItBack {...props} target="..." />)).toThrow(RangeError);
  });

  it("wants a target or cards, not both or neither", () => {
    const props = { label: "x", recognise: said("x"), labels };
    expect(() => renderWithStrata(<SayItBack {...props} />)).toThrow(RangeError);
    expect(() =>
      renderWithStrata(<SayItBack {...props} target="a" cards={[{ id: "1", label: "l", target: "a" }]} />),
    ).toThrow(RangeError);
  });
});
