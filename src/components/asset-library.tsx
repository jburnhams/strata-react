import * as React from "react";
import type { QueryKey } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { cn } from "../lib/utils";
import { apiPage, useInfiniteLoad, type ApiPage } from "../query/infinite";
import { FilterBar, chosenFilters, type FilterSearch, type FilterSelect } from "./filter-bar";
import { InfiniteList } from "./infinite-list";
import { Skeleton } from "./data-view";

// The body of a library screen: narrow it, then the assets as tiles that each open one. Etch
// (pictures) and strata-threedee (3D models) had this screen as near copies, each wiring the same
// five parts: the FilterBar's choices read back from the URL, a cursor-paged read keyed by them, an
// InfiniteList, a tile and a skeleton in the tile's shape. What an app says is what differs: its
// filters, its request and what a tile shows. The screen keeps its own PageHeader and finding.
//
// Tiles are links, as in `TileGrid`, which is the grid for a set held whole (a book's pages) and has
// no next page. Here the page itself scrolls and the next tiles load near its end. A tile's picture
// is always an image: a live 3D view per tile would use up the browser's WebGL contexts.

/** What one tile of an `AssetLibrary` shows and opens. */
export type AssetTile = {
  /** Where it goes: a route path in this app. */
  to: string;
  /** The picture's URL (through `withBase` or the app's `api.url`). */
  image: string;
  name: string;
  /** A quieter line under the name: its variant, its status. */
  detail?: string;
  /** The detail says something is waiting for a person. */
  attention?: boolean;
};

/** The size of the picture in a tile: `md` 64px (flat pictures, six across), `lg` 128px (stills with detail in them, five across). */
export type AssetTileSize = "md" | "lg";

const sizes: Record<
  AssetTileSize,
  { grid: string; image: string; px: number; tile: string; first: number; next: number }
> = {
  md: {
    grid: "grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6",
    image: "size-16",
    px: 64,
    tile: "h-33",
    first: 12,
    next: 6,
  },
  lg: {
    grid: "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5",
    image: "size-32",
    px: 128,
    tile: "h-49",
    first: 10,
    next: 5,
  },
};

export type AssetLibraryProps<T> = {
  /** Names the list, and with `moreLabel` its next page: "Models". */
  label: string;
  /** "Show more models". */
  moreLabel: string;
  /** "That is every model that fits." */
  end: string;
  fields: FilterSelect[];
  search: FilterSearch;
  /** The list's query key; the filters chosen are added to it. */
  queryKey: QueryKey;
  /** Fetch one page: `chosen` holds the filters and the search by their `param`, `cursor` the last page's `next`. */
  load: (request: {
    chosen: Record<string, string>;
    cursor: string | undefined;
    signal: AbortSignal;
  }) => Promise<ApiPage<T>>;
  itemKey: (item: T) => string;
  tile: (item: T) => AssetTile;
  /** Shown when nothing fits: an `EmptyState` that says what to try. */
  empty: React.ReactNode;
  /** Default `md`. */
  tileSize?: AssetTileSize;
};

function Tile({ to, image, name, detail, attention, size }: AssetTile & { size: AssetTileSize }) {
  const { image: box, px } = sizes[size];
  return (
    <Link
      to={to}
      className="grid justify-items-center gap-1 rounded-surface border border-border bg-card p-3 transition-state hover:bg-muted"
      aria-label={detail ? `${name}, ${detail}` : name}
    >
      <img src={image} alt="" width={px} height={px} loading="lazy" className={cn(box, "object-contain")} />
      <span className="max-w-full truncate type-body-sm">{name}</span>
      {detail && (
        <span className={cn("max-w-full truncate type-caption", attention ? "text-warning" : "text-muted-foreground")}>
          {detail}
        </span>
      )}
    </Link>
  );
}

function TilesSkeleton({ size, count }: { size: AssetTileSize; count: number }) {
  return (
    <div className={sizes[size].grid} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className={cn(sizes[size].tile, "w-full")} />
      ))}
    </div>
  );
}

/** A library of assets to look through: filters and a search held in the URL, then picture tiles that each open one, read a page at a time from a `Page` endpoint as the page scrolls. Give it the app's filters, its request and what a tile shows; the loading, failed and empty states are its own. */
export function AssetLibrary<T>({
  label,
  moreLabel,
  end,
  fields,
  search,
  queryKey,
  load,
  itemKey,
  tile,
  empty,
  tileSize = "md",
}: AssetLibraryProps<T>) {
  const [params] = useSearchParams(); // read only: the FilterBar writes these
  const chosen = chosenFilters(params, fields, [], search);
  const state = useInfiniteLoad({
    queryKey: [...queryKey, chosen],
    queryFn: ({ cursor, signal }: { cursor: string | undefined; signal: AbortSignal }) =>
      load({ chosen, cursor, signal }),
    itemKey,
    ...apiPage<T>(),
  });
  const { grid, first, next } = sizes[tileSize];
  return (
    <div className="grid min-w-0 gap-6">
      <FilterBar label={`Narrow: ${label}`} fields={fields} search={search} />
      <InfiniteList
        state={state}
        label={label}
        moreLabel={moreLabel}
        scroll="page"
        listClassName={grid}
        skeleton={<TilesSkeleton size={tileSize} count={first} />}
        moreSkeleton={<TilesSkeleton size={tileSize} count={next} />}
        empty={empty}
        end={end}
      >
        {(item) => <Tile {...tile(item)} size={tileSize} />}
      </InfiniteList>
    </div>
  );
}
