import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StoryReader, WordBlend, type StoryReaderHandle, type StorySentence } from "../../src";
import { installFakeMedia, type FakeMedia } from "../utils/media";

// A story read from a recording, the spoken word lit (issue #526). jsdom has no decoder, so tests/utils/media.ts plays the
// browser's; the reader and `useMediaElement` are the real ones. Animation frames are faked so the frame loop that lights
// words runs when the test says.

let media: FakeMedia;
beforeEach(() => {
  media = installFakeMedia();
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
});
afterEach(() => {
  vi.useRealTimers();
  media.uninstall();
});

const story: StorySentence[] = [
  {
    id: "s1",
    paragraph: 1,
    words: [
      { text: "The", start: 0.5, end: 0.8 },
      { text: "duck", start: 0.9, end: 1.4 },
    ],
  },
  { id: "s2", paragraph: 1, words: [{ text: "Quack", start: 2, end: 2.5 }] },
  { id: "s3", paragraph: 2, words: [{ text: "Bye", start: 4, end: 4.4 }] },
];
const audio = (c: HTMLElement) => c.querySelector("audio") as HTMLAudioElement;
const lit = () => [...document.querySelectorAll("[data-lit]")].map((e) => e.textContent);
// A frame, at a time in the recording.
const at = (c: HTMLElement, t: number) =>
  act(() => {
    media.tick(audio(c), t);
    vi.advanceTimersByTime(20);
  });

function Harness(
  props: Partial<React.ComponentProps<typeof StoryReader>> & { handle?: React.RefObject<StoryReaderHandle | null> },
) {
  const { handle, ...rest } = props;
  return <StoryReader label="The duck" sentences={story} src="/story.mp3" ref={handle} {...rest} />;
}

describe("StoryReader", () => {
  it("is a labelled, ordered list of the sentences, with the words once for a screen reader", () => {
    render(<Harness />);
    const list = screen.getByRole("list", { name: "The duck" });
    expect(list.querySelectorAll("li")).toHaveLength(3);
    expect(screen.getByText("The duck", { selector: ".sr-only" })).toBeInTheDocument();
  });

  it("lets a word wider than the reader break and stay inside it, so a long story never runs off a phone", () => {
    const long: StorySentence[] = [
      { id: "s1", paragraph: 1, words: [{ text: "Supercalifragilisticexpialidocious", start: 0, end: 1 }] },
    ];
    const { container } = render(<Harness sentences={long} />);
    const w = container.querySelector("[data-word='0']") as HTMLElement;
    expect(w.className).toContain("wrap-anywhere");
    expect(w.className).toContain("max-w-full");
    expect(container.querySelector("ol")?.className).toContain("min-w-0");
    expect(w.textContent).toContain("Supercalifragilisticexpialidocious");
  });

  it("lights each word for the length of that word, then nothing in the gap, and a pause freezes it", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { container } = render(<Harness />);
    act(() => media.loaded(audio(container), 10));
    await user.click(screen.getByRole("button", { name: "Play the story" }));
    at(container, 0.6);
    expect(lit()).toEqual(["The"]);
    at(container, 0.85); // the gap between two words
    expect(lit()).toEqual([]);
    at(container, 1.0);
    expect(lit()).toEqual(["duck"]);
    await user.click(screen.getByRole("button", { name: "Pause" }));
    act(() => vi.advanceTimersByTime(100));
    expect(lit()).toEqual(["duck"]);
    expect(screen.getByRole("button", { name: "Go on" })).toBeInTheDocument();
  });

  it("reads the story through, sentence after sentence, then calls onFinished once", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const ended: string[] = [];
    const onFinished = vi.fn();
    const { container } = render(<Harness onSentenceEnd={(id) => ended.push(id)} onFinished={onFinished} />);
    act(() => media.loaded(audio(container), 10));
    await user.click(screen.getByRole("button", { name: "Play the story" }));
    at(container, 1.5); // past the end of s1 (1.4)
    expect(ended).toEqual(["s1"]);
    at(container, 2.1);
    expect(lit()).toEqual(["Quack"]);
    at(container, 2.6);
    at(container, 4.1);
    at(container, 4.5);
    expect(ended).toEqual(["s1", "s2", "s3"]);
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(lit()).toEqual([]);
  });

  it("stops after a stop point and goes on only when resumed", async () => {
    const handle = React.createRef<StoryReaderHandle>();
    const ended: string[] = [];
    const { container } = render(<Harness handle={handle} stops={["s1"]} onSentenceEnd={(id) => ended.push(id)} />);
    act(() => media.loaded(audio(container), 10));
    act(() => handle.current!.play());
    at(container, 1.5);
    expect(ended).toEqual(["s1"]);
    at(container, 2.1);
    expect(lit()).toEqual([]); // nothing plays on its own
    expect(screen.getByRole("button", { name: "Go on" })).toBeInTheDocument();
    act(() => handle.current!.resume());
    at(container, 2.1);
    expect(lit()).toEqual(["Quack"]);
  });

  it("plays one sentence alone and goes no further", () => {
    const handle = React.createRef<StoryReaderHandle>();
    const ended: string[] = [];
    const onFinished = vi.fn();
    const { container } = render(
      <Harness handle={handle} onSentenceEnd={(id) => ended.push(id)} onFinished={onFinished} />,
    );
    act(() => media.loaded(audio(container), 10));
    act(() => handle.current!.playSentence("s2"));
    at(container, 2.1);
    expect(lit()).toEqual(["Quack"]);
    at(container, 2.6);
    at(container, 4.1);
    expect(ended).toEqual(["s2"]);
    expect(lit()).toEqual([]);
    expect(onFinished).not.toHaveBeenCalled();
  });

  it("counts a replay only when a sentence already heard is played again", () => {
    const handle = React.createRef<StoryReaderHandle>();
    const counts: number[] = [];
    const { container } = render(<Harness handle={handle} onReplay={(n) => counts.push(n)} />);
    act(() => media.loaded(audio(container), 10));
    act(() => handle.current!.playSentence("s2"));
    expect(counts).toEqual([]);
    at(container, 2.6);
    act(() => handle.current!.playSentence("s2"));
    expect(counts).toEqual([1]);
    act(() => handle.current!.playSentence("s2"));
    expect(counts).toEqual([1, 2]);
    act(() => handle.current!.playSentence("s1")); // not heard before
    expect(counts).toEqual([1, 2]);
  });

  it("draws bars, not words, when the text is hidden, and keeps the words for a screen reader", () => {
    const { container } = render(<Harness hideText />);
    expect(screen.getByText("The duck", { selector: ".sr-only" })).toBeInTheDocument();
    expect(container.querySelectorAll("[data-word] > span[aria-hidden]")).toHaveLength(4);
  });

  it("makes words buttons only when asked, and says which was pressed", async () => {
    const onPressWord = vi.fn();
    const { rerender } = render(<Harness />);
    expect(screen.queryByRole("button", { name: "duck" })).toBeNull();
    rerender(<Harness onPressWord={onPressWord} />);
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(screen.getByRole("button", { name: "duck" }));
    expect(onPressWord).toHaveBeenCalledWith("s1", 1);
  });

  it("makes each sentence one button with onPressSentence", async () => {
    const onPressSentence = vi.fn();
    render(<Harness onPressSentence={onPressSentence} />);
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(screen.getByRole("button", { name: "Quack" }));
    expect(onPressSentence).toHaveBeenCalledWith("s2");
  });

  it("plays and pauses with Space where no control has focus", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { container } = render(<Harness />);
    act(() => media.loaded(audio(container), 10));
    const section = container.querySelector("section")!;
    section.focus();
    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    section.focus();
    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: "Go on" })).toBeInTheDocument();
  });

  it("points the one element at a sentence's own clip when it has one", () => {
    const handle = React.createRef<StoryReaderHandle>();
    const clips: StorySentence[] = [
      { id: "a", src: "/a.mp3", words: [{ text: "One", start: 0, end: 0.5 }] },
      { id: "b", src: "/b.mp3", words: [{ text: "Two", start: 0, end: 0.5 }] },
    ];
    const { container } = render(<StoryReader label="Clips" sentences={clips} ref={handle} />);
    act(() => handle.current!.playSentence("b"));
    expect(audio(container).getAttribute("src")).toBe("/b.mp3");
  });

  it("refuses a sentence with no words and a sentence id that is not there", () => {
    const handle = React.createRef<StoryReaderHandle>();
    expect(() => render(<StoryReader label="x" sentences={[{ id: "a", words: [] }]} />)).toThrow(RangeError);
    render(<Harness handle={handle} />);
    expect(() => handle.current!.playSentence("nope")).toThrow(/no sentence/);
  });

  it("can leave out its buttons for an app that drives it", () => {
    render(<Harness hideControls />);
    expect(screen.queryByRole("button", { name: "Play the story" })).toBeNull();
  });

  it("counts a word replayed from a sentence already heard, and marks a sentence heard by a word of it", () => {
    const handle = React.createRef<StoryReaderHandle>();
    const counts: number[] = [];
    const { container } = render(<Harness handle={handle} onReplay={(n) => counts.push(n)} />);
    act(() => media.loaded(audio(container), 10));
    act(() => handle.current!.playWord("s1", 1));
    expect(counts).toEqual([]);
    act(() => handle.current!.playSentence("s1")); // heard by its word
    expect(counts).toEqual([1]);
    act(() => handle.current!.playWord("s1", 0));
    expect(counts).toEqual([1, 2]);
  });

  it("starts a new paragraph at every sentence that has no paragraph of its own", () => {
    const plain = story.map(({ paragraph: _p, ...s }) => s);
    const { container } = render(<StoryReader label="Plain" sentences={plain} src="/s.mp3" />);
    const items = [...container.querySelectorAll("li")];
    expect(items.map((li) => li.classList.contains("mt-4"))).toEqual([false, true, true]);
  });

  it("follows the element when something else stops it, so the button never says Pause over silence", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { container } = render(<Harness />);
    act(() => media.loaded(audio(container), 10));
    await user.click(screen.getByRole("button", { name: "Play the story" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    act(() => {
      audio(container).pause(); // as a MediaGroup does when another player starts
      vi.advanceTimersByTime(20);
    });
    // The reader checks on the next tick, so the gap between two sentences is not taken for a stop.
    expect(await screen.findByRole("button", { name: "Go on" })).toBeInTheDocument();
  });

  it("says when the recording failed to load, and goes back to ready", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { container } = render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Play the story" }));
    act(() => media.fail(audio(container), 4));
    expect(screen.getByRole("alert")).toHaveTextContent(/format is not supported|not there/);
    expect(screen.getByRole("button", { name: "Play the story" })).toBeInTheDocument();
  });

  it("draws a word its own way with renderWord, in the word's place, read once", async () => {
    const onSay = vi.fn();
    render(
      <Harness
        onPressWord={() => {}}
        renderWord={(id, j) =>
          id === "s1" && j === 1 ? (
            <WordBlend
              inline
              label="duck sounds"
              word="duck"
              mode="tap"
              onSay={onSay}
              segments={[
                { id: "d", grapheme: "d" },
                { id: "uck", grapheme: "uck" },
              ]}
            />
          ) : undefined
        }
      />,
    );
    // The other words are still buttons; the replaced one holds the blend's own boxes, not a button around them.
    expect(screen.getByRole("button", { name: "The" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "duck" })).not.toBeInTheDocument();
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole("button", { name: "uck" }));
    expect(onSay).toHaveBeenCalledWith("uck");
    expect(document.querySelector("[data-word='1']")).toContainElement(screen.getByRole("list", { name: "duck" }));
  });

  it("lights a word drawn by renderWord when it is said, and it wins over hideText for that word only", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { container } = render(
      <Harness hideText renderWord={(id, j) => (id === "s1" && j === 1 ? <b data-own>duck</b> : undefined)} />,
    );
    act(() => media.loaded(audio(container), 10));
    // The other word of the sentence is a bar; the replaced one is drawn as the app said.
    expect(container.querySelector("[data-word='0'] [aria-hidden]")?.textContent).toBe("");
    expect(container.querySelector("[data-own]")).toHaveTextContent("duck");
    // The sentence's hidden text leaves out the word the app drew, so a screen reader hears it once.
    expect(container.querySelector("[data-sentence='s1'] .sr-only")).toHaveTextContent(/^The$/);
    await user.click(screen.getByRole("button", { name: "Play the story" }));
    at(container, 1.0);
    expect(container.querySelector("[data-word='1']")).toHaveAttribute("data-lit");
    expect(container.querySelector("[data-word='0']")).not.toHaveAttribute("data-lit");
  });

  it("reads a sentence in order when the app draws a word in the middle of it", () => {
    const sentences: StorySentence[] = [
      {
        id: "x",
        words: [
          { text: "The", start: 0, end: 0.4 },
          { text: "duck", start: 0.5, end: 0.9 },
          { text: "quacks", start: 1, end: 1.4 },
        ],
      },
    ];
    const { container } = render(
      <Harness sentences={sentences} renderWord={(_, j) => (j === 1 ? <b>duck</b> : undefined)} />,
    );
    // Document order is the reading order: each other word is read where it stands, the drawn one where it is drawn.
    const heard = [...container.querySelectorAll("[data-sentence='x'] [data-word]")].map((w) =>
      [...w.querySelectorAll(".sr-only, b")].map((e) => e.textContent).join(""),
    );
    expect(heard).toEqual(["The", "duck", "quacks"]);
    expect(container.querySelectorAll("[data-sentence='x'] .sr-only")).toHaveLength(2);
  });
});
