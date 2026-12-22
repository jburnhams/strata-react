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

/** The reader once it has arrived, and whether it cannot be had. Nothing is fetched until `wanted`. */
export function useReader(wanted = true): { model: Model | null; failed: boolean } {
  const [model, setModel] = React.useState<Model | null>(null);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    if (!wanted) return;
    let live = true;
    loadReader().then(
      (m) => live && setModel(m),
      () => live && setFailed(true),
    );
    return () => void (live = false);
  }, [wanted]);
  return { model, failed };
}
