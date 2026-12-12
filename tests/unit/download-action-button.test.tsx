import { fireEvent, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { DownloadActionButton, currentTimeOf, filenameFromDisposition } from "../../src";
import { renderWithStrata } from "../../src/testing";
import { server } from "../utils/server";

describe("download-action-button helpers", () => {
  it("parses RFC 5987 filename*=, quoted filename, and unquoted filename or falls back", () => {
    expect(filenameFromDisposition("attachment; filename*=UTF-8''caf%C3%A9%20still.png", "still.png")).toBe(
      "café still.png",
    );
    expect(
      filenameFromDisposition(`attachment; filename*=UTF-8''%E0%A4%A; filename="fallback-quoted.png"`, "still.png"),
    ).toBe("fallback-quoted.png");
    expect(filenameFromDisposition("attachment; filename*=UTF-8''%E0%A4%A", "still.png")).toBe("still.png");
    expect(filenameFromDisposition('attachment; filename="clip-001.png"', "still.png")).toBe("clip-001.png");
    expect(filenameFromDisposition("attachment; filename=clip-002.png; size=123", "still.png")).toBe("clip-002.png");
    expect(filenameFromDisposition('attachment; filename=""', "still.png")).toBe("still.png");
    expect(filenameFromDisposition("inline", "still.png")).toBe("still.png");
    expect(filenameFromDisposition(null, "still.png")).toBe("still.png");
  });

  it("reads live playback time from ref or falls back", () => {
    expect(currentTimeOf({ current: { time: 42.5 } }, 10)).toBe(42.5);
    expect(currentTimeOf({ current: null }, 10)).toBe(10);
    expect(currentTimeOf(undefined, 10)).toBe(10);
    expect(currentTimeOf()).toBe(0);
  });
});

describe("DownloadActionButton", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fetches getUrl(), downloads using Content-Disposition filename, and revokes the object URL", async () => {
    server.use(
      http.get(
        "http://localhost:3000/api/still",
        () =>
          new HttpResponse(new Uint8Array([137, 80, 78, 71]), {
            status: 200,
            headers: {
              "content-type": "image/png",
              "content-disposition": 'attachment; filename="frame-00-15.png"',
            },
          }),
      ),
    );

    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:still-1");
    const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    let clickedDownload = "";
    let clickedHref = "";
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clickedDownload = this.download;
      clickedHref = this.href;
    });

    renderWithStrata(
      <DownloadActionButton
        getUrl={() => "http://localhost:3000/api/still"}
        fallbackName="still.png"
        labels={{ idle: "Export still", pending: "Exporting…", done: "Exported" }}
      />,
    );

    const btn = screen.getByRole("button");
    expect(btn).toHaveAttribute("data-phase", "idle");

    fireEvent.click(btn);

    await waitFor(() => {
      expect(btn).toHaveAttribute("data-phase", "done");
    });

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(clickedHref).toBe("blob:still-1");
    expect(clickedDownload).toBe("frame-00-15.png");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:still-1");
  });

  it("uses fallbackName and default labels when Content-Disposition is absent", async () => {
    server.use(http.get("http://localhost:3000/api/file", () => new HttpResponse("hello", { status: 200 })));

    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:file-1");
    const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    let clickedDownload = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clickedDownload = this.download;
    });

    renderWithStrata(<DownloadActionButton getUrl={() => "http://localhost:3000/api/file"} />);

    const btn = screen.getByRole("button");
    fireEvent.click(btn);

    await waitFor(() => {
      expect(btn).toHaveAttribute("data-phase", "done");
    });

    expect(clickedDownload).toBe("download");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:file-1");
  });

  it("surfaces JSON detail, FastAPI 422 array detail, message, and plain-text errors via readErrorBody", async () => {
    server.use(
      http.get("http://localhost:3000/api/fail-json", () =>
        HttpResponse.json({ detail: "Frame timestamp out of range." }, { status: 400 }),
      ),
      http.get("http://localhost:3000/api/fail-422", () =>
        HttpResponse.json({ detail: [{ loc: ["query", "at"], msg: "must be >= 0" }] }, { status: 422 }),
      ),
      http.get("http://localhost:3000/api/fail-message", () =>
        HttpResponse.json({ message: "Clip not rendered yet." }, { status: 409 }),
      ),
      http.get("http://localhost:3000/api/fail-text", () => new HttpResponse("Disk full", { status: 507 })),
      http.get(
        "http://localhost:3000/api/fail-html",
        () => new HttpResponse("<html><body>502</body></html>", { status: 502 }),
      ),
      http.get("http://localhost:3000/api/fail-empty-json", () => HttpResponse.json({}, { status: 503 })),
    );

    const { rerender } = renderWithStrata(
      <DownloadActionButton getUrl={() => "http://localhost:3000/api/fail-json"} />,
    );

    const btn = screen.getByRole("button");
    fireEvent.click(btn);
    await waitFor(() => {
      expect(btn).toHaveAttribute("data-phase", "error");
      expect(screen.getByRole("status")).toHaveTextContent("Frame timestamp out of range. Try again");
    });

    rerender(<DownloadActionButton getUrl={() => "http://localhost:3000/api/fail-422"} />);
    fireEvent.click(btn);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("must be >= 0 Try again");
    });

    rerender(<DownloadActionButton getUrl={() => "http://localhost:3000/api/fail-message"} />);
    fireEvent.click(btn);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Clip not rendered yet. Try again");
    });

    rerender(<DownloadActionButton getUrl={() => "http://localhost:3000/api/fail-text"} />);
    fireEvent.click(btn);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Disk full Try again");
    });

    rerender(<DownloadActionButton getUrl={() => "http://localhost:3000/api/fail-html"} />);
    fireEvent.click(btn);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Download failed (502) Try again");
    });

    rerender(<DownloadActionButton getUrl={() => "http://localhost:3000/api/fail-empty-json"} />);
    fireEvent.click(btn);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Download failed (503) Try again");
    });
  });

  it("respects disabled, size, variant, and className props", () => {
    renderWithStrata(
      <DownloadActionButton
        getUrl={() => "http://localhost:3000/api/never"}
        disabled
        size="default"
        variant="default"
        className="custom-dl"
      />,
    );
    const btn = screen.getByRole("button");
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("data-variant", "default");
    expect(btn).toHaveClass("custom-dl");
  });
});
