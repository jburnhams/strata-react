// The reader's weights, unpacked once for the page: a chunk of their own, fetched when something first needs to read.
import * as React from "react";
import { type Model, type PackedModel, unpack } from "./model";

let loading: Promise<Model> | undefined;
function loadReader(): Promise<Model> {
  loading ??= import("./letters.json").then(
    (file) => unpack(file.default as unknown as PackedModel),
    (error: unknown) => {
      loading = undefined;
      throw error;
    },
  );
  return loading;
}

/** How long the reader may take to arrive before the screen stops waiting for it. */
const PATIENCE_MS = 15_000;

/** The reader once it has arrived, and whether it cannot be had. Nothing is fetched until `wanted`. */
export function useReader(wanted = true): { model: Model | null; failed: boolean } {
  const [model, setModel] = React.useState<Model | null>(null);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    if (!wanted) return;
    let live = true;
    // A request left hanging rejects nothing, and an answer must not be held back for ever.
    const patience = setTimeout(() => setFailed(true), PATIENCE_MS);
    loadReader().then(
      (m) => {
        clearTimeout(patience);
        if (!live) return;
        setModel(m);
        setFailed(false);
      },
      () => {
        clearTimeout(patience);
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
      clearTimeout(patience);
    };
  }, [wanted]);
  return { model, failed };
}
