import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { filledButtons } from "../../src/testing/buttons";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import {
  AssetLibrary,
  EmptyState,
  fetchJson,
  ReviewActions,
  reviewActions,
  type ApiPage,
  type ReviewStatus,
} from "../../src";
import {
  asyncButtonPhase,
  expectOneFilledButton,
  installFakeIntersectionObserver,
  renderWithStrata,
} from "../../src/testing";
import { server } from "../utils/server";

type Asset = { id: number; name: string; status: "Approved" | "Waiting" };
const all: Asset[] = Array.from({ length: 5 }, (_, i) => ({
  id: i + 1,
  name: `thing ${i + 1}`,
  status: i === 1 ? "Waiting" : "Approved",
}));
let asked: string[] = [];

/** Two at a time, after the last id held, as `strata_python.assets` pages. */
const pages = http.get("/api/assets", ({ request }) => {
  const url = new URL(request.url);
  asked.push(url.search);
  const q = url.searchParams.get("q") ?? "";
  const left = all.filter((a) => a.name.includes(q) && a.id > Number(url.searchParams.get("after")));
  const next = left.length > 2 ? String(left[1].id) : null;
  return HttpResponse.json({ items: left.slice(0, 2), next } satisfies ApiPage<Asset>);
});

function Library() {
  return (
    <AssetLibrary
      label="Things"
      moreLabel="Show more things"
      end="That is every thing that fits."
      fields={[{ param: "look", label: "Look", any: "Any look", options: [{ value: "own", label: "Own" }] }]}
      search={{ param: "q", label: "Search", placeholder: "a name" }}
      queryKey={["things"]}
      load={({ chosen, cursor, signal }) => {
        const query = new URLSearchParams({ ...chosen, after: cursor ?? "0" });
        return fetchJson<ApiPage<Asset>>(`/api/assets?${query.toString()}`, { signal });
      }}
      itemKey={(a) => String(a.id)}
      tile={(a) => ({
        to: `/things/${a.id}`,
        image: `/api/assets/${a.id}/still.png`,
        name: a.name,
        detail: a.status,
        attention: a.status === "Waiting",
      })}
      empty={<EmptyState title="No things match">Try fewer words.</EmptyState>}
    />
  );
}

describe("AssetLibrary", () => {
  let io: ReturnType<typeof installFakeIntersectionObserver>;
  beforeEach(() => {
    asked = [];
    io = installFakeIntersectionObserver();
    server.use(pages);
  });
  afterEach(() => io.uninstall());

  it("shows each asset as a tile that opens it, named with what its detail says", async () => {
    renderWithStrata(<Library />);
    const tile = await screen.findByRole("link", { name: "thing 2, Waiting" });
    expect(tile).toHaveAttribute("href", "/things/2");
    expect(within(tile).getByText("Waiting")).toHaveClass("text-warning");
    expect(tile.querySelector("img")).toHaveAttribute("src", "/api/assets/2/still.png");
  });

  it("asks for the next page after the last one held, to the end", async () => {
    renderWithStrata(<Library />);
    await screen.findByRole("link", { name: /thing 1/ });
    for (const last of ["thing 4", "thing 5"]) {
      act(() => void io.scrollToEnd());
      await screen.findByRole("link", { name: new RegExp(last) });
    }
    expect(asked).toEqual(["?after=0", "?after=2", "?after=4"]);
    expect(await screen.findByText("That is every thing that fits.")).toBeInTheDocument();
  });

  it("reads the filters and the search from the URL, and searches as a person types", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Library />, { route: "/?q=3&look=own" });
    expect(await screen.findByRole("link", { name: /thing 3/ })).toBeInTheDocument();
    expect(asked).toEqual(["?look=own&q=3&after=0"]);
    const box = screen.getByRole("searchbox", { name: "Search" });
    await user.clear(box);
    await user.type(box, "nothing{Enter}");
    expect(await screen.findByText("No things match")).toBeInTheDocument();
  });
});

describe("ReviewActions", () => {
  const names = () => screen.getAllByRole("button").map((b) => b.querySelector("[aria-hidden=false]")?.textContent);

  it("offers what each status allows, with one filled button at most", () => {
    const seen = (["candidate", "approved", "rejected", "superseded"] as ReviewStatus[]).map((status) => {
      const { unmount } = renderWithStrata(
        <ReviewActions label="Decide" status={status} onDecide={() => Promise.resolve()} />,
      );
      const now = names();
      if (status !== "rejected") expectOneFilledButton();
      unmount();
      return now;
    });
    expect(seen).toEqual([
      ["Approve", "Reject"],
      ["Use for its name", "Put back to waiting"],
      ["Put back to waiting"],
      ["Bring this one back"],
    ]);
    expect(reviewActions("approved", true)).toEqual(["reopen"]);
  });

  it("keeps its row while it works and says it is done, though the status has changed", async () => {
    const user = userEvent.setup();
    let finish = () => {};
    const decided: string[] = [];
    const onDecide = (action: string) => {
      decided.push(action);
      return new Promise<void>((resolve) => (finish = resolve));
    };
    const { rerender } = renderWithStrata(<ReviewActions label="Decide" status="candidate" onDecide={onDecide} />);
    const [approve, reject] = screen.getAllByRole("button");
    await user.click(approve);
    expect(asyncButtonPhase(approve)).toBe("pending");
    expect(reject).toBeDisabled();
    rerender(<ReviewActions label="Decide" status="approved" onDecide={onDecide} />);
    act(() => finish());
    await waitFor(() => expect(asyncButtonPhase(approve)).toBe("done"));
    expect(names()).toEqual(["Approved", "Reject"]);
    await waitFor(() => expect(names()).toEqual(["Use for its name", "Put back to waiting"]), { timeout: 3000 });
    expect(decided).toEqual(["approve"]);
  });

  it("says what went wrong and offers it again", async () => {
    const user = userEvent.setup();
    const onDecide = () => Promise.reject(new Error("The server could not be reached."));
    renderWithStrata(<ReviewActions label="Decide" status="candidate" onDecide={onDecide} />);
    await user.click(screen.getAllByRole("button")[1]);
    expect(await screen.findByText("The server could not be reached. Nothing was changed.")).toBeInTheDocument();
    expect(names()).toEqual(["Approve", "Try again"]);
  });

  it("fills no button when quiet, for rows side by side", () => {
    renderWithStrata(<ReviewActions label="Decide" status="candidate" quiet onDecide={() => Promise.resolve()} />);
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(filledButtons()).toHaveLength(0);
  });
});
