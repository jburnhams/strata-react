import { describe, expect, it } from "vite-plus/test";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { FileBrowser, filesApi } from "../../src";
import { renderWithStrata } from "../../src/testing";
import { server } from "../utils/server";

const entry = (name: string, kind: string, path = name) => ({
  name,
  path,
  kind,
  size: kind === "folder" ? null : 2048,
  modified: 1_700_000_000,
});
const listing = {
  path: "",
  entries: [
    entry("photos", "folder"),
    entry("notes.txt", "text"),
    entry("film.mkv", "video"),
    entry("a b.zip", "archive"),
  ],
};
const details = (name: string, kind: string, more: object = {}) => ({
  ...entry(name, kind),
  mime: "",
  stream: null,
  subtitles: [],
  problem: "",
  ...more,
});

const serve = (info: object = details("notes.txt", "text")) =>
  server.use(
    http.get("*/api/files", () => HttpResponse.json(listing)),
    http.get("*/api/files/info", () => HttpResponse.json(info)),
  );

const show = (route = "/") => renderWithStrata(<FileBrowser api="/api/files" />, { route });

describe("FileBrowser", () => {
  it("lists a folder, with a download for each file and none for a folder", async () => {
    serve();
    show();
    const table = await screen.findByRole("grid", { name: "Files" });
    expect(within(table).getByRole("link", { name: "photos" }).getAttribute("href")).toBe("/?folder=photos");
    expect(within(table).getByRole("link", { name: "Download a b.zip" }).getAttribute("href")).toBe(
      "/api/files/raw/a%20b.zip?download=true",
    );
    expect(within(table).queryByRole("link", { name: "Download photos" })).toBeNull();
    expect(screen.queryByRole("button", { name: /delete|rename/i })).toBeNull();
  });

  it("shows a text file and steps to the next", async () => {
    serve();
    server.use(http.get("*/api/files/raw/notes.txt", () => new HttpResponse("hello world")));
    show("/?file=notes.txt");
    expect(await screen.findByText("hello world")).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Next file" })).toBeTruthy();
  });

  it("says why a video cannot be played", async () => {
    serve(details("film.mkv", "video", { problem: "ffmpeg cannot read it" }));
    show("/?file=film.mkv");
    expect(await screen.findByText("ffmpeg cannot read it")).toBeTruthy();
  });

  it("adds a folder, saying what the server refused", async () => {
    serve();
    server.use(
      http.post("*/api/files/folder", () => HttpResponse.json({ detail: "'x' is already there" }, { status: 409 })),
    );
    const user = userEvent.setup();
    show();
    await user.click(await screen.findByRole("button", { name: "New folder" }));
    await user.type(screen.getByRole("textbox", { name: "Folder name" }), "x");
    await user.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(screen.getByText("'x' is already there")).toBeTruthy());
  });

  it("encodes each part of a path", () => {
    expect(filesApi("/f").raw("a b/#1?.txt")).toBe("/f/raw/a%20b/%231%3F.txt");
  });
});
