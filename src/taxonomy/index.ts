// Generated types and typed client for `strata-taxonomy`'s public `/api/v1/*` API.
// Regenerate `api.generated.ts` with `npm run taxonomy-types:generate` whenever
// `schemas/strata-taxonomy.openapi.json` changes; CI verifies parity via `npm run taxonomy-types:check`.
import { appBase, withBase } from "../lib/base";
import type { ApiOptions } from "../query/api";
import { createTypedApi, type TypedApi } from "../query/typed-api";
import type { $defs, components, operations, paths, Schema } from "./api.generated";

export type { $defs, components, operations, paths, Schema };

/** Public versioned `strata-taxonomy` routes with the leading `/api` stripped so `base` works for both `/api/taxonomy` proxies and direct `/api` servers. */
export type TaxonomyPaths = {
  [K in keyof paths as K extends `/api/v1${infer Rest}` ? `/v1${Rest}` : never]: paths[K];
};

export type TaxonomyApi = TypedApi<TaxonomyPaths>;

export type Ask = Schema<"Ask">;
export type ConceptBook = Schema<"Book">;
export type Change = Schema<"Change">;
export type ColourEntry = Schema<"ColourEntry">;
export type Colouring = Schema<"Colouring">;
export type ConceptOut = Schema<"ConceptOut">;
export type Ensured = Schema<"Ensured">;
export type Found = Schema<"Found">;
export type FoundMeaning = Schema<"FoundMeaning">;
export type FoundPicture = Schema<"FoundPicture">;
export type Labelled = Schema<"Labelled">;
export type Links = Schema<"Links">;
export type ListItem = Schema<"ListItem">;
export type ListSummary = Schema<"ListSummary">;
export type ListedWord = Schema<"ListedWord">;
export type Material = Schema<"Material">;
export type MeaningDetail = Schema<"MeaningDetail">;
export type MeaningText = Schema<"MeaningText">;
export type Merge = Schema<"Merge">;
export type NameInput = Schema<"Name-Input">;
export type NameOutput = Schema<"Name-Output">;
export type Near = Schema<"Near">;
export type NewConcept = Schema<"NewConcept">;
export type OnList = Schema<"OnList">;
export type OtherName = Schema<"OtherName">;
export type WordPage = Schema<"Page_Word_">;
export type PartIn = Schema<"PartIn">;
export type PartOut = Schema<"PartOut">;
export type Place = Schema<"Place">;
export type Plausible = Schema<"Plausible">;
export type Said = Schema<"Said">;
export type SaidWord = Schema<"SaidWord">;
export type Understood = Schema<"Understood">;
export type Variation = Schema<"Variation">;
export type Version = Schema<"Version">;
export type Word = Schema<"Word">;
export type WordList = Schema<"WordList">;
export type WorldFactsIn = Schema<"WorldFactsIn">;
export type WorldFactsOut = Schema<"WorldFactsOut">;
export type WorldGap = Schema<"WorldGap">;
export type WorldGapsReport = Schema<"WorldGapsReport">;

/**
 * Typed client for `strata-taxonomy`'s `/v1/*` endpoints.
 *
 * - Default `base = "/api/taxonomy"` matches an app proxy mounting `strata-taxonomy`'s `/api/v1/*` at `/api/taxonomy/v1/*`.
 * - Pass `base = "/api"` to talk to `strata-taxonomy` directly on the same origin, or `"http://host:8350/api"` cross-origin.
 * - Root-relative mounts automatically pick up the page's `<base href>` (`appBase()`) on each request.
 */
export function createTaxonomyApi(base = "/api/taxonomy", options: Omit<ApiOptions, "base"> = {}): TaxonomyApi {
  const clean = base.replace(/\/+$/, "");
  const mount = () => {
    if (!clean.startsWith("/") || clean.startsWith("//")) return clean;
    const prefix = appBase();
    if (prefix && (clean === prefix || clean.startsWith(`${prefix}/`))) return clean;
    return withBase(clean, prefix);
  };
  const client = <M extends "get" | "post" | "put" | "patch" | "delete">(method: M) =>
    ((path: string, request?: unknown) =>
      (createTypedApi<TaxonomyPaths>({ ...options, base: mount() })[method] as (p: string, r?: unknown) => unknown)(
        path,
        request,
      )) as TaxonomyApi[M];
  return {
    url: (path) => withBase(path, mount()),
    get: client("get"),
    post: client("post"),
    put: client("put"),
    patch: client("patch"),
    delete: client("delete"),
  };
}
