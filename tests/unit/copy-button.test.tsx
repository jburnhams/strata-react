import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { CopyButton } from "../../src";
import { renderWithStrata } from "../../src/testing";

// CopyButton (issue #464): the clipboard call, the Copied moment and a failure sentence.

afterEach(() => vi.unstubAllGlobals());

function clipboard(writeText: (t: string) => Promise<void>) {
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
}

describe("CopyButton", () => {
  it("copies the text and says Copied", async () => {
    const written: string[] = [];
    clipboard(async (t) => void written.push(t));
    const onCopied = vi.fn();
    renderWithStrata(<CopyButton text="Dear Ada," onCopied={onCopied} />);
    fireEvent.click(screen.getByRole("button", { name: /Copy text/ }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Copied"));
    expect(written).toEqual(["Dear Ada,"]);
    expect(onCopied).toHaveBeenCalledWith("Dear Ada,");
  });

  it("builds the text when pressed, from an async function, and takes its own labels", async () => {
    const written: string[] = [];
    clipboard(async (t) => void written.push(t));
    const make = vi.fn(async () => "exported");
    renderWithStrata(
      <CopyButton text={make} labels={{ idle: "Copy link", pending: "Copying link…", done: "Link copied" }} />,
    );
    expect(make).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Copy link/ }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Link copied"));
    expect(written).toEqual(["exported"]);
  });

  it("shows why when the browser refuses", async () => {
    clipboard(async () => {
      throw new DOMException("denied", "NotAllowedError");
    });
    renderWithStrata(<CopyButton text="x" />);
    fireEvent.click(screen.getByRole("button", { name: /Copy text/ }));
    // Once in the polite announcement, once beside the button (which the button's description points at).
    await waitFor(() => expect(screen.getAllByText(/would not let this page copy/)).toHaveLength(2));
    expect(screen.getByRole("button", { name: /Try again/ })).toHaveAccessibleDescription(
      /would not let this page copy/,
    );
  });

  it("says so when there is no clipboard (an insecure page)", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    renderWithStrata(<CopyButton text="x" />);
    fireEvent.click(screen.getByRole("button", { name: /Copy text/ }));
    await waitFor(() => expect(screen.getAllByText(/needs a secure connection/).length).toBeGreaterThan(0));
  });
});
