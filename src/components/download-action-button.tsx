import { readErrorBody } from "../lib/errors";
import { AsyncButton, useAsyncAction, type AsyncLabels } from "./async-button";
import type { ButtonProps } from "./button";

/** Parse the filename from a Content-Disposition header (RFC 5987 `filename*=`, quoted `filename="..."`, or unquoted `filename=...`). */
export function filenameFromDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const star = header.match(/filename\*\s*=\s*[^']*'(?:[^']*)'([^;]+)/i);
  if (star?.[1]) {
    try {
      const decoded = decodeURIComponent(star[1].trim());
      if (decoded) return decoded;
    } catch {
      // Malformed percent-encoding; fall through to standard filename parameter or fallback
    }
  }
  const quoted = header.match(/filename\s*=\s*"([^"]+)"/i);
  if (quoted?.[1]) return quoted[1];
  const unquoted = header.match(/filename\s*=\s*([^;\s"]+)/i);
  return unquoted?.[1] || fallback;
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
      const text = await res.text();
      let body: unknown = text;
      try {
        body = JSON.parse(text);
      } catch {
        // Non-JSON error body; pass raw text to readErrorBody
      }
      const parsed = readErrorBody(body);
      const message = parsed.reason ?? (parsed.fields ? Object.values(parsed.fields)[0] : undefined);
      if (message) detail = message;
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
