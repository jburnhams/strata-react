import { AsyncButton, useAsyncAction, type AsyncLabels } from "./async-button";
import type { ButtonProps } from "./button";

/** Parse the `filename="..."` parameter from a Content-Disposition header, if present. */
export function filenameFromDisposition(header: string | null, fallback: string): string {
  const match = header?.match(/filename="([^"]+)"/);
  return match?.[1] || fallback;
}

/** Read the live playback time from a player ref, falling back to `fallback` when unmounted. */
export function currentTimeOf(ref?: { current: { time: number } | null }, fallback = 0): number {
  return ref?.current?.time ?? fallback;
}

const DEFAULT_LABELS: AsyncLabels = {
  idle: "Download",
  pending: "Downloading…",
  done: "Downloaded",
};

export type DownloadActionButtonProps = {
  /** Returns the URL to fetch when the button is pressed. */
  getUrl: () => string;
  /** Filename used when the response has no `Content-Disposition` filename parameter. Default `"download"`. */
  fallbackName?: string;
  /** Button labels for idle, pending, done, and optional error phases. */
  labels?: AsyncLabels;
  disabled?: boolean;
  size?: ButtonProps["size"];
  variant?: ButtonProps["variant"];
  className?: string;
};

/** Button that fetches a binary resource from `getUrl()`, saves it as a file download, and tracks async phases via `AsyncButton`. */
export function DownloadActionButton({
  getUrl,
  fallbackName = "download",
  labels = DEFAULT_LABELS,
  disabled = false,
  size = "sm",
  variant = "outline",
  className,
}: DownloadActionButtonProps) {
  const download = useAsyncAction(async () => {
    const res = await fetch(getUrl());
    if (!res.ok) {
      let detail = `Download failed (${res.status})`;
      try {
        const body = (await res.json()) as { detail?: string };
        if (body.detail) detail = body.detail;
      } catch {
        // Non-JSON error body
      }
      throw new Error(detail);
    }
    const blob = await res.blob();
    const name = filenameFromDisposition(res.headers.get("content-disposition"), fallbackName);
    const objUrl = URL.createObjectURL(blob);
    try {
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  });

  return (
    <AsyncButton
      size={size}
      variant={variant}
      disabled={disabled}
      className={className}
      phase={download.phase}
      error={download.error}
      labels={labels}
      onPress={() => void download.run()}
    />
  );
}
